/**
 * Animation engine. A clip is a set of numeric channels over time; the solver turns one frame of channels into bone rotations
 * for whatever body it is given. Nothing is stored per character: feet, hands and hips are expressed in limb lengths and solved with IK,
 * so the same walk works on a dwarf and on an alien.
 *
 * CHANNELS (degrees unless noted). `l.` / `r.` prefix = side, `b.` = both. Side channels are mirrored: the same value is the same gesture on either side.
 *   hips     hx hy hz (leg lengths; hy 0 = standing, -1 = hip joint at the ankles)  hp hyaw hr (pitch forward, yaw left, roll left)
 *            hc hg (0..1 blend to chair height / to resting on the ground)  gnd (0..1 drop the whole body until it touches the ground)
 *   spine    sp syaw sr      head  np nyaw nr  hl (0..1 how level the gaze stays)  jaw
 *   root     rx ry rz (leg lengths) ryaw  -> root motion
 *   leg      fx fy fz (leg lengths; offset of the planted foot from under the hip)  fp (heel up +, toes up -) fyaw (toes out) fr toe kn (knee out)
 *            fa (0..1 the target is the ankle itself: a foot in the air turns about its ankle, a planted one rolls over heel and ball)
 *            fk (0..1 use the angles instead of IK) lf la lt kb   gd (leg lengths; ground under this foot is higher or lower than under the hips: steps, slopes)
 *   arm      af (forward) aa (sideways) ax (across) at (twist in) el (elbow) fo (forearm roll in) wf wd (wrist) sh sf (shoulder up / forward)
 *            ik (0..1 use the target) x y z (arm lengths: outwards, up, forward from between the shoulders) eh (elbow out) rs (0..1 target in ground space)
 *            hs (0..1 target measured along the heading instead of the chest, so a twisting torso does not drag a strike off course)
 *            ho (0..1 aim the hand) bp by br (handshake grip pitched forward / turned out / rolled palm-down) os (0..1 aim relative to the chest)
 *            wpn (0..1 hold the weapon in the right hand) gx gy gz (metres along that weapon)
 *            c (finger curl 0..1) ix (extra index curl) th (extra thumb curl)
 */
import { Quaternion, Vector3 } from 'three';
import type { BodyState } from './body';
import { measureGirth, sunk, type Girth } from './girth';
import type { Part } from './types';
import { clamp, lerp, smooth } from './rng';

export type Pose = Record<string, number>;
export type ClipFn = (p: Pose, t: number, u: number) => void; // t seconds, u 0..1
export interface Clip {
  id: string; label: string; cat: string; tags: string; dur: number; loop: boolean;
  base: Pose; tracks: Record<string, Track>; fn?: ClipFn;
  needs?: string;           // hold type this clip is made for
  speed?: number;           // leg lengths per second, looping travel along +Z of `dir`
  rise?: number;            // leg lengths per second upwards, for climbing loops
  dir?: number;             // travel direction in degrees, 0 = forward
  events?: [number, string][];
}
export interface Track { t: number[]; v: number[] }

const D2R = Math.PI / 180, X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
const ax = (a: Vector3, d: number) => new Quaternion().setFromAxisAngle(a, d * D2R);
const mul = (...q: Quaternion[]) => q.reduce((a, b) => a.clone().multiply(b));
/** rotation taking the orthonormal frame (a,b) to (c,d) */
function frame(a: Vector3, b: Vector3, c: Vector3, d: Vector3) {
  const q1 = new Quaternion().setFromUnitVectors(a, c), b1 = b.clone().applyQuaternion(q1), s = b1.clone().cross(d).dot(c); return new Quaternion().setFromAxisAngle(c, Math.atan2(s, b1.dot(d))).multiply(q1);
}
/** expand `b.` channels */
export function P(...src: Pose[]): Pose { const o: Pose = {}; for (const p of src) for (const k in p) { if (k.startsWith('b.')) { o['l.' + k.slice(2)] = p[k]; o['r.' + k.slice(2)] = p[k]; } else o[k] = p[k]; } return o; }
const FLIP = /^(hx|hyaw|hr|syaw|sr|nyaw|nr|rx|ryaw)$/;
export function mirror(p: Pose): Pose { const o: Pose = {}; for (const k in p) o[k.startsWith('l.') ? 'r.' + k.slice(2) : k.startsWith('r.') ? 'l.' + k.slice(2) : k] = FLIP.test(k) ? -p[k] : p[k]; return o; }

// ---- tracks ---------------------------------------------------------------------------------
/** sparse keyframes [time 0..1, channels] -> per channel tracks. A channel only needs keys where it changes. */
export function keys(base: Pose, ks: [number, Pose][], loop: boolean): Record<string, Track> {
  const T: Record<string, Track> = {}; for (const [t, p0] of ks) { const p = P(p0); for (const k in p) { const q = (T[k] ??= { t: [], v: [] }); q.t.push(t); q.v.push(p[k]); } }
  for (const k in T) { const q = T[k]; if (loop) { if (q.t[0] > 0 && q.t[q.t.length - 1] < 1) { q.t.unshift(0); q.v.unshift(base[k] ?? 0); } if (q.t[0] === 0 && q.t[q.t.length - 1] < 1) { q.t.push(1); q.v.push(q.v[0]); } else if (q.t[0] > 0) { q.t.unshift(0); q.v.unshift(q.v[q.v.length - 1]); } } else if (q.t[0] > 0) { q.t.unshift(0); q.v.unshift(base[k] ?? 0); } }
  return T;
}
/** monotone cubic: eases in and out of holds, never overshoots a key */
export function sampleTrack(q: Track, u: number, loop: boolean): number {
  const { t, v } = q, n = t.length; if (n === 1 || u <= t[0]) return v[0]; if (u >= t[n - 1]) return v[n - 1];
  let i = 0; while (i < n - 2 && u >= t[i + 1]) i++;
  const s = (a: number) => (v[a + 1] - v[a]) / Math.max(1e-6, t[a + 1] - t[a]), tan = (a: number) => { let p: number, m: number; if (a === 0) { if (!loop) return 0; p = s(n - 2); m = s(0); } else if (a === n - 1) { if (!loop) return 0; p = s(n - 2); m = s(0); } else { p = s(a - 1); m = s(a); } return p * m <= 0 ? 0 : (2 * p * m) / (p + m); };
  const h = t[i + 1] - t[i], x = (u - t[i]) / h, x2 = x * x, x3 = x2 * x; return (2 * x3 - 3 * x2 + 1) * v[i] + (x3 - 2 * x2 + x) * h * tan(i) + (-2 * x3 + 3 * x2) * v[i + 1] + (x3 - x2) * h * tan(i + 1);
}
const UPPER = /^(sp|syaw|sr|np|nyaw|nr|hl)$|^[lr]\.(af|aa|ax|at|el|fo|wf|wd|sh|sf|ik|x|y|z|eh|rs|ho|bp|by|br|os|wpn|gx|gy|gz|c|ix|th)$/;
/** channel values at a time. `layer` replaces everything above the waist: run while aiming, walk while drinking. */
export function evalClip(c: Clip, t: number, layer?: Clip | null, tl = t): Pose {
  const one = (c: Clip, t: number) => { const u = c.loop ? (((t / c.dur) % 1) + 1) % 1 : clamp(t / c.dur, 0, 1), p: Pose = { ...c.base }; for (const k in c.tracks) p[k] = sampleTrack(c.tracks[k], u, c.loop); c.fn?.(p, u * c.dur, u); return p; };
  const p = one(c, t); return layer ? overlay(p, one(layer, tl)) : p;
}
/** everything above the waist from `q`, legs and hips from `p`; changes and returns p */
export function overlay(p: Pose, q: Pose): Pose { const bob = (p.sp ?? 0) * 0.35, tw = (p.syaw ?? 0) * 0.35; for (const k in p) if (UPPER.test(k)) delete p[k]; for (const k in q) if (UPPER.test(k)) p[k] = q[k]; p.sp = (p.sp ?? 0) + bob; p.syaw = (p.syaw ?? 0) + tw - (p.hyaw ?? 0) + (q.hyaw ?? 0); return p; }
/** what the solver assumes for a channel nobody set, where that is not 0 */
const REST: Pose = { hl: 0.75, 'l.c': 0.2, 'r.c': 0.2 };
/** channel-wise blend of two poses of the same kind, such as two gaits at the same point of the stride */
export function mix(a: Pose, b: Pose, w: number): Pose { if (w <= 0) return a; if (w >= 1) return b; const o: Pose = {}; for (const k in a) o[k] = lerp(a[k], b[k] ?? REST[k] ?? 0, w); for (const k in b) if (!(k in a)) o[k] = lerp(REST[k] ?? 0, b[k], w); return o; }
/** take the arms and spine of `q` as they are, without the running bob that overlay adds */
export function graft(p: Pose, q: Pose): Pose { const o: Pose = {}; for (const k in p) if (!UPPER.test(k)) o[k] = p[k]; for (const k in q) if (UPPER.test(k)) o[k] = q[k]; return o; }
/** where some joints of a solved frame are, relative to the character's root */
export function joints(R: Rig, f: Frame, names: string[]): Vector3[] { const Q: Quaternion[] = [], T: Vector3[] = [], B = R.b.bones; for (let i = 0; i < R.n; i++) { const p = B[i].parent; if (p < 0) { Q[i] = f.rot[i].clone(); T[i] = f.root.clone(); } else { Q[i] = Q[p].clone().multiply(f.rot[i]); T[i] = (i === R.I.pelvis ? f.pelvis : B[i].offset).clone().applyQuaternion(Q[p]).add(T[p]); } } return names.map(n => T[R.I[n]]); }

// ---- rig ------------------------------------------------------------------------------------
export interface Rig {
  b: BodyState; I: Record<string, number>; n: number; leg: [number, number]; arm: [number, number]; ankle: number; ball: Vector3; heel: Vector3; armClear: number; girth: Girth; seat: number; chest: number; k: number;
  refSock: Record<'l' | 'r', Quaternion>; sockOff: Record<'l' | 'r', Vector3>; held: Record<'l' | 'r', boolean>; samples: number[];
  posture: { hunch: number; swagger: number; stance: number; armSpread: number };
}
/** `parts`: what the character wears, so the arms swing clear of the clothes and not just of the skin */
export function makeRig(b: BodyState, parts: Part[]): Rig {
  const I = b.boneIndex, N = (n: string) => b.bones[I[n]].native, d = (a: string, c: string) => N(a).distanceTo(N(c)), H = b.height, h = b.human, r = b.recipe;
  const qf = b.bones[I.foot_l].q, foot = N('foot_l'), ball = N('ball_l').clone().sub(foot).applyQuaternion(qf); ball.x = 0; ball.y = -foot.y;
  // how far the arms have to open so they hang beside the torso instead of inside it
  const bind = b.pos, sh = b.bones[I.upperarm_l].bindPos, hip = b.bones[I.thigh_l].bindPos, wr = b.bones[I.hand_l].bindPos, el = b.bones[I.lowerarm_l].bindPos; let aR = 0, c = 0, clear = 0, back = 0, chest = 0; const al = d('upperarm_l', 'lowerarm_l') + d('lowerarm_l', 'hand_l');
  const dir = wr.clone().sub(el).normalize(); for (let i = 0; i < h.bodyVerts; i++) { const t = h.fields.armT[i]; if (t > 1.1 && t < 1.7 && bind[i * 3] > 0) { const p = V(bind[i * 3], bind[i * 3 + 1], bind[i * 3 + 2]).sub(el); aR += p.addScaledVector(dir, -p.dot(dir)).length(); c++; } } aR /= c || 1;
  for (let i = 0; i < h.bodyVerts; i++) { if (h.fields.armW[i] > 0.05) continue; const x = bind[i * 3], y = bind[i * 3 + 1], z = bind[i * 3 + 2]; if (y < sh.y - al * 0.42 && y > sh.y - al * 1.08) clear = Math.max(clear, Math.atan2(x + aR * 0.95 + 0.012 - sh.x, sh.y - y) / D2R); if (Math.abs(y - hip.y) < 0.05 * H) back = Math.max(back, -z); if (h.fields.headW[i] < 0.1 && y > sh.y - 0.14 * H && y < sh.y) chest = Math.max(chest, z - sh.z); }
  const refSock = {} as Rig['refSock'], sockOff = {} as Rig['sockOff'], held = { l: false, r: false }; for (const s of ['l', 'r'] as const) { const k = b.bones[I[`hand_${s}_socket`]]; refSock[s] = k.q.clone().multiply(k.rNat); sockOff[s] = k.native.clone().sub(N('hand_' + s)).applyQuaternion(b.bones[I['hand_' + s]].q); held[s] = r.equipment.some(e => !e.hidden && e.socket === `hand_${s}_socket`); }
  const samples: number[] = [], st = Math.max(1, Math.floor(h.bodyVerts / 420)); for (let i = 0; i < h.bodyVerts; i += st) samples.push(i);
  return { b, I, n: b.bones.length, leg: [d('thigh_l', 'calf_l'), d('calf_l', 'foot_l')], arm: [d('upperarm_l', 'lowerarm_l'), d('lowerarm_l', 'hand_l')], ankle: foot.y, ball, heel: V(0, -foot.y, -foot.y * 0.75), armClear: clamp(clear, 0, 38), girth: measureGirth(b, parts), seat: back * 0.95, chest, k: (h.kind === 'block' ? 1.12 : 1) * clamp(H / 1.75, 0.72, 1.15), refSock, sockOff, held, samples, posture: r.posture };
}
export interface Frame { rot: Quaternion[]; root: Vector3; pelvis: Vector3 }

/** a point swinging from a to b about c, so a hand raised from the hip to the brow does not pass through the shoulder */
function arc(c: Vector3, a: Vector3, b: Vector3, k: number) { if (k >= 1) return c.clone().add(b); const la = a.length() || 1e-6, lb = b.length() || 1e-6, u = a.clone().divideScalar(la); return u.applyQuaternion(new Quaternion().slerp(new Quaternion().setFromUnitVectors(u, b.clone().divideScalar(lb)), k)).multiplyScalar(lerp(la, lb, k)).add(c); }
/** two-bone IK. returns joint position */
function bend(a: Vector3, t: Vector3, l1: number, l2: number, pole: Vector3) {
  const d = t.clone().sub(a), L = clamp(d.length(), Math.abs(l1 - l2) * 1.02 + 1e-4, (l1 + l2) * 0.9995); d.normalize(); const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)), p = pole.clone().addScaledVector(d, -pole.dot(d)); if (p.lengthSq() < 1e-8) p.set(0, 0, 1).addScaledVector(d, -d.z); p.normalize();
  return { mid: a.clone().addScaledVector(d, x).addScaledVector(p, h), end: a.clone().addScaledVector(d, L), pole: p };
}

export function solve(R: Rig, c: Pose, inPlace = false): Frame {
  const g = (k: string, d = 0) => c[k] ?? d, { b, I } = R, B = b.bones, D: Quaternion[] = new Array(R.n), pos: Vector3[] = new Array(R.n), Lg = R.leg[0] + R.leg[1], La = R.arm[0] + R.arm[1], po = R.posture, upright = 1 - Math.max(g('hg'), g('gnd'));
  const G = (i: number) => D[i].clone().multiply(B[i].q).multiply(B[i].rNat), place = (n: string) => { const i = I[n], p = B[i].parent; pos[i] = B[i].offset.clone().applyQuaternion(G(p)).add(pos[p]); return pos[i]; };
  const euler = (y: number, p: number, r: number) => mul(ax(Y, y), ax(X, p), ax(Z, -r));
  D[0] = new Quaternion(); pos[0] = V();
  // ---- hips
  const pel = (D[I.pelvis] = euler(g('hyaw'), g('hp'), g('hr'))), nP = B[I.pelvis].native, hipL = B[I.thigh_l].native.clone().sub(nP), hipR = B[I.thigh_r].native.clone().sub(nP), jL = hipL.clone().applyQuaternion(pel), jR = hipR.clone().applyQuaternion(pel), mid = jL.clone().add(jR).multiplyScalar(0.5);
  let hipY = R.ankle + Lg * 0.994 * (1 + g('hy')); hipY = lerp(hipY, R.leg[1] + R.ankle + R.seat * 0.75, g('hc')); hipY = lerp(hipY, R.seat, g('hg'));
  const hp = V(g('hx') * Lg, hipY, g('hz') * Lg).sub(mid);
  // foot goals first: the hips may not float higher than the legs allow
  const feet = (['l', 'r'] as const).map(s => { const sg = s === 'l' ? 1 : -1, q = (k: string, d = 0) => g(s + '.' + k, d), yaw = ax(Y, sg * q('fyaw')), fp = q('fp'), fD = mul(yaw, ax(X, fp), ax(Z, sg * q('fr'))), piv = (fp > 0 ? R.ball : R.heel).clone();
    const T = V(sg * (b.hipHalf + (q('fx') + 0.1 * po.stance * upright) * Lg), R.ankle + (q('fy') + q('gd')) * Lg, q('fz') * Lg), an = T.addScaledVector(piv.clone().applyQuaternion(yaw).sub(piv.clone().applyQuaternion(fD)), 1 - q('fa'));
    if (q('fa')) an.y = Math.max(an.y, lerp(an.y, 0.01 * Lg - R.ball.clone().multiplyScalar(1.35).setY(R.ball.y).applyQuaternion(fD).y, q('fa'))); // toes clear the ground however long the foot is
    return { s, sg, fD, an, fp, fk: q('fk'), fy: q('fy'), hip: s === 'l' ? jL : jR, q }; });
  for (const f of feet) { if (f.fk > 0.5 || f.fy > 0.12) continue; const h = hp.clone().add(f.hip), dx = Math.hypot(h.x - f.an.x, h.z - f.an.z), m = f.an.y + Math.sqrt(Math.max(0, (Lg * 0.9985) ** 2 - dx * dx)); if (h.y > m) hp.y -= (h.y - m) * (1 - f.fk * 2); }
  pos[I.pelvis] = hp.clone(); const pel0 = hp.y;
  // ---- legs
  for (const f of feet) { const { s, sg, q } = f, hj = place('thigh_' + s), th = I['thigh_' + s], ca = I['calf_' + s], ft = I['foot_' + s], bl = I['ball_' + s];
    const yawF = pel.clone().multiply(ax(X, -q('lf'))).multiply(ax(Z, sg * q('la'))).multiply(ax(Y, sg * q('lt'))), kF = yawF.clone().multiply(ax(X, q('kb'))), fF = kF.clone().multiply(ax(X, f.fp)); let tD = yawF, cD = kF, fD = fF;
    if (f.fk < 1) { const fwd = V(0, 0, 1).applyQuaternion(ax(Y, sg * (q('fyaw') * 0.75 + q('kn')) + g('hyaw') * 0.3)).addScaledVector(Y, 0.05), k = bend(hj, f.an, R.leg[0], R.leg[1], fwd), t = k.mid.clone().sub(hj).normalize(), u = k.end.clone().sub(k.mid).normalize(), hx = k.pole.clone().cross(t).normalize(); // knee hinge: +X when standing
      const DN = V(0, -1, 0); const tI = frame(DN, X, t, hx), cI = frame(DN, X, u, hx); tD = tI.slerp(yawF, f.fk); cD = cI.slerp(kF, f.fk); fD = f.fD.clone().slerp(fF, f.fk); }
    D[th] = tD; place('calf_' + s); D[ca] = cD; place('foot_' + s); D[ft] = fD; place('ball_' + s); const contact = (1 - f.fk) * (1 - smooth(0.0, 0.06, f.fy)); D[bl] = fD.clone().multiply(ax(X, -Math.max(0, f.fp) * contact - q('toe'))); }
  // ---- spine, neck, head
  const hun = po.hunch * 26 * lerp(0.3, 1, upright), sp = g('sp') + hun, sy = g('syaw'), sr = g('sr'), third = (k: number) => pel.clone().multiply(euler(sy * k, sp * k, sr * k)); (['spine_01', 'spine_02', 'spine_03'] as const).forEach((n, i) => { place(n); D[I[n]] = third([0.3, 0.66, 1][i]); });
  const ch = D[I.spine_03], look = euler(g('nyaw'), g('np'), g('nr')), hl = g('hl', 0.75) , flat = ax(Y, (g('hyaw') + sy) * 0.35), headD = ch.clone().slerp(flat, hl).multiply(look); place('neck_01'); D[I.neck_01] = ch.clone().slerp(headD, 0.45); place('head'); D[I.head] = headD; place('jaw'); D[I.jaw] = headD.clone().multiply(ax(X, g('jaw'))); for (const e of ['eye_l', 'eye_r']) { place(e); D[I[e]] = headD; }
  // ---- arms. right first: the left hand may follow its weapon
  let wR = new Quaternion(), wP = V(); const base = B[I.upperarm_l].native.clone().add(B[I.upperarm_r].native).multiplyScalar(0.5).sub(B[I.spine_03].native).applyQuaternion(ch).add(pos[I.spine_03]);
  for (const s of ['r', 'l'] as const) { const sg = s === 'l' ? 1 : -1, q = (k: string, d = 0) => g(s + '.' + k, d), cl = I['clavicle_' + s], ua = I['upperarm_' + s], la = I['lowerarm_' + s], ha = I['hand_' + s], A = V(sg, 0, 0);
    const af = q('af'), spread = q('aa') + po.armSpread * 16 * upright, hang = Math.max(0, Math.cos(af * D2R)) * (1 - smooth(10, 60, Math.abs(q('ax')))) , aa = Math.max(spread, R.armClear * hang * (1 - smooth(0, 60, q('el') - 60) * 0.5) + (1 - hang) * spread);
    const wrist = (f: Quaternion) => f.clone().multiply(ax(Z, -sg * q('wf'))).multiply(ax(Y, -sg * q('wd'))), swing = (open: number, turn: number) => { const u = ch.clone().multiply(ax(Y, -sg * q('ax'))).multiply(ax(X, -af)).multiply(ax(Z, -sg * (90 - aa - open))).multiply(ax(X, q('at') - turn)); return [u, u.clone().multiply(ax(Y, -sg * q('el'))).multiply(ax(X, q('fo')))]; };
    const [uF, fF] = q('ik') < 1 ? clearOfBody(R, s, D, pos, ch, swing, wrist, q('el'), R.held[s] ? 0.95 : q('c', 0.2), 1 - smooth(70, 110, Math.abs(af))) : swing(0, 0);
    let ik = q('ik'); const wpn = s === 'l' ? q('wpn') : 0, dir = A.clone().applyQuaternion(uF);
    let goal = V(sg * q('x') * La, q('y') * La, q('z') * La + Math.max(0, R.chest - 0.17 * La) * 0.8 * smooth(-0.07, 0.05, q('z'))).applyQuaternion(ch.clone().slerp(ax(Y, (g('hyaw') + sy) * 0.15), q('hs'))).add(base); if (q('rs')) goal = goal.lerp(V(sg * q('x') * La, q('y') * La, q('z') * La).add(V(g('hx') * Lg, 0, g('hz') * Lg)), q('rs'));
 const sld = s === 'l' && ik && !wpn && g('hg') < 0.5 && R.b.recipe.equipment.some(e => !e.hidden && e.socket === 'shield_socket') ? ik : 0; if (sld) { goal.addScaledVector(V(0.05, -0.12, 0.2).applyQuaternion(ax(Y, g('hyaw') + sy * 0.5)), sld * La); } // carry a shield clear of the shoulder
    // long arms would sink into the ground they rest on: keep the palm above it
    if (g('hg') > 0.5) { const low = R.sockOff[s].length() * (R.held[s] ? 1.5 : 1.15); if (ik < 0.5) { const h = B[ua].native.clone().sub(B[I.spine_03].native).applyQuaternion(ch).add(pos[I.spine_03]).addScaledVector(dir, R.arm[0]).addScaledVector(A.clone().applyQuaternion(fF), R.arm[1]); if (h.y < low) { h.y = low; goal = h; ik = 1; } } else goal.y = Math.max(goal.y, low); }
    let hS = mul(ax(Y, sg * q('by')), ax(X, q('bp')), ax(Z, sg * q('br'))); if (q('os')) hS = hS.slerp(ch.clone().multiply(hS), q('os')); if (wpn) { const o = V(q('gx'), q('gy'), q('gz')).multiplyScalar(R.k).applyQuaternion(wR).add(wP); goal.lerp(o, wpn); hS = hS.slerp(wR.clone().multiply(mul(ax(Y, sg * q('by')), ax(X, q('bp')), ax(Z, sg * q('br')))), wpn); }
    const hO = hS.multiply(R.refSock[s].clone().invert()), ho = Math.max(q('ho'), wpn), so = R.sockOff[s], aim = ik ? goal.clone().sub(so.clone().applyQuaternion(hO).multiplyScalar(ho)) : goal;
    // shoulder girdle follows raised arms
    const reach = dir.clone().lerp(aim.clone().sub(base).normalize(), ik).normalize(), up = Math.max(0, Math.asin(clamp(reach.clone().applyQuaternion(ch.clone().invert()).y, -1, 1)) / D2R + 5); place('clavicle_' + s); D[cl] = ch.clone().multiply(ax(Z, sg * (q('sh') + up * 0.3))).multiply(ax(Y, -sg * q('sf'))); const sj = place('upperarm_' + s);
    let uD = uF, fD = fF, hD: Quaternion;
    if (ik) { // halfway between angles and target the hand swings about the shoulder from one place to the other and the elbow swings between its two directions.
      // the elbow hangs below a hand held out in front; carrying that along to where the hand really is keeps it from flipping over
      const e = q('eh') * D2R, ahead = V(0, -0.34, 0.94).applyQuaternion(ch), pole = V(sg * (Math.sin(e) + 0.12), -Math.cos(e) * 0.85, 0).applyQuaternion(ch).applyQuaternion(new Quaternion().setFromUnitVectors(ahead, aim.clone().sub(sj).normalize())), at = arc(sj, dir.clone().multiplyScalar(R.arm[0]).addScaledVector(A.clone().applyQuaternion(fF), R.arm[1]), aim.clone().sub(sj), ik), own = Y.clone().applyQuaternion(uF).cross(dir).multiplyScalar(sg), k = bend(sj, at, R.arm[0], R.arm[1], own.lerp(pole.normalize(), ik)), u = k.mid.clone().sub(sj).normalize(), f = k.end.clone().sub(k.mid).normalize(), n = u.clone().cross(k.pole).multiplyScalar(sg).normalize();
      const uI = frame(A, Y, u, n), fI = frame(A, Y, f, n); let fI2 = fI.clone().multiply(ax(X, q('fo'))); if (ho) { const rel = fI.clone().invert().multiply(hO); let tw = 2 * Math.atan2(rel.x, rel.w); if (tw > Math.PI) tw -= 2 * Math.PI; if (tw < -Math.PI) tw += 2 * Math.PI; fI2 = fI2.slerp(fI.clone().multiply(new Quaternion().setFromAxisAngle(X, tw * 0.6 * (1 - smooth(1.9, Math.PI, Math.abs(tw))))), ho); }
      uD = uI; fD = fI2; }
    hD = wrist(fD); if (ho) hD = hD.slerp(hO, ho); D[ua] = uD; place('lowerarm_' + s); D[la] = fD; place('hand_' + s); D[ha] = hD;
    if (s === 'r') { wR = hD.clone().multiply(R.refSock.r); wP = so.clone().applyQuaternion(hD).add(pos[ha]); }
    const grip = R.held[s] || wpn > 0.5 ? Math.max(0.86, q('c')) : q('c', 0.2), ix = clamp(grip + q('ix'), -0.1, 1.05); ['index', 'middle', 'ring', 'pinky'].forEach((f, i) => { const cu = i ? Math.min(1.05, grip * (1 + i * 0.03)) : ix; let d = hD.clone(); [74, 84, 48].forEach((a, j) => { const id = I[`${f}_0${j + 1}_${s}`]; d = d.clone().multiply(ax(Z, -sg * a * cu)); if (!j) d.multiply(ax(Y, sg * (i - 1.4) * 4 * (cu - 0.35))); D[id] = d; }); });
    const tc = clamp(grip + q('th'), 0, 1); let d = hD.clone(); [[34, 26], [22, 24], [10, 34]].forEach(([p, r], j) => { d = d.clone().multiply(ax(X, p * tc)).multiply(ax(Y, sg * r * tc * 0.6)); D[I[`thumb_0${j + 1}_${s}`]] = d; }); }
  for (let i = 0; i < R.n; i++) if (B[i].socket) D[i] = D[B[i].parent];
  // ---- local rotations
  const rot = B.map((x, i) => (x.parent < 0 ? new Quaternion() : G(x.parent).invert().multiply(G(i)).normalize()));
  if (g('gnd')) hp.y -= lowest(R, D, pos) * g('gnd');
  // nothing sinks into the floor: lift the whole body by whatever a toe or a fingertip is short of
  let sink = 0; const dy = hp.y - pel0; for (const s of ['l', 'r']) { for (const n of ['middle_01_', 'middle_02_', 'middle_03_', 'pinky_01_', 'pinky_02_', 'pinky_03_']) sink = Math.max(sink, 0.006 - place(n + s).y - dy); sink = Math.max(sink, R.ankle + R.ball.y - 0.004 + Math.min(0, g(s + '.gd')) * Lg - pos[I['ball_' + s]].y - dy); } hp.y += sink;
  rot[0].copy(ax(Y, inPlace ? 0 : g('ryaw')));
  const m = inPlace ? 0 : 1; return { rot, root: V(g('rx') * Lg * m, g('ry') * Lg, g('rz') * Lg * m), pelvis: hp };
}
/**
 * Arms swung by angles know nothing about the body they belong to. Where the forearm or hand would pass through the torso, turn the forearm
 * outwards first, because that is what a person does, and lift the elbow for the rest. Both grow with the depth, so the arm glides around
 * the body instead of jumping. `amount` fades the correction out for raised arms.
 */
function clearOfBody(R: Rig, s: 'l' | 'r', D: Quaternion[], pos: Vector3[], ch: Quaternion, swing: (open: number, turn: number) => Quaternion[], wrist: (f: Quaternion) => Quaternion, elbow: number, curl: number, amount: number): Quaternion[] {
  const { b, girth: G } = R, i = b.boneIndex['spine_03'], A = V(s === 'l' ? 1 : -1), sj = b.bones[b.boneIndex['upperarm_' + s]].native.clone().sub(b.bones[i].native).applyQuaternion(ch).add(pos[i]), bent = Math.sin(clamp(elbow, 0, 90) * D2R), TURN = 48, hull = G.arm[s], depth = sunk(G, b, D, pos), fist = ax(Z, (s === 'l' ? -1 : 1) * 115 * curl), deepest = (at: Vector3, q: Quaternion, pts: Vector3[]) => pts.reduce((m, p) => Math.max(m, depth(p.clone().applyQuaternion(q).add(at))), 0);
  let open = 0, turn = 0, best = swing(0, 0); if (!amount) return best;
  for (let n = 0; n < 10; n++) {
    const [u, f] = best, el = A.clone().applyQuaternion(u).multiplyScalar(R.arm[0]).add(sj), wr = A.clone().applyQuaternion(f).multiplyScalar(R.arm[1]).add(el), h = wrist(f), kn = hull.knuckles.clone().applyQuaternion(h).add(wr);
    const near = deepest(el, f, hull.fore), far = Math.max(deepest(wr, h, hull.palm), deepest(kn, h.clone().multiply(fist), hull.fingers)); if (near + far < 5e-4) break;
    const byTurn = bent * (1 - turn / TURN); turn = Math.min(TURN, turn + ((byTurn * far) / R.arm[1] / D2R) * 0.9); open = Math.min(55, open + (Math.max(near / R.arm[0], ((1 - 0.7 * byTurn) * far) / (R.arm[0] + R.arm[1] * 0.5)) / D2R) * 0.9); best = swing(open * amount, turn * amount);
  }
  return best;
}
/** lowest point of the posed body, from a sparse set of skin points */
function lowest(R: Rig, D: Quaternion[], pos: Vector3[]) {
  const { b } = R, h = b.human, B = b.bones, M: { q: Quaternion; p: Vector3; o: Vector3 }[] = []; let y = 1e9; const at = (i: number): Vector3 => { if (!pos[i]) { const p = B[i].parent; pos[i] = B[i].offset.clone().applyQuaternion(D[p].clone().multiply(B[p].q).multiply(B[p].rNat)).add(at(p)); } return pos[i]; }, v = V();
  for (const s of R.samples) { let py = 0; for (let k = 0; k < 4; k++) { const w = h.skinWeight[s * 4 + k]; if (!w) continue; const i = h.skinIndex[s * 4 + k], m = (M[i] ??= { q: D[i].clone().multiply(B[i].q).multiply(B[i].bindE.clone().invert()), p: at(i), o: B[i].bindPos }); v.set(b.pos[s * 3], b.pos[s * 3 + 1], b.pos[s * 3 + 2]).sub(m.o).applyQuaternion(m.q); py += w * (v.y + m.p.y); } y = Math.min(y, py); }
  return y - 0.006;
}

// ---- baking ---------------------------------------------------------------------------------
export interface Baked { clip: Clip; fps: number; count: number; times: Float32Array; rot: Float32Array[]; root: Float32Array; pelvis: Float32Array }
/** sample a clip into plain keyframes for export */
export function bake(R: Rig, c: Clip, o: { fps?: number; inPlace?: boolean; speed?: number; layer?: Clip | null } = {}): Baked {
  const fps = o.fps ?? 30, dur = c.dur / (o.speed ?? 1), n = Math.max(2, Math.round(dur * fps) + 1), times = new Float32Array(n), rot = R.b.bones.map(() => new Float32Array(n * 4)), root = new Float32Array(n * 3), pelvis = new Float32Array(n * 3), last = R.b.bones.map(() => new Quaternion());
  for (let i = 0; i < n; i++) { const u = i / (n - 1), t = u * c.dur; times[i] = u * dur; const p = evalClip(c, c.loop && i === n - 1 ? 0 : t, o.layer, t); if ((c.speed || c.rise) && !o.inPlace) travel(p, c, t); const f = solve(R, p, o.inPlace); f.rot.forEach((q, k) => { if (i && q.dot(last[k]) < 0) q.set(-q.x, -q.y, -q.z, -q.w); q.toArray(rot[k], i * 4); last[k].copy(q); }); f.root.toArray(root, i * 3); f.pelvis.toArray(pelvis, i * 3); }
  return { clip: c, fps, count: n, times, rot, root, pelvis };
}
/** add the distance a looping locomotion clip covers */
export function travel(p: Pose, c: Clip, t: number) { const a = (c.dir ?? 0) * D2R; p.rx = (p.rx ?? 0) + Math.sin(a) * (c.speed ?? 0) * t; p.rz = (p.rz ?? 0) + Math.cos(a) * (c.speed ?? 0) * t; p.ry = (p.ry ?? 0) + (c.rise ?? 0) * t; }

/**
 * Animation engine. A clip is a set of numeric channels over time; the solver turns one frame of channels into bone rotations
 * for whatever body it is given. Nothing is stored per character: feet, hands and hips are expressed in limb lengths and solved with IK,
 * so the same walk works on a dwarf and on an alien.
 *
 * CHANNELS (degrees unless noted). `l.` / `r.` prefix = side, `b.` = both. Side channels are mirrored: the same value is the same gesture on either side.
 *   hips     hx hy hz (leg lengths; hy 0 = standing, -1 = hip joint at the ankles)  hp hyaw hr (pitch forward, yaw left, roll left)
 *            ht (turn left about the body's own long axis. Somebody lying down rolls over with this; hyaw and hr both only spin them on the spot, seen from above)
 *            hc hg (0..1 blend to chair height / to resting on the ground)  gnd (0..1 drop the whole body until it touches the ground)
 *   spine    sp syaw sr      head  np nyaw nr  hl (0..1 how level the gaze stays)  jaw
 *   root     rx ry rz (leg lengths) ryaw  -> root motion
 *            rl (0..1 root motion measured on the ledge this body can hang from: ry 1.6 = standing on top, rz 0.62 = a step past the edge)
 *            lh lz (what is left of that climb: height 1 hanging .. 0 on top, distance to the edge 1 .. 0 likewise), for `ls`
 *   whole    wtilt wnose wyaw (left side down, nose up, turned left) wx wz (leg lengths) wp (leg lengths; how far ahead the pivot on the ground is) -> the solved figure moved as one
 *            piece: a rider together with the bike, about the spot where the tyre touches the ground. The root stays upright. `leaning` gives the same movement to a vehicle
 *   leg      fx fy fz (leg lengths; offset of the planted foot from under the hip)  fm (0..1 fx counts from the middle line instead: feet on a narrow deck)  fp (heel up +, toes up -) fyaw (toes out) fr toe kn (knee out)  ku (0..1 the knee of a sitting leg points up instead of forward)
 *            fa (0..1 the target is the ankle itself: a foot in the air turns about its ankle, a planted one rolls over heel and ball)
 *            off (0..1 pushing off: a foot out of reach leaves the ground; otherwise the hips come down to it)
 *            fk (0..1 use the angles instead of IK) lf la lt kb   gd (leg lengths; ground under this foot is higher or lower than under the hips: steps, slopes)
 *   arm      af (forward) aa (sideways) ax (across) at (twist in) el (elbow) fo (forearm roll in) wf wd (wrist) sh sf (shoulder up / forward)
 *            ik (0..1 use the target) x y z (arm lengths: outwards, up, forward from between the shoulders) eh (elbow out) rs (0..1 target in ground space)  lg (0..1, with rs: x y z in leg lengths, so that hands and feet can share the steps of a ladder)
 *            hs (0..1 target measured along the heading instead of the chest, so a twisting torso does not drag a strike off course)
 *            ho (0..1 aim the hand) bp by br (handshake grip pitched forward / turned out / rolled palm-down) os (0..1 aim relative to the chest)
 *            cl (0..1 keep an aimed arm out of the torso: lift the elbow, then move the hand forward; on by itself, except for raised arms, hands on the thighs and lying on the front)
 *            on (0..1 rest the palm on the own thigh: y = share of the way to the knee)  ls (0..1 target on the ledge: x, y above it, z past the edge)
 *            vs (0..1 target fixed to a vehicle: x y z from where the shoulders are when this body sits on it at rest. mh mz ml = hy, hz and lean of that seat, the same in every pose of a clip)
 *            rim ra (0..1 hand on a steering wheel; degrees from the top of the wheel outwards). Only ride.ts reads these, to find a real wheel; clips place the hand on an imagined one as well
 *            stock (0..1, right hand only: a long gun sits against the shoulder. The grip goes to wherever the end of the stock of the gun this character holds meets the dressed body, in line with the eye;
 *                  x y z then only say how far the hand has moved away from SHOULDERED, so recoil and reloads are written as usual)
 *            tip tl tz (0..1, right hand only: a long tool reaches the ground. tl and tz say where on the tool its lowest point is, in metres up the grip and ahead of it; the pitch `bp` then follows from how high
 *                  this body holds the hand, and the hand comes down if the tool would be too short)
 *            wpn (0..1 hold the weapon in the right hand) gx gy gz (metres along that weapon)
 *            c (finger curl 0..1) ix (extra index curl) th (extra thumb curl)
 *   tweaks   + and everything that begins with it: changes somebody made by hand to a finished clip, see tweak.ts
 *   chains   tc ta tk tf tr tw, xw xf xg xa xc l.xt r.xt -> tentacles, tails, stalks, wing fingers and the legs of a spider, see chains.ts
 */
import { Matrix4, Quaternion, Vector3 } from 'three';
import type { BodyState } from './body';
import { flex, settle, stepLeg, type Chain } from './chains';
import { measureGirth, sunk, type Girth } from './girth';
import type { Part } from './types';
import { clamp, lerp, smooth } from './rng';
import { amend, bend, frame } from './limb';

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
  /** a clip that has to be made to measure for whoever plays it, see ride.ts; `bake` asks for it */ forBody?: (R: Rig) => Clip;
  /** one half of a clip for two: the other half, and which of the two this is. See pair.ts */ mate?: { duo: import('./pair').Duo; role: 'a' | 'b' };
  /** the same movement on another clock: `of` as it was, `at` its time for a time of this clip, `to` the other way round. See tweak.ts */ pace?: { of: Clip; at(t: number): number; to(t: number): number };
  /** an animation somebody made by tweaking another: the id of that one, see tweak.ts */ from?: string;
  /** keeps its root motion in an in-place export: it leads from one spot to another and would be wrong without */ rooted?: boolean;
}
export interface Track { t: number[]; v: number[] }

const D2R = Math.PI / 180, X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
const ax = (a: Vector3, d: number) => new Quaternion().setFromAxisAngle(a, d * D2R);
const mul = (...q: Quaternion[]) => q.reduce((a, b) => a.clone().multiply(b));
/** expand `b.` channels */
export function P(...src: Pose[]): Pose { const o: Pose = {}; for (const p of src) for (const k in p) { if (k.startsWith('b.')) { o['l.' + k.slice(2)] = p[k]; o['r.' + k.slice(2)] = p[k]; } else o[k] = p[k]; } return o; }
const FLIP = /^(hx|hyaw|hr|ht|syaw|sr|nyaw|nr|rx|ryaw|wtilt|wyaw|wx|steer|vx|vyaw|vroll|tw|[lr]\.xt)$/;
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
const UPPER = /^(sp|syaw|sr|np|nyaw|nr|hl|ta|tk|tf|tr|tw)$|^\+(chest|head|shoulder|hand|elbow|fingers)|^[lr]\.(af|aa|ax|at|el|fo|wf|wd|sh|sf|ik|x|y|z|eh|rs|vs|cl|on|ls|ho|bp|by|br|os|wpn|stock|gx|gy|gz|c|ix|th)$/;
/** seconds a wave takes down a tentacle; loops round this so that it closes */
export const WAVE = 2.4;
/** channel values at a time. `layer` replaces everything above the waist: run while aiming, walk while drinking. */
export function evalClip(c: Clip, t: number, layer?: Clip | null, tl = t): Pose {
  const one = (c: Clip, t: number): Pose => { if (c.pace) return one(c.pace.of, c.pace.at(t)); const u = c.loop ? (((t / c.dur) % 1) + 1) % 1 : clamp(t / c.dur, 0, 1), p: Pose = { ...c.base }; for (const k in c.tracks) p[k] = sampleTrack(c.tracks[k], u, c.loop); p.tc = c.loop ? u * Math.max(1, Math.round(c.dur / WAVE)) : (u * c.dur) / WAVE; c.fn?.(p, u * c.dur, u); return p; };
  const p = one(c, t); return layer ? overlay(p, one(layer, tl)) : p;
}
/** everything above the waist from `q`, legs and hips from `p`; changes and returns p */
export function overlay(p: Pose, q: Pose): Pose { const bob = (p.sp ?? 0) * 0.35, tw = (p.syaw ?? 0) * 0.35; for (const k in p) if (UPPER.test(k)) delete p[k]; for (const k in q) if (UPPER.test(k)) p[k] = q[k]; p.sp = (p.sp ?? 0) + bob; p.syaw = (p.syaw ?? 0) + tw - (p.hyaw ?? 0) + (q.hyaw ?? 0); return p; }
/** what the solver assumes for a channel nobody set, where that is not 0 */
const REST: Pose = { hl: 0.75, ta: 1, 'l.c': 0.2, 'r.c': 0.2 };
/** channel-wise blend of two poses of the same kind, such as two gaits at the same point of the stride */
export function mix(a: Pose, b: Pose, w: number): Pose { if (w <= 0) return a; if (w >= 1) return b; const o: Pose = {}; for (const k in a) o[k] = lerp(a[k], b[k] ?? REST[k] ?? 0, w); for (const k in b) if (!(k in a)) o[k] = lerp(REST[k] ?? 0, b[k], w); return o; }
/** take the arms and spine of `q` as they are, without the running bob that overlay adds */
export function graft(p: Pose, q: Pose): Pose { const o: Pose = {}; for (const k in p) if (!UPPER.test(k)) o[k] = p[k]; for (const k in q) if (UPPER.test(k)) o[k] = q[k]; return o; }
/** where some joints of a solved frame are, relative to the character's root */
export function joints(R: Rig, f: Frame, names: string[]): Vector3[] { const Q: Quaternion[] = [], T: Vector3[] = [], B = R.b.bones; for (let i = 0; i < R.n; i++) { const p = B[i].parent; if (p < 0) { Q[i] = f.rot[i].clone(); T[i] = f.root.clone(); } else { Q[i] = Q[p].clone().multiply(f.rot[i]); T[i] = (i === R.I.pelvis ? f.pelvis : B[i].offset).clone().applyQuaternion(Q[p]).add(T[p]); } } return names.map(n => T[R.I[n]]); }

// ---- rig ------------------------------------------------------------------------------------
export interface Rig {
  b: BodyState; I: Record<string, number>; n: number; leg: [number, number]; arm: [number, number]; ankle: number; ball: Vector3; heel: Vector3; armClear: number; girth: Girth; ledge: { y: number; z: number; past: number }; /** 0 for most bodies; towards 1 and beyond the more the dressed chest sticks out compared to the length of the arms, as on a dwarf */ stout: number; seat: number; chest: number; k: number; /** top of the head with hair and hat, above the head joint */ crown: number; /** where a gun stock rests: `at` from the middle between the shoulders to the front of the clothes there, `back` from the grip to the end of the stock */ butt: { at: Vector3; back: number };
  refSock: Record<'l' | 'r', Quaternion>; sockOff: Record<'l' | 'r', Vector3>; held: Record<'l' | 'r', boolean>; samples: number[]; /** shoulders of this body on seats it has tried, see `vs` */ seats: Map<string, Vector3>;
  posture: { hunch: number; swagger: number; stance: number; armSpread: number };
}
/** hanging by the hands: also how the rig finds out how high a ledge this body can reach */
export const HANG: Pose = P({ 'b.fk': 1, 'b.lf': 6, 'b.kb': 14, 'b.fp': 42, 'b.ik': 1, 'b.x': 0.34, 'b.y': 0.97, 'b.z': 0.2, 'b.ho': 1, 'b.br': 90, 'b.bp': -70, 'b.c': 0.6, 'b.eh': 50, np: -18, hy: 0.1 });
function crownOf(b: BodyState, parts: Part[]) { const on = b.bones.map(x => /^(head|jaw|eye)/.test(x.name)), y0 = b.bones[b.boneIndex.head].bindPos.y; let y = b.height - y0; for (const p of parts) for (let i = 0; i < p.position.length / 3; i++) if (on[p.skinIndex[i * 4]] && p.skinWeight[i * 4] > 0.5) y = Math.max(y, p.position[i * 3 + 1] - y0); return y; }
/** x y z of the right hand in the pose the `stock` channel measures from */
export const SHOULDERED = [0.2, -0.1, 0.3] as const;
/** the hollow between shoulder and chest, measured on whatever is worn there, and the length of the stock behind the hand */
function buttOf(b: BodyState, parts: Part[], k: number): Rig['butt'] {
  const I = b.boneIndex, r = b.bones[I.upperarm_r].bindPos, l = b.bones[I.upperarm_l].bindPos, half = (l.x - r.x) / 2, mid = l.clone().add(r).multiplyScalar(0.5), sock = b.bones[I.hand_r_socket], home = new Matrix4().compose(sock.bindPos, sock.bindRot, V(1, 1, 1)).invert(), own = new Set(b.recipe.equipment.filter(e => !e.hidden && e.socket === 'hand_r_socket').map(e => e.uid));
  const x = -half * 0.86, y = -0.012 * b.height, q = V(); let z = 0, back = 0;
  for (const p of parts) for (let i = 0; i < p.position.length / 3; i++) { q.fromArray(p.position, i * 3); if (own.has(p.uid ?? '')) back = Math.min(back, q.applyMatrix4(home).z); else if ((p.kind === 'body' || p.kind === 'garment') && Math.abs(q.x - mid.x - x) < half * 0.2 && Math.abs(q.y - mid.y - y) < 0.045 * b.height) z = Math.max(z, q.z - mid.z); }
  return { at: V(-half * 0.56, y, z - 0.012 * b.height), back: back < -0.15 ? -back : 0.3 * k };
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
  const girth = measureGirth(b, parts), front = (girth.front - sh.z) / al, stout = Math.min(1.4, Math.max(0, front - 0.49) / 0.12);
  const k = (h.kind === 'block' ? 1.12 : 1) * clamp(H / 1.75, 0.72, 1.15), rig: Rig = { b, I, n: b.bones.length, stout, ledge: { y: 0, z: 0, past: 0.155 * H + 0.08 }, leg: [d('thigh_l', 'calf_l'), d('calf_l', 'foot_l')], arm: [d('upperarm_l', 'lowerarm_l'), d('lowerarm_l', 'hand_l')], ankle: foot.y, ball, heel: V(0, -foot.y, -foot.y * 0.75), armClear: clamp(clear, 0, 38), girth, seat: back * 0.95, crown: crownOf(b, parts), butt: buttOf(b, parts, k), chest, k, refSock, sockOff, held, samples, seats: new Map(), posture: r.posture };
  const [hl, hr] = joints(rig, solve(rig, HANG, true), ['hand_l_socket', 'hand_r_socket']); rig.ledge.y = (hl.y + hr.y) / 2 - 0.01; rig.ledge.z = (hl.z + hr.z) / 2 - 0.04; return rig;
}
/** the movement of the `w` channels, in metres: put it in front of anything that leans along with the figure */
export function leaning(p: Pose, L: number): Matrix4 { const z = (p.wp ?? 0) * L; return new Matrix4().makeTranslation((p.wx ?? 0) * L, 0, (p.wz ?? 0) * L + z).multiply(new Matrix4().makeRotationFromQuaternion(mul(ax(X, -(p.wnose ?? 0)), ax(Z, -(p.wtilt ?? 0)), ax(Y, p.wyaw ?? 0)))).multiply(new Matrix4().makeTranslation(0, 0, -z)); }
function seated(R: Rig, c: Pose): Vector3 { const h = c.mh ?? 0, z = c.mz ?? 0, l = c.ml ?? 0, key = `${h} ${z} ${l}`; let v = R.seats.get(key); if (!v) { const [a, b] = joints(R, solve(R, { hy: h, hz: z, hp: l / 2, sp: l / 2, 'l.fk': 1, 'r.fk': 1, 'l.lf': 70, 'r.lf': 70 }, true), ['upperarm_l', 'upperarm_r']); R.seats.set(key, (v = a.add(b).multiplyScalar(0.5))); } return v; }
export interface Frame { rot: Quaternion[]; root: Vector3; pelvis: Vector3 }

/** a point swinging from a to b about c, so a hand raised from the hip to the brow does not pass through the shoulder */
function arc(c: Vector3, a: Vector3, b: Vector3, k: number) { if (k >= 1) return c.clone().add(b); const la = a.length() || 1e-6, lb = b.length() || 1e-6, u = a.clone().divideScalar(la); return u.applyQuaternion(new Quaternion().slerp(new Quaternion().setFromUnitVectors(u, b.clone().divideScalar(lb)), k)).multiplyScalar(lerp(la, lb, k)).add(c); }

export function solve(R: Rig, c: Pose, inPlace = false): Frame {
  const g = (k: string, d = 0) => c[k] ?? d, { b, I } = R, B = b.bones, D: Quaternion[] = new Array(R.n), pos: Vector3[] = new Array(R.n), Lg = R.leg[0] + R.leg[1], La = R.arm[0] + R.arm[1], po = R.posture, upright = 1 - Math.max(g('hg'), g('gnd'));
  const G = (i: number) => D[i].clone().multiply(B[i].q).multiply(B[i].rNat), place = (n: string) => { const i = I[n], p = B[i].parent; pos[i] = B[i].offset.clone().applyQuaternion(G(p)).add(pos[p]); return pos[i]; };
  const euler = (y: number, p: number, r: number) => mul(ax(Y, y), ax(X, p), ax(Z, -r));
  D[0] = new Quaternion(); pos[0] = V();
  // ---- hips
  const pel = (D[I.pelvis] = euler(g('hyaw'), g('hp'), g('hr')).multiply(ax(Y, g('ht')))), nP = B[I.pelvis].native, hipL = B[I.thigh_l].native.clone().sub(nP), hipR = B[I.thigh_r].native.clone().sub(nP), jL = hipL.clone().applyQuaternion(pel), jR = hipR.clone().applyQuaternion(pel), mid = jL.clone().add(jR).multiplyScalar(0.5);
  let hipY = R.ankle + Lg * 0.994 * (1 + g('hy')); hipY = lerp(hipY, R.leg[1] + R.ankle + R.seat * 0.75, g('hc')); hipY = lerp(hipY, R.seat, g('hg'));
  const hp = V(g('hx') * Lg, hipY, g('hz') * Lg).sub(mid);
  // foot goals first: the hips may not float higher than the legs allow
  const feet = (['l', 'r'] as const).map(s => { const sg = s === 'l' ? 1 : -1, q = (k: string, d = 0) => g(s + '.' + k, d), yaw = ax(Y, sg * q('fyaw')), hold = (1 - smooth(0, 0.12, q('fy'))) * (1 - q('fa')) * clamp(1 - q('fk') * 2, 0, 1); let fp = q('fp'), fD = new Quaternion(), an = V();
    const base = V(sg * ((b.hipHalf + 0.1 * po.stance * upright * Lg) * (1 - q('fm')) + q('fx') * Lg), R.ankle + (q('fy') + q('gd')) * Lg, q('fz') * Lg), roll = (a: number) => { fp = a; fD = mul(yaw, ax(X, a), ax(Z, sg * q('fr'))); const piv = a > 0 ? R.ball : R.heel; an = base.clone().addScaledVector(piv.clone().applyQuaternion(yaw).sub(piv.clone().applyQuaternion(fD)), 1 - q('fa')); }; roll(fp);
    // pushing off with a leg that is too short: roll a little further up onto the toes and let go, instead of dragging the whole body down to the foot
    const off = q('off'); if (off && hold) { const far = hp.clone().add(s === 'l' ? jL : jR).distanceTo(an) - Lg * 0.97; if (far > 0) roll(fp + off * hold * smooth(0, 15, fp) * Math.min(16, (far / Lg) * 160)); }
    if (q('fa')) an.y = Math.max(an.y, lerp(an.y, 0.01 * Lg - R.ball.clone().multiplyScalar(1.35).setY(R.ball.y).applyQuaternion(fD).y, q('fa'))); // toes clear the ground however long the foot is
    return { s, sg, base, fD, an, fp, fk: q('fk'), hold: hold * (1 - off), off, hip: s === 'l' ? jL : jR, q }; });
  for (const f of feet) { if (!f.hold) continue; const h = hp.clone().add(f.hip), dx = Math.hypot(h.x - f.an.x, h.z - f.an.z), m = f.an.y + Math.sqrt(Math.max(0, (Lg * 0.9985) ** 2 - dx * dx)); if (h.y > m) hp.y -= (h.y - m) * f.hold; }
  pos[I.pelvis] = hp.clone(); let pel0 = hp.y;
  // ---- legs
  for (const f of feet) { const { s, sg, q } = f, hj = place('thigh_' + s), th = I['thigh_' + s], ca = I['calf_' + s], ft = I['foot_' + s], bl = I['ball_' + s];
    const yawF = pel.clone().multiply(ax(X, -q('lf'))).multiply(ax(Z, sg * q('la'))).multiply(ax(Y, sg * q('lt'))), kF = yawF.clone().multiply(ax(X, q('kb'))), fF = kF.clone().multiply(ax(X, f.fp)); let tD = yawF, cD = kF, fD = fF;
    if (f.fk < 1) { const fwd = V(0, 0, 1).applyQuaternion(ax(Y, sg * (q('fyaw') * 0.75 + q('kn')) + g('hyaw') * 0.3)).addScaledVector(Y, 0.05).lerp(V(sg * Math.sin(q('kn') * D2R), 1, 0), q('ku')), k = bend(hj, f.an, R.leg[0], R.leg[1], fwd, 0.05 * f.off), t = k.mid.clone().sub(hj).normalize(), u = k.end.clone().sub(k.mid).normalize(), hx = k.pole.clone().cross(k.end.clone().sub(hj)).normalize(); // knee hinge: +X when standing
      const DN = V(0, -1, 0); const tI = frame(DN, X, t, hx), cI = frame(DN, X, u, hx); tD = tI.slerp(yawF, f.fk); cD = cI.slerp(kF, f.fk); fD = f.fD.clone().slerp(fF, f.fk); }
    D[th] = tD; place('calf_' + s); D[ca] = cD; place('foot_' + s); D[ft] = fD; place('ball_' + s); const contact = (1 - f.fk) * (1 - smooth(0, 0.25, q('fy'))); D[bl] = fD.clone().multiply(ax(X, -Math.max(0, f.fp) * contact - q('toe'))); }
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
    // stocky bodies reach around the chest: wider and further out. Not where a hand is meant to lie on the body, goes up or is stretched out already, nor lying down
    const stock = s === 'r' ? q('stock') : g('r.stock') * q('wpn'), round = R.stout * q('cl', 1) * (1 - stock) * (1 - q('on')) * (1 - smooth(0.2, 0.6, q('y'))) * (1 - smooth(0.5, 0.9, q('z'))) * (1 - smooth(0.86, 0.97, -Z.clone().applyQuaternion(ch).y)), ahead = smooth(-0.07, 0.05, q('z')), both = s === 'r' ? g('l.wpn') : 0;
    // two-handed weapons (both) are held higher and further out, so the left arm gets around the chest to the grip
    const wide = q('x') + lerp(0.2 * (1 - smooth(0.3, 0.6, q('x'))), 0.1, both) * round, deep = q('z') + (0.18 + 0.3 * both) * round * ahead;
    let goal = V(sg * wide * La, (q('y') + 0.35 * both * round * smooth(0, 0.4, -q('y'))) * La, deep * La + Math.max(0, R.chest - 0.17 * La) * 0.8 * ahead).applyQuaternion(ch.clone().slerp(ax(Y, (g('hyaw') + sy) * 0.15), q('hs'))).add(base); if (q('rs')) goal = goal.lerp(V(sg * (q('x') + 0.2 * round), q('y'), q('z')).multiplyScalar(lerp(La, Lg, q('lg'))).add(V(g('hx') * Lg, 0, g('hz') * Lg)), q('rs')); if (q('vs')) goal.lerp(V(sg * q('x') * La, q('y') * La, q('z') * La).add(seated(R, c)), q('vs'));
 const sld = s === 'l' && ik && !wpn && g('hg') < 0.5 && R.b.recipe.equipment.some(e => !e.hidden && e.socket === 'shield_socket') ? ik : 0; if (sld) { goal.addScaledVector(V(0.05, -0.12, 0.2).applyQuaternion(ax(Y, g('hyaw') + sy * 0.5)), sld * La); } // carry a shield clear of the shoulder
    if (stock && s === 'r') { // the end of the stock against the shoulder, the barrel under the eye
      const fwd = Z.clone().applyQuaternion(new Quaternion().slerp(ch, q('os'))), at = R.butt.at.clone().applyQuaternion(ch).add(base), [x, y, z] = SHOULDERED;
      // short arms and long stocks: the elbow has to stay bent, so the end of the stock then sits deeper in the shoulder
      at.addScaledVector(fwd, Math.min(R.butt.back, Math.max(0.1 * La, 0.74 * La + 0.04 * R.k - at.clone().sub(base).dot(fwd))));
      goal.lerp(at.add(V(sg * (q('x') - x), q('y') - y, q('z') - z).multiplyScalar(La).applyQuaternion(ch.clone().slerp(ax(Y, (g('hyaw') + sy) * 0.15), q('hs')))), stock); }
    if (q('ls')) goal.lerp(V(sg * q('x') * La, g('lh') * R.ledge.y + q('y') * La, g('lz') * (R.ledge.z + R.ledge.past) - R.ledge.past + q('z') * La), q('ls'));
    // long arms would sink into the ground they rest on: keep the palm above it
    if (g('hg') > 0.5) { const low = R.sockOff[s].length() * (R.held[s] ? 1.5 : 1.15); if (ik < 0.5) { const h = B[ua].native.clone().sub(B[I.spine_03].native).applyQuaternion(ch).add(pos[I.spine_03]).addScaledVector(dir, R.arm[0]).addScaledVector(A.clone().applyQuaternion(fF), R.arm[1]); if (h.y < low) { h.y = low; goal = h; ik = 1; } } else goal.y = Math.max(goal.y, low); }
    let pitch = q('bp'); if (s === 'r' && q('tip')) { const y = q('tl'), z = q('tz'), long = Math.hypot(y, z) * R.k, low = 0.015; goal.y = lerp(goal.y, Math.min(goal.y, low + long * 0.93), q('tip')); pitch = lerp(pitch, Math.acos(-clamp((goal.y - low) / long, 0, 0.98)) / D2R - Math.atan2(z, y) / D2R, q('tip')); }
    let hS = mul(ax(Y, sg * q('by')), ax(X, pitch), ax(Z, sg * q('br'))); if (q('os')) hS = hS.slerp(ch.clone().multiply(hS), q('os')); if (wpn) { const o = V(q('gx'), q('gy'), q('gz')).multiplyScalar(R.k).applyQuaternion(wR).add(wP); goal.lerp(o, wpn); hS = hS.slerp(wR.clone().multiply(mul(ax(Y, sg * q('by')), ax(X, q('bp')), ax(Z, sg * q('br')))), wpn); }
    if (q('on')) { // palm down on the thigh, thumb on the inside, fingers towards the knee
      const th = I['thigh_' + s], t = pos[I['calf_' + s]].clone().sub(pos[th]).normalize(), n = Z.clone().applyQuaternion(D[th]).addScaledVector(t, -Z.clone().applyQuaternion(D[th]).dot(t)).normalize(), px = n.clone().multiplyScalar(sg), own = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(px, t.clone().cross(px), t));
      goal.lerp(pos[th].clone().addScaledVector(t, R.leg[0] * q('y')).addScaledVector(n, R.girth.lap[s] + 0.012 * b.height), q('on')); hS = hS.slerp(own.multiply(ax(X, sg * -q('by'))), q('on')); }
    const hO = hS.multiply(R.refSock[s].clone().invert()), ho = Math.max(q('ho'), wpn, q('on')), so = R.sockOff[s], aim = ik ? goal.clone().sub(so.clone().applyQuaternion(hO).multiplyScalar(ho)) : goal;
    // shoulder girdle follows raised arms
    const reach = dir.clone().lerp(aim.clone().sub(base).normalize(), ik).normalize(), up = Math.max(0, Math.asin(clamp(reach.clone().applyQuaternion(ch.clone().invert()).y, -1, 1)) / D2R + 5); place('clavicle_' + s); D[cl] = ch.clone().multiply(ax(Z, sg * (q('sh') + up * 0.3))).multiply(ax(Y, -sg * q('sf'))); const sj = place('upperarm_' + s);
    let uD = uF, fD = fF, hD: Quaternion;
    if (ik) { // halfway between angles and target the hand swings about the shoulder from one place to the other and the elbow swings between its two directions.
      // the elbow hangs below a hand held out in front; carrying that along to where the hand really is keeps it from flipping over
      const ahead = V(0, -0.34, 0.94).applyQuaternion(ch), front = Z.clone().applyQuaternion(ch), own = Y.clone().applyQuaternion(uF).cross(dir).multiplyScalar(sg);
      const reachFor = (out: number, push: number) => { const e = (q('eh') + out) * D2R, to = aim.clone().addScaledVector(front, push), pole = V(sg * (Math.sin(e) + 0.12), -Math.cos(e) * 0.85, 0).applyQuaternion(ch).applyQuaternion(new Quaternion().setFromUnitVectors(ahead, to.clone().sub(sj).normalize())), at = arc(sj, dir.clone().multiplyScalar(R.arm[0]).addScaledVector(A.clone().applyQuaternion(fF), R.arm[1]), to.sub(sj), ik), k = bend(sj, at, R.arm[0], R.arm[1], own.clone().lerp(pole.normalize(), ik)), u = k.mid.clone().sub(sj).normalize(), f = k.end.clone().sub(k.mid).normalize(), n = k.end.clone().sub(sj).cross(k.pole).multiplyScalar(sg).normalize(); /* from the reach, not from the upper arm: in a tightly folded arm that one passes the pole and the elbow would flip over */ return { mid: k.mid, uI: frame(A, Y, u, n), fI: frame(A, Y, f, n) }; };
      let out = 0, push = 0; /* hands on the own thighs, or on the ground under a body lying on its front, are where they should be, and an arm reaching up is out of the way anyway */ const clear = q('cl', (1 - q('on')) * (1 - smooth(0.86, 0.97, -front.y)) * (1 - smooth(0, 0.5, Y.clone().applyQuaternion(ch).dot(aim.clone().sub(sj).normalize())))); if (clear) { const sink = sunk(R.girth, b, D, pos), depth = (v: Vector3) => Math.max(0, sink(v) - 0.017 * b.height), hit = (o: number, p: number) => { const r = reachFor(o, p); return R.girth.arm[s].fore.reduce((m, v) => Math.max(m, depth(v.clone().applyQuaternion(r.fI).add(r.mid))), depth(r.mid)); }, room = Math.max(0, 52 + 15 * Math.min(1, R.stout) - q('eh')), far = (0.4 + 0.1 * Math.min(1, R.stout)) * La; out = room * cheapest(k => hit(k * room, 0) / b.height) * clear; if (!wpn && !stock && !q('ls') && !q('rs') && !q('vs')) push = far * cheapest(k => hit(out, far * k) / b.height) * clear; }
      const { uI, fI } = reachFor(out, push); let fI2 = fI.clone().multiply(ax(X, q('fo'))); if (ho) { const rel = fI.clone().invert().multiply(hO); let tw = 2 * Math.atan2(rel.x, rel.w); if (tw > Math.PI) tw -= 2 * Math.PI; if (tw < -Math.PI) tw += 2 * Math.PI; tw *= smooth(0, 0.4, rel.x * rel.x + rel.w * rel.w); /* a hand folded right back has no twist to speak of */ fI2 = fI2.slerp(fI.clone().multiply(new Quaternion().setFromAxisAngle(X, tw * 0.6 * (1 - smooth(1.9, Math.PI, Math.abs(tw))))), ho); }
      uD = uI; fD = fI2; }
    hD = wrist(fD); if (ho) hD = hD.slerp(hO, ho); D[ua] = uD; place('lowerarm_' + s); D[la] = fD; place('hand_' + s); D[ha] = hD;
    if (s === 'r') { wR = hD.clone().multiply(R.refSock.r); wP = so.clone().applyQuaternion(hD).add(pos[ha]); }
    const grip = R.held[s] || wpn > 0.5 ? Math.max(0.86, q('c')) : q('c', 0.2), ix = clamp(grip + q('ix'), -0.1, 1.05); ['index', 'middle', 'ring', 'pinky'].forEach((f, i) => { const cu = i ? Math.min(1.05, grip * (1 + i * 0.03)) : ix; let d = hD.clone(); [74, 84, 48].forEach((a, j) => { const id = I[`${f}_0${j + 1}_${s}`]; d = d.clone().multiply(ax(Z, -sg * a * cu)); if (!j) d.multiply(ax(Y, sg * (i - 1.4) * 4 * (cu - 0.35))); D[id] = d; }); });
    const tc = clamp(grip + q('th'), 0, 1); let d = hD.clone(); [[34, 26], [22, 24], [10, 34]].forEach(([p, r], j) => { d = d.clone().multiply(ax(X, p * tc)).multiply(ax(Y, sg * r * tc * 0.6)); D[I[`thumb_0${j + 1}_${s}`]] = d; }); }
  // ---- what somebody changed by hand, now that everything else is settled
  if (c['+']) { amend(R, c, D, pos, { foot: s => 1 - feet[s === 'l' ? 0 : 1].fk, hand: s => ({ aimed: Math.max(g(s + '.ho'), s === 'l' ? g('l.wpn') : 0, g(s + '.on')), rests: g(s + '.ik') * Math.max(g(s + '.rs'), g(s + '.vs'), g(s + '.ls'), g(s + '.on'), g(s + '.rim')), tool: s === 'l' ? g('l.wpn') : 0 }), look: hl }); hp.copy(pos[I.pelvis]); pel0 = hp.y; }
  for (let i = 0; i < R.n; i++) if (B[i].socket) D[i] = D[B[i].parent]; else if (B[i].chain) D[i] = flex(B[i].chain!, D, c, 1 - upright, clamp(1 - hp.y / (R.ankle + Lg), 0, 1));
  if (g('gnd')) hp.y -= lowest(R, D, pos) * g('gnd');
  // nothing sinks into the floor: lift the whole body by whatever a toe or a fingertip is short of
  let sink = 0; const dy = hp.y - pel0; if (!b.limbless) for (const s of ['l', 'r']) { for (const n of ['middle_01_', 'middle_02_', 'middle_03_', 'pinky_01_', 'pinky_02_', 'pinky_03_']) sink = Math.max(sink, 0.006 - place(n + s).y - dy); sink = Math.max(sink, R.ankle + R.ball.y - 0.004 + Math.min(0, g(s + '.gd')) * Lg - pos[I['ball_' + s]].y - dy); } hp.y += sink;
  // ---- legs that stand by themselves, now that the height of the body is settled
  for (let i = 0; i < R.n; i++) { const x = B[i].chain; if (!x?.leg || x.k) continue; const f = feet[x.leg.half === 'l' ? 0 : 1], home = V(f.sg * (b.hipHalf + 0.1 * po.stance * upright * Lg), R.ankle, 0), turn = D[x.base], free = 1 - f.fk;
    stepLeg([0, 1, 2].map(k => B[i + k].chain as Chain), { foot: f.base.clone().sub(home).multiplyScalar(free), hip: B[i].offset.clone().applyQuaternion(G(x.base)).add(hp), turn, at: hp, home: B[x.base].bindPos, p: c }).forEach((q, k) => { D[i + k] = q; }); }
  for (let i = 0, at = V(); i < R.n; i++) { const x = B[i].chain; if (!x?.floor) continue; if (!x.k) at = B[i].offset.clone().applyQuaternion(G(x.base)).add(hp); const s = settle(x, D[i], at, D[x.base]); D[i] = s.q; at = s.end; }
  // ---- local rotations
  const rot = B.map((x, i) => (x.parent < 0 ? new Quaternion() : G(x.parent).invert().multiply(G(i)).normalize()));
  rot[0].copy(ax(Y, inPlace ? 0 : g('ryaw')));
  if (['wtilt', 'wnose', 'wyaw', 'wx', 'wz'].some(k => c[k])) { const W = leaning(c, Lg), up = G(0); rot[I.pelvis].premultiply(up.clone().invert().multiply(new Quaternion().setFromRotationMatrix(W)).multiply(up)); hp.applyMatrix4(W); }
  const m = inPlace ? 0 : 1, rl = g('rl'), E = R.ledge; return { rot, root: V(g('rx') * Lg * m, g('ry') * lerp(Lg, E.y / 1.6, rl), g('rz') * lerp(Lg, (E.z + E.past) / 0.62, rl) * m), pelvis: hp };
}
/** the smallest correction (0..1) that clears the body, not the first one: it follows the surface, while a guess from the depth would twitch from frame to frame */
function least(hit: (k: number) => number) { if (hit(0) < 5e-4) return 0; let lo = 0, hi = 1; for (let n = 0; n < 9; n++) { const m = (lo + hi) / 2; if (hit(m) < 5e-4) hi = m; else lo = m; } return (hi * hi) / (hi + 0.04); } // eases in, within the gap that is kept anyway
/** the same for a way out that may lead through something else first: a weighted mean of all distances, so the answer glides where a search would jump */
function cheapest(hit: (k: number) => number) { const h0 = hit(0); if (h0 <= 0) return 0; let s = 0, w = 0; for (let n = 0; n <= 12; n++) { const k = n / 12, c = Math.exp(-((n ? hit(k) : h0) + 0.015 * k) / 0.003); s += c * k; w += c; } return (s / w) * smooth(0, 0.008, h0); }
/**
 * Arms swung by angles know nothing about the body they belong to. Where the forearm or hand would pass through the torso, turn the forearm
 * outwards, because that is what a person does, and lift the elbow a little. `amount` fades the correction out for raised arms.
 */
function clearOfBody(R: Rig, s: 'l' | 'r', D: Quaternion[], pos: Vector3[], ch: Quaternion, swing: (open: number, turn: number) => Quaternion[], wrist: (f: Quaternion) => Quaternion, elbow: number, curl: number, amount: number): Quaternion[] {
  const { b, girth: G } = R, i = b.boneIndex['spine_03'], A = V(s === 'l' ? 1 : -1), sj = b.bones[b.boneIndex['upperarm_' + s]].native.clone().sub(b.bones[i].native).applyQuaternion(ch).add(pos[i]), bent = Math.sin(clamp(elbow, 0, 90) * D2R), TURN = 48, hull = G.arm[s], depth = sunk(G, b, D, pos), fist = ax(Z, (s === 'l' ? -1 : 1) * 115 * curl), deepest = (at: Vector3, q: Quaternion, pts: Vector3[]) => pts.reduce((m, p) => Math.max(m, depth(p.clone().applyQuaternion(q).add(at))), 0);
  const joint = (u: Quaternion) => A.clone().applyQuaternion(u).multiplyScalar(R.arm[0]).add(sj), forearm = ([u, f]: Quaternion[]) => deepest(joint(u), f, hull.fore);
  const hand = ([u, f]: Quaternion[]) => { const wr = A.clone().applyQuaternion(f).multiplyScalar(R.arm[1]).add(joint(u)), h = wrist(f); return Math.max(deepest(wr, h, hull.palm), deepest(hull.knuckles.clone().applyQuaternion(h).add(wr), h.clone().multiply(fist), hull.fingers)); };
  if (!amount) return swing(0, 0);
  const lift = 45 * least(k => forearm(swing(45 * k, 0))), out = (k: number) => swing((lift + k * lerp(50, 22, bent)) * amount, k * TURN * bent * amount);
  return out(least(k => hand(out(k))));
}
/** lowest point of the posed body, from a sparse set of skin points */
function lowest(R: Rig, D: Quaternion[], pos: Vector3[]) {
  const { b } = R, h = b.human, B = b.bones, M: { q: Quaternion; p: Vector3; o: Vector3 }[] = []; let y = 1e9; const at = (i: number): Vector3 => { if (!pos[i]) { const p = B[i].parent; pos[i] = B[i].offset.clone().applyQuaternion(D[p].clone().multiply(B[p].q).multiply(B[p].rNat)).add(at(p)); } return pos[i]; }, v = V();
  for (const s of R.samples) { let py = 0; for (let k = 0; k < 4; k++) { const w = h.skinWeight[s * 4 + k]; if (!w) continue; const i = h.skinIndex[s * 4 + k], m = (M[i] ??= { q: D[i].clone().multiply(B[i].q).multiply(B[i].bindE.clone().invert()), p: at(i), o: B[i].bindPos }); v.set(b.pos[s * 3], b.pos[s * 3 + 1], b.pos[s * 3 + 2]).sub(m.o).applyQuaternion(m.q); py += w * (v.y + m.p.y); } y = Math.min(y, py); }
  return y - 0.006;
}

// ---- baking ---------------------------------------------------------------------------------
export interface Baked { clip: Clip; fps: number; count: number; times: Float32Array; rot: Float32Array[]; root: Float32Array; pelvis: Float32Array; /** the only bones this clip moves, for poses laid over others; every one of them is written, even at rest */ only?: Set<number> }
/** sample a clip into plain keyframes for export */
export function bake(R: Rig, c: Clip, o: { fps?: number; inPlace?: boolean; speed?: number; layer?: Clip | null } = {}): Baked {
  if (c.forBody) return bake(R, c.forBody(R), o); if (c.rooted) o = { ...o, inPlace: false };
  const fps = o.fps ?? 30, dur = c.dur / (o.speed ?? 1), n = Math.max(2, Math.round(dur * fps) + 1), times = new Float32Array(n), rot = R.b.bones.map(() => new Float32Array(n * 4)), root = new Float32Array(n * 3), pelvis = new Float32Array(n * 3), last = R.b.bones.map(() => new Quaternion());
  for (let i = 0; i < n; i++) { const u = i / (n - 1), t = u * c.dur; times[i] = u * dur; const p = evalClip(c, c.loop && i === n - 1 ? 0 : t, o.layer, t); if ((c.speed || c.rise) && !o.inPlace) travel(p, c, t); const f = solve(R, p, o.inPlace); f.rot.forEach((q, k) => { if (i && q.dot(last[k]) < 0) q.set(-q.x, -q.y, -q.z, -q.w); q.toArray(rot[k], i * 4); last[k].copy(q); }); f.root.toArray(root, i * 3); f.pelvis.toArray(pelvis, i * 3); }
  return { clip: c, fps, count: n, times, rot, root, pelvis };
}
/** leg lengths a walking clip covers between two of its times */
export const covered = (c: Clip, t0: number, t1: number): number => (c.pace ? covered(c.pace.of, c.pace.at(t0), c.pace.at(t1)) : (c.speed ?? 0) * (t1 - t0));
/** add the distance a looping locomotion clip covers */
export function travel(p: Pose, c: Clip, t: number): void { if (c.pace) return travel(p, c.pace.of, c.pace.at(t)); const a = (c.dir ?? 0) * D2R; p.rx = (p.rx ?? 0) + Math.sin(a) * (c.speed ?? 0) * t; p.rz = (p.rz ?? 0) + Math.cos(a) * (c.speed ?? 0) * t; p.ry = (p.ry ?? 0) + (c.rise ?? 0) * t; }

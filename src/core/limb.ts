/** Arms and legs as two bones, and the changes tweak.ts lays over a finished pose. Used by the solver in anim.ts; takes nothing from it but types. */
import { Quaternion, Vector3 } from 'three';
import type { Pose, Rig } from './anim';
import { clamp } from './rng';
import type { Handle } from './tweak';

const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z), D2R = Math.PI / 180;

/** rotation taking the orthonormal frame (a,b) to (c,d) */
export function frame(a: Vector3, b: Vector3, c: Vector3, d: Vector3) {
  const q1 = new Quaternion().setFromUnitVectors(a, c), b1 = b.clone().applyQuaternion(q1), s = b1.clone().cross(d).dot(c); return new Quaternion().setFromAxisAngle(c, Math.atan2(s, b1.dot(d))).multiply(q1);
}

/** two-bone IK. returns joint position. `soft`: share of the length over which the limb eases into being straight, so the joint does not snap open */
export function bend(a: Vector3, t: Vector3, l1: number, l2: number, pole: Vector3, soft = 0) {
  const d = t.clone().sub(a), D = d.length(), ease = soft * (l1 + l2), rim = l1 + l2 - ease, L = clamp(ease && D > rim ? rim + ease * (1 - Math.exp((rim - D) / ease)) : D, Math.abs(l1 - l2) * 1.02 + 1e-4, (l1 + l2) * 0.9995); d.normalize(); const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)), p = pole.clone().addScaledVector(d, -pole.dot(d)); if (p.lengthSq() < 1e-8) p.set(0, 0, 1).addScaledVector(d, -d.z); p.normalize();
  return { mid: a.clone().addScaledVector(d, x).addScaledVector(p, h), end: a.clone().addScaledVector(d, L), pole: p };
}

// ---- changes made by hand
export const shift = (c: Pose, h: Handle, k = 1) => V(c[`+${h}.x`] ?? 0, c[`+${h}.y`] ?? 0, c[`+${h}.z`] ?? 0).multiplyScalar(k);
export function turn(c: Pose, h: Handle, k = 1): Quaternion { const v = V(c[`+${h}.rx`] ?? 0, c[`+${h}.ry`] ?? 0, c[`+${h}.rz`] ?? 0), a = v.length(); return a < 1e-5 ? new Quaternion() : new Quaternion().setFromAxisAngle(v.divideScalar(a), a * D2R * k); }
/** the turn as three channels again */
export function turned(q: Quaternion): [number, number, number] { const p = q.w < 0 ? new Quaternion(-q.x, -q.y, -q.z, -q.w) : q, s = Math.hypot(p.x, p.y, p.z), a = (2 * Math.atan2(s, p.w)) / D2R; return s < 1e-7 ? [0, 0, 0] : [(p.x / s) * a, (p.y / s) * a, (p.z / s) * a]; }
/**
 * Moves the end of an arm or leg and swings its middle joint. `up` and `low` are the turns of the two bones, `along` the way both point at rest,
 * `way` where the joint would point if the limb were straight. The bones keep whatever twist the clip gave them.
 */
export function relimb(root: Vector3, l1: number, l2: number, up: Quaternion, low: Quaternion, along: Vector3, way: Vector3, move: Vector3, swing: number) {
  const a = along.clone().applyQuaternion(up), b = along.clone().applyQuaternion(low), mid = root.clone().addScaledVector(a, l1), end = mid.clone().addScaledVector(b, l2), L = end.clone().sub(root).normalize(), flat = (v: Vector3, n: Vector3) => v.addScaledVector(n, -v.dot(n));
  const pole = flat(mid.clone().sub(root), L).add(flat(way.clone(), L).multiplyScalar(0.02 * l1)).normalize(), to = end.clone().add(move), M = to.clone().sub(root).normalize(), turnL = new Quaternion().setFromUnitVectors(L, M), aim = pole.clone().applyQuaternion(turnL).applyAxisAngle(M, swing * D2R);
  const k = bend(root, to, l1, l2, aim), n0 = L.clone().cross(pole).normalize(), n1 = M.clone().cross(k.pole).normalize(), a1 = k.mid.clone().sub(root).normalize(), b1 = k.end.clone().sub(k.mid).normalize();
  const carry = (q: Quaternion, was: Vector3, now: Vector3) => frame(was, flat(n0.clone(), was).normalize(), now, n1).multiply(q); return { up: carry(up, a, a1), low: carry(low, b, b1) };
}
/** the turn around `base` that brings `now` towards `to`, as far as a joint goes. Bones keep their length: what lies out of reach is only pointed at */
function lead(base: Vector3, now: Vector3, to: Vector3, most: number) { const q = new Quaternion().setFromUnitVectors(now.clone().sub(base).normalize(), to.clone().sub(base).normalize()), a = 2 * Math.acos(Math.min(1, Math.abs(q.w))); return a > most * D2R ? new Quaternion().slerp(q, (most * D2R) / a) : q; }
const FINGER = /^(index|middle|ring|pinky|thumb)_\d+_[lr]$/;
interface Held { /** 1 = the foot belongs to a spot on the ground, 0 = it hangs from its leg */ foot(s: 'l' | 'r'): number; /** aimed: keeps its own direction; rests: on something that does not move with the body; tool: goes with the other hand */ hand(s: 'l' | 'r'): { aimed: number; rests: number; tool: number }; /** how much the head looks ahead by itself */ look: number }
/**
 * Lays the changes over a pose the solver has finished. It works on the result alone and never asks the solver again, so a small change
 * can never make it decide differently. `D` holds how far each bone is turned from the way it is built, `pos` where it is.
 * The torso takes its arms, legs and head along; feet on the ground, hands that rest on something and the gaze stay where they were.
 */
export function amend(R: Rig, c: Pose, D: Quaternion[], pos: Vector3[], held: Held) {
  const { I } = R, B = R.b.bones, ONE = new Quaternion(), Lg = R.leg[0] + R.leg[1], La = R.arm[0] + R.arm[1], n = (k: string) => c[k] ?? 0, by = (now: Quaternion, was: Quaternion) => now.clone().multiply(was.clone().invert()), part = (a: Quaternion, b: Quaternion, k: number) => a.clone().slerp(b, k);
  const was = D.map(q => q?.clone()), old = pos.map(p => p?.clone()), step = (i: number) => { const p = B[i].parent; return (pos[i] = B[i].offset.clone().applyQuaternion(D[p].clone().multiply(B[p].q).multiply(B[p].rNat)).add(pos[p])); };
  // ---- hips, and as low as the legs on the ground need them
  const pe = I.pelvis, P = (D[pe] = was[pe].clone().multiply(turn(c, 'hips'))), Wp = by(P, was[pe]); pos[pe] = old[pe].clone().add(shift(c, 'hips', Lg));
  const legs = (['l', 'r'] as const).map(s => { const j = [I['thigh_' + s], I['calf_' + s], I['foot_' + s], I['ball_' + s]], hold = held.foot(s), hip = old[j[0]].clone().sub(old[pe]).applyQuaternion(Wp), hang = old[j[2]].clone().sub(old[pe]).applyQuaternion(Wp).add(pos[pe]), to = hang.clone().lerp(old[j[2]], hold), d = shift(c, `foot_${s}`, Lg); d.y = Math.max(d.y, Math.min(0, R.ankle - to.y)); /* not into the floor */ return { s, sg: s === 'l' ? 1 : -1, j, hold, hip, to: to.add(d), far: Math.max(Lg * 0.9985, old[j[0]].distanceTo(old[j[2]])) }; });
  for (const l of legs) { const h = pos[pe].clone().add(l.hip), dx = Math.hypot(h.x - l.to.x, h.z - l.to.z), top = l.to.y + Math.sqrt(Math.max(0, l.far ** 2 - dx * dx)); if (h.y > top) pos[pe].y -= (h.y - top) * l.hold; }
  for (const l of legs) {
    const [th, ca, fo, ba] = l.j, root = step(th), up = Wp.clone().multiply(was[th]), low = Wp.clone().multiply(was[ca]), down = V(0, -1, 0), end = root.clone().addScaledVector(down.clone().applyQuaternion(up), R.leg[0]).addScaledVector(down.clone().applyQuaternion(low), R.leg[1]), k = relimb(root, R.leg[0], R.leg[1], up, low, down, V(0, 0, 1).applyQuaternion(up), l.to.clone().sub(end), -l.sg * n(`+knee_${l.s}.a`));
    D[th] = k.up; D[ca] = k.low; D[fo] = part(Wp, ONE, l.hold).multiply(was[fo]).multiply(turn(c, `foot_${l.s}`)); D[ba] = by(D[fo], was[fo]).multiply(was[ba]); step(ca); step(fo); step(ba);
  }
  // ---- torso and head
  const s1 = I.spine_01, s3 = I.spine_03, spine = (lean: Quaternion) => (['spine_01', 'spine_02', 'spine_03'] as const).forEach((b, i) => { D[I[b]] = part(ONE, lean, [0.5, 0.85, 1][i]).multiply(Wp).multiply(was[I[b]]).multiply(turn(c, 'chest', [0.3, 0.66, 1][i])); step(I[b]); }); spine(ONE);
  const pull = shift(c, 'chest', Lg); if (pull.lengthSq()) { // the chest is pulled: the spine leans after it, a little more every round, as its lower joints only take a part of the turn
    const to = pos[s3].clone().add(pull); let lean = new Quaternion(); for (let i = 0; i < 8; i++) { lean = lead(pos[s1], pos[s3], to, 180).multiply(lean); const a = 2 * Math.acos(Math.min(1, Math.abs(lean.w))); if (a > 70 * D2R) lean = part(ONE, lean, (70 * D2R) / a); spine(lean); } }
  const ch = D[I.spine_03], W = by(ch, was[I.spine_03]), head = part(W, ONE, held.look).multiply(was[I.head]).multiply(turn(c, 'head')), Wh = by(head, was[I.head]); D[I.neck_01] = part(W, Wh, 0.45).multiply(was[I.neck_01]); D[I.head] = head; const nk = I.neck_01, out = shift(c, 'head', Lg); if (out.lengthSq()) { step(nk); const p = step(I.head).clone(); D[nk] = lead(pos[nk], p, p.clone().add(out), 60).multiply(D[nk]); } for (const b of ['jaw', 'eye_l', 'eye_r']) D[I[b]] = Wh.clone().multiply(was[I[b]]); for (const b of ['neck_01', 'head', 'jaw', 'eye_l', 'eye_r']) step(I[b]);
  // ---- arms. right first: the left hand may hold the same tool
  const Wa = Wp.clone().multiply(was[s3]).multiply(turn(c, 'chest')).multiply(was[s3].clone().invert()); /* a leaning chest carries the arms at the shoulders, but they go on hanging or working the way they did; a turned one turns them */
  let grip = ONE, from = V(), to0 = V();
  for (const s of ['r', 'l'] as const) {
    const sg = s === 'l' ? 1 : -1, cl = I['clavicle_' + s], ua = I['upperarm_' + s], la = I['lowerarm_' + s], ha = I['hand_' + s], out = V(sg), h = held.hand(s); D[cl] = W.clone().multiply(was[cl]); step(cl); const shrug = shift(c, `shoulder_${s}`, La).applyQuaternion(ch); if (shrug.lengthSq()) { const p = step(ua).clone(); D[cl] = lead(pos[cl], p, p.clone().add(shrug), 45).multiply(D[cl]); }
    const root = step(ua), up = Wa.clone().multiply(was[ua]), low = Wa.clone().multiply(was[la]), end = root.clone().addScaledVector(out.clone().applyQuaternion(up), R.arm[0]).addScaledVector(out.clone().applyQuaternion(low), R.arm[1]);
    const to = end.clone().lerp(old[ha], h.rests), aim = part(Wa, ONE, h.rests); if (h.tool) { to.lerp(old[ha].clone().sub(from).applyQuaternion(grip).add(to0), h.tool); aim.slerp(grip, h.tool); } to.add(shift(c, `hand_${s}`, La).applyQuaternion(ch));
    const k = relimb(root, R.arm[0], R.arm[1], up, low, out, V(0, 1, 0).applyQuaternion(up).cross(out.clone().applyQuaternion(up)).multiplyScalar(sg), to.sub(end), sg * n(`+elbow_${s}.a`)), T = turn(c, `hand_${s}`); // a hand that hangs from its arm goes along with it, one that is aimed stays aimed
    D[ua] = k.up; D[la] = k.low.clone().multiply(new Quaternion().setFromAxisAngle(V(1), clamp(2 * Math.atan2(T.x, T.w), -3, 3) * 0.5)); D[ha] = part(by(k.low, was[la]), aim, h.aimed).multiply(was[ha]).multiply(T); step(la); step(ha); const Wd = by(D[ha], was[ha]);
    const f = `+fingers_${s}.`, curl = n(f + 'c'), index = n(f + 'i'), thumb = n(f + 't'), wide = n(f + 's'); if (!curl && !index && !thumb && !wide) { for (let i = 0; i < R.n; i++) if (was[i] && FINGER.test(B[i].name) && B[i].name.endsWith(s)) { D[i] = Wd.clone().multiply(was[i]); step(i); } }
    else { // every joint keeps its bend from the clip and gets a share of the way to open or closed
      const bent = (q: Quaternion, a: 'x' | 'z') => (2 * Math.atan2(q[a], q.w)) / D2R, run = (name: string, most: number[], axis: Vector3, a: 'x' | 'z', dir: number, by: number, side: number) => { let p = ha; most.forEach((m, j) => { const i = I[`${name}_0${j + 1}_${s}`], rel = was[p].clone().invert().multiply(was[i]), now = bent(rel, a) * dir, to = clamp(now + by * m, Math.min(now, -6), Math.max(now, m * 1.05)); D[i] = D[p].clone().multiply(rel).multiply(new Quaternion().setFromAxisAngle(axis, (to - now) * dir * D2R)); if (!j && side) D[i].multiply(new Quaternion().setFromAxisAngle(V(0, 1), side * D2R)); step(i); p = i; }); };
      ['index', 'middle', 'ring', 'pinky'].forEach((k, i) => run(k, [74, 84, 48], V(0, 0, 1), 'z', -sg, i ? curl : index, sg * (i - 1.4) * 9 * wide)); run('thumb', [34, 22, 10], V(1), 'x', 1, thumb, -sg * 18 * wide);
    }
    if (s === 'r') { grip = Wd; from = old[ha]; to0 = pos[ha].clone(); }
  }
}

/**
 * Bones for things people do not have: tentacles, tails, eye stalks, lures. A creature feature adds a chain of bones to the body while it is being built;
 * every clip then moves it without knowing about it, because the solver (anim.ts) bends all chains by the same few channels:
 *   tc  phase of the slow wave that runs down every chain, in whole turns (evalClip fills it in so that loops close; the playground lets it run on)
 *   ta  size of that wave (1 = at rest)     tk  curl towards the front, degrees per joint      tf  spread outwards, degrees at the root
 *   tr  0..1 all chains reach forwards      tw  extra sideways twist, degrees per joint
 * Everything here is in the reference pose the solver works in (arms straight out, legs straight down), apart from the points handed to `addChain`, which are where the character is modelled.
 */
import { Matrix4, Quaternion, Vector3 } from 'three';
import type { BodyState } from './body';
import { clamp, lerp } from './rng';

export interface ChainOptions {
  /** the direction the chain curls towards, as modelled */ toward: Vector3;
  /** 0..1 how much the tip keeps hanging (or standing) as it is modelled when the body leans; for arms: how much it is pulled down */ hang?: number;
  /** limp like an arm: pulled down instead of held upright */ limp?: boolean;
  /** degrees per joint of the wave: towards `toward`, and sideways */ wave?: [number, number];
  /** follows the finger curl of this hand, degrees per joint */ grip?: ['l' | 'r', number];
  /** reaches forwards with `tr` and spreads with `tf`; tails do not */ free?: boolean;
  /** how it answers `tf`: 1 swings the root away from `toward`, -1 towards it (a beard opens to the front) */ spread?: number;
  /** stands on the ground: spreads when the hips come down */ ground?: boolean;
  phase?: number;
}
export interface Chain extends Required<Omit<ChainOptions, 'toward' | 'grip'>> { id: string; k: number; n: number; /** the ordinary bone it grows from */ base: number; dir: Vector3; toward: Vector3; axis: Vector3; grip?: ['l' | 'r', number] }

const D2R = Math.PI / 180, TURN = Math.PI * 2;
/** bones from pts[0] to the last point, one per piece. Building the same feature twice on one body finds the bones of the first time. Returns their indices */
export function addChain(b: BodyState, id: string, parent: string, pts: Vector3[], o: ChainOptions): number[] {
  const base = b.boneIndex[parent], n = pts.length - 1, B = b.bones, out: number[] = []; let pi = base;
  // what turns a direction as modelled into the reference pose of the solver
  const back = B[base].q.clone().multiply(B[base].bindE.clone().invert()), mean = pts[n].clone().sub(pts[0]).normalize(), dir = mean.clone().applyQuaternion(back), to = o.toward.clone().addScaledVector(mean, -o.toward.dot(mean)).normalize(), toward = to.clone().applyQuaternion(back), axis = dir.clone().cross(toward).normalize();
  for (let k = 0; k < n; k++) {
    const name = `${id}_${String(k + 1).padStart(2, '0')}`, had = b.boneIndex[name]; if (had !== undefined) { out.push((pi = had)); continue; }
    const P = B[pi], y = pts[k + 1].clone().sub(pts[k]).normalize(), z = to.clone().addScaledVector(y, -to.dot(y)).normalize(), bindRot = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(y.clone().cross(z), y, z)), offset = pts[k].clone().sub(P.bindPos).applyQuaternion(P.bindRot.clone().invert());
    b.boneIndex[name] = B.length; out.push(B.length);
    B.push({ name, parent: pi, socket: false, native: P.native.clone().add(offset.clone().applyQuaternion(P.rNat)), rNat: P.bindE.clone().invert().multiply(bindRot), q: P.q.clone(), offset, bindPos: pts[k].clone(), bindRot, bindE: P.bindE.clone(),
      chain: { id, k, n, base, dir, toward, axis, hang: o.hang ?? 0.6, limp: o.limp ?? false, wave: o.wave ?? [8, 8], grip: o.grip, free: o.free ?? false, spread: o.spread ?? 1, ground: o.ground ?? false, phase: o.phase ?? 0 } });
    pi = B.length - 1;
  }
  return out;
}
/** weights for a point `t` (0..1) along such a chain: whole bones in the middle of a piece, shared at the joints, and the root of it goes with the body */
export function chainWeights(b: BodyState, ids: number[], t: number): [number, number][] {
  const n = ids.length, s = clamp(t, 0, 1) * n, k = Math.min(n - 1, Math.floor(s)), x = s - k, prev = k ? ids[k - 1] : b.bones[ids[0]].parent, next = k < n - 1 ? ids[k + 1] : ids[k];
  if (x < 0.5) { const w = k ? 0.5 + x : x * 2; return [[ids[k], w], [prev, 1 - w]]; } const w = k < n - 1 ? 1.5 - x : 1; return next === ids[k] ? [[ids[k], 1]] : [[ids[k], w], [next, 1 - w]];
}
/** only the part of a rotation that turns about the vertical */
const heading = (q: Quaternion) => { const l = Math.hypot(q.y, q.w); return l < 1e-5 ? new Quaternion() : new Quaternion(0, q.y / l, 0, q.w / l); };

/** where one chain bone points, given how far the bones of the body have turned from the reference pose (`D`). `low`: share of their height the hips have come down */
export function flex(c: Chain, D: Quaternion[], p: Record<string, number>, lying: number, low: number): Quaternion {
  const base = D[c.base], share = (c.k + 1) / c.n, hang = c.hang * share * (1 - lying), g = (k: string, d = 0) => p[k] ?? d, amp = g('ta', 1);
  let A = base.clone();
  if (c.limp) { const d = c.dir.clone().applyQuaternion(A), to = d.clone().lerp(new Vector3(0, -1, 0), hang * 0.8 * (1 - clamp(d.y, 0, 1))) /* straight up there is no side to fall to, so it stands */; if (to.lengthSq() > 1e-4) A = new Quaternion().setFromUnitVectors(d, to.normalize()).multiply(A); } else A.slerp(heading(base), hang);
  if (c.free && p.tr) { const h = heading(base), d = c.dir.clone().applyQuaternion(A), to = new Vector3(c.dir.x * 0.45, c.dir.y * 0.25, 1).normalize().applyQuaternion(h); A = new Quaternion().slerp(new Quaternion().setFromUnitVectors(d, to), clamp(g('tr'), 0, 1) * lerp(0.6, 1, share)).multiply(A); }
  const open = (c.free ? g('tf') * c.spread : 0) + (c.ground ? low * 62 : 0), hold = c.grip ? c.grip[1] * g(c.grip[0] + '.c', 0.2) : 0;
  for (let j = 0; j <= c.k; j++) { const s = TURN * (g('tc') - j * 0.14) + c.phase, soft = j ? 1 : 0.5;
    A.multiply(new Quaternion().setFromAxisAngle(c.axis, D2R * (g('tk') * soft + hold + amp * c.wave[0] * soft * Math.sin(s) - (c.ground ? (j === 0 ? -open : j === 1 ? open * 0.55 : 0) : j === 0 ? open : 0))));
    A.multiply(new Quaternion().setFromAxisAngle(c.toward, D2R * (g('tw') * soft + amp * c.wave[1] * soft * Math.sin(s + 1.3 + c.phase * 0.7)))); }
  return A;
}

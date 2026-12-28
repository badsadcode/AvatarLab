/**
 * Bones for things people do not have: tentacles, tails, eye stalks, lures. A creature feature adds a chain of bones to the body while it is being built;
 * every clip then moves it without knowing about it, because the solver (anim.ts) bends all chains by the same few channels:
 *   tc  phase of the slow wave that runs down every chain, in whole turns (evalClip fills it in so that loops close; the playground lets it run on)
 *   ta  size of that wave (1 = at rest)     tk  curl towards the front, degrees per joint      tf  spread outwards, degrees at the root
 *   tr  0..1 all chains reach forwards      tw  extra sideways twist, degrees per joint
 *   xw  0..1 how far wings are open; what holds a wing up lies folded along the arm at 0
 * Legs of their own (`leg`: a spider) stand on the ground by themselves. Every other one steps when the left foot of the clip does, the rest with the right foot,
 * so every walk ever written for two feet works. What two feet cannot say has channels:
 *   xf  0..1 the front pair is raised       xg  0..1 all feet pulled in under the body
 *   xa  0..1 off the ground, legs trailing  xc  0..1 curled up, as spiders do when it is over
 *   l.xt r.xt  degrees the feet of that half are turned about the middle, left is positive: stepping round on the spot
 * Everything here is in the reference pose the solver works in (arms straight out, legs straight down), apart from the points handed to `addChain`, which are where the character is modelled.
 */
import { Matrix4, Quaternion, Vector3 } from 'three';
import type { BodyState } from './body';
import { bend, frame } from './limb';
import { clamp, lerp } from './rng';

export interface ChainOptions {
  /** the direction the chain curls towards, as modelled */ toward: Vector3;
  /** 0..1 how much the tip keeps hanging (or standing) as it is modelled when the body leans; for arms: how much it is pulled down */ hang?: number;
  /** limp like an arm: pulled down instead of held upright */ limp?: boolean;
  /** degrees per joint of the wave: towards `toward`, and sideways */ wave?: [number, number];
  /** follows the finger curl of this hand, degrees per joint */ grip?: ['l' | 'r', number];
  /** reaches forwards with `tr` and spreads with `tf`; tails do not */ free?: boolean;
  /** how it answers `tf`: 1 swings the root away from `toward`, -1 towards it (a beard opens to the front) */ spread?: number;
  /** how much of the curl `tk` it takes: legs should stay under the body while arms curl */ curl?: number;
  /** stands on the ground: spreads when the hips come down */ ground?: boolean;
  phase?: number;
  /** lies on the floor and never in it (for chains that grow from the pelvis): how thick it is at the end of each bone, in metres */ floor?: number[];
  /** wing finger: degrees it turns towards `toward` when the wing folds. Modelled open */ fold?: number;
  /** opens with the mouth: degrees towards `toward` per degree of jaw */ jaw?: number;
  /** stands and steps, see `stepLeg`. `half`: which foot of the clip it goes with; `front`: one of the pair that `xf` raises */ leg?: { half: 'l' | 'r'; front: boolean };
}
export interface Chain extends Required<Omit<ChainOptions, 'toward' | 'grip' | 'leg' | 'floor'>> { leg?: ChainOptions['leg']; floor?: number[]; /** this bone at rest: its direction in the reference pose and its length */ rest: Vector3; len: number; /** where the tip stands, as modelled */ tip: Vector3; id: string; k: number; n: number; /** the ordinary bone it grows from */ base: number; dir: Vector3; toward: Vector3; axis: Vector3; grip?: ['l' | 'r', number] }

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
      chain: { id, k, n, base, dir, toward, axis, hang: o.hang ?? 0.6, limp: o.limp ?? false, wave: o.wave ?? [8, 8], grip: o.grip, rest: y.clone().applyQuaternion(back), len: pts[k + 1].distanceTo(pts[k]), tip: pts[n].clone(), fold: o.fold ?? 0, jaw: o.jaw ?? 0, leg: o.leg, floor: o.floor, free: o.free ?? false, spread: o.spread ?? 1, curl: o.curl ?? 1, ground: o.ground ?? false, phase: o.phase ?? 0 } });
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
  const base = D[c.base], share = (c.k + 1) / c.n, shut = c.fold ? c.fold * (1 - clamp(p.xw ?? 0, 0, 1)) : 0, gape = c.jaw ? c.jaw * (p.jaw ?? 0) : 0, hang = c.hang * share * (1 - lying), g = (k: string, d = 0) => p[k] ?? d, amp = g('ta', 1);
  let A = base.clone();
  if (c.limp) { const d = c.dir.clone().applyQuaternion(A), to = d.clone().lerp(new Vector3(0, -1, 0), hang * 0.8 * (1 - clamp(d.y, 0, 1))) /* straight up there is no side to fall to, so it stands */; if (to.lengthSq() > 1e-4) A = new Quaternion().setFromUnitVectors(d, to.normalize()).multiply(A); } else A.slerp(heading(base), hang);
  if (c.free && p.tr) { const h = heading(base), d = c.dir.clone().applyQuaternion(A), to = new Vector3(c.dir.x * 0.45, c.dir.y * 0.25, 1).normalize().applyQuaternion(h); A = new Quaternion().slerp(new Quaternion().setFromUnitVectors(d, to), clamp(g('tr'), 0, 1) * lerp(0.6, 1, share)).multiply(A); }
  const open = (c.free ? g('tf') * c.spread : 0) + (c.ground ? low * 62 : 0), hold = c.grip ? c.grip[1] * g(c.grip[0] + '.c', 0.2) : 0;
  for (let j = 0; j <= c.k; j++) { const s = TURN * (g('tc') - j * 0.14) + c.phase, soft = j ? 1 : 0.5;
    A.multiply(new Quaternion().setFromAxisAngle(c.axis, D2R * ((c.fold ? 0 : g('tk') * soft * c.curl) + (j ? 0 : shut + gape) + hold + amp * c.wave[0] * soft * Math.sin(s) - (c.ground ? (j === 0 ? -open : j === 1 ? open * 0.55 : 0) : j === 0 ? open : 0))));
    A.multiply(new Quaternion().setFromAxisAngle(c.toward, D2R * (g('tw') * soft + amp * c.wave[1] * soft * Math.sin(s + 1.3 + c.phase * 0.7)))); }
  return A;
}

const UP = new Vector3(0, 1, 0);
/** a bone of a chain that would dip into the floor lies down on it instead. `from`: where it starts; returns where it ends */
export function settle(c: Chain, q: Quaternion, from: Vector3, base: Quaternion): { q: Quaternion; end: Vector3 } {
  const d = c.rest.clone().applyQuaternion(q), end = from.clone().addScaledVector(d, c.len), min = c.floor![c.k]; if (end.y >= min) return { q, end };
  // somebody rolling on the ground has no outside: there it fades away instead of picking a side at random
  const up = clamp((UP.clone().applyQuaternion(base).y - 0.6) / 0.35, 0, 1); if (!up) return { q, end };
  const y = clamp((min - from.y) / c.len, -1, 1), side = c.dir.clone().setY(0).multiplyScalar(0.35).add(d.clone().setY(0)) /* straight down there is no side to fall to, so it goes outwards */, wide = side.length(), sure = up * clamp(wide / 0.3, 0, 1) /* turning from one side to the other it passes through the middle, not over it */, k = Math.sqrt(1 - y * y) / (wide || 1), to = new Vector3(side.x * k, y, side.z * k).normalize(); to.lerp(d, 1 - sure).normalize(); return { q: new Quaternion().setFromUnitVectors(d, to).multiply(q), end: from.clone().addScaledVector(to, c.len) };
}
/** what a leg needs to know about the moment. `foot`: how far the foot it goes with is from its place under the hip; `at`: where the hips are, `home`: where they are at rest */
export interface Step { foot: Vector3; hip: Vector3; turn: Quaternion; at: Vector3; home: Vector3; p: Record<string, number> }
/**
 * One whole leg of three bones: the last one stands on its tip, the other two bend upwards between the body and it.
 * Returns how far each bone has turned from the reference pose. On a body that lies on its side or back the legs go with the body instead of the ground.
 */
export function stepLeg(c: Chain[], s: Step): Quaternion[] {
  const { p } = s, g = (k: string) => clamp(p[k] ?? 0, 0, 1), [a, b, e] = c, L = a.len + b.len + e.len, out = a.tip.clone().setY(0).sub(s.home.clone().setY(0)), far = out.length(), dir = out.clone().normalize();
  const own = UP.clone().applyQuaternion(s.turn), loose = Math.max(g('xa'), g('xc'), 1 - clamp((own.y - 0.25) / 0.4, 0, 1)), up = UP.clone().lerp(own, loose).normalize();
  // standing: a place on the ground that does not care what the body above it does
  const spot = dir.clone().multiplyScalar(far * (1 - 0.3 * g('xg'))).applyAxisAngle(UP, ((p[a.leg!.half + '.xt'] ?? 0) * Math.PI) / 180).add(s.foot).setY(a.tip.y + Math.max(0, s.foot.y));
  // with the body: spread, trailing or curled
  const curl = g('xc'), rest = a.tip.clone().sub(s.home), held = rest.clone().lerp(dir.clone().multiplyScalar(far * 0.55).setY(rest.y * 0.75), g('xa') * 0.7).lerp(dir.clone().multiplyScalar(far * 0.2).setY(rest.y * 1.15), curl).applyQuaternion(s.turn).add(s.at), to = spot.lerp(held, loose);
  const flat = dir.clone().applyQuaternion(new Quaternion().slerp(s.turn, loose)), high = a.leg!.front ? g('xf') : 0; if (high) to.lerp(s.at.clone().add(new Vector3(dir.x * 1.5, 0, 1).normalize().multiplyScalar(far * 0.85).setY(L * 0.3).applyQuaternion(s.turn)), high);
  const lean = up.clone().addScaledVector(flat, lerp(lerp(-0.3, 0.55, curl), -0.55, high)).normalize(), ankle = to.clone().addScaledVector(lean, e.len), k = bend(s.hip, ankle, a.len, b.len, up.clone().addScaledVector(flat, 0.25)), way = [k.mid.clone().sub(s.hip), k.end.clone().sub(k.mid), to.clone().sub(k.end)].map(v => v.normalize());
  const n0 = a.rest.clone().cross(b.rest).normalize(), n1 = way[0].clone().cross(way[1]).normalize(), square = (n: Vector3, d: Vector3) => n.clone().addScaledVector(d, -n.dot(d)).normalize();
  return c.map((x, i) => frame(x.rest, square(n0, x.rest), way[i], square(n1, way[i])));
}

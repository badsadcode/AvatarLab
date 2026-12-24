/**
 * Animations for two people. Neither can be posed alone: a hand reaches for a hand, a back or an armpit that belongs to somebody else, who may be
 * a dwarf or an ogre. So both are posed together, moment by moment: first what each body does by itself (ordinary clips, see clips-pair.ts), then the
 * places where they touch (`touch` below), worked out on the two real bodies. The result is an ordinary clip for each of the two.
 *
 * SPACE: person A stands on the origin and faces +Z. `Spot` says where the root of B is and which way B faces. A game puts both there, starts both clips
 * at the same moment, and that is all it has to do.
 */
import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { evalClip, solve, type Clip, type Frame, type Pose, type Rig } from './anim';
import { CLIP } from './clips';
import { PAIRS, type PairDef, type Role } from './clips-pair';
import { sunk } from './girth';
import { clamp, lerp, smooth } from './rng';

export { PAIRS, type PairDef, type Role } from './clips-pair';
const D = Math.PI / 180, ONE = new Vector3(1, 1, 1);
export type Side = 'l' | 'r';
const sign = (s: Side) => (s === 'l' ? 1 : -1);
/** B's root as seen from A's: metres, degrees to the left */
export interface Spot { x: number; z: number; yaw: number }
/** what the two bodies settle on, once per pair of bodies */
export interface Deal { /** distance between the roots, metres */ gap: number; /** distance at the closest moment, for those who step up to each other */ near: number; /** how far each bends down to the other, 0..1 */ bow: Record<Role, number> }

/** one of the two at one moment. Everything given and returned is in the shared space */
export class Actor {
  readonly L: number; readonly A: number; private world: Matrix4[] | null = null; /** how stretched the arms are that touch something: 1 = straight */ strain = 0; /** the same for a touch that is left out if it is too far away: worth coming closer for, but no failure */ wish = 0;
  constructor(readonly R: Rig, public p: Pose, readonly at: Matrix4) { this.L = R.leg[0] + R.leg[1]; this.A = R.arm[0] + R.arm[1]; }
  /** change channels; what was measured before no longer counts */
  add(q: Pose) { for (const k in q) this.p[k] = (this.p[k] ?? 0) + q[k]; this.world = null; }
  bones(): Matrix4[] {
    if (this.world) return this.world; const f: Frame = solve(this.R, this.p, true), B = this.R.b.bones, m: Matrix4[] = [];
    for (let i = 0; i < this.R.n; i++) { const p = B[i].parent, l = new Matrix4().compose(p < 0 ? new Vector3() : i === this.R.I.pelvis ? f.pelvis : B[i].offset, f.rot[i], ONE); m[i] = (p < 0 ? this.at : m[p]).clone().multiply(l); }
    return (this.world = m);
  }
  bone(n: string) { return this.bones()[this.R.I[n]]; }
  pos(n: string) { return new Vector3().setFromMatrixPosition(this.bone(n)); }
  /** a direction of this person's own: x left, y up, z ahead */
  dir(x: number, y: number, z: number) { return new Vector3(x, y, z).transformDirection(this.at); }
  /** a point given in the bind pose, carried along by a bone; and a direction likewise */
  on(bone: string, v: Vector3) { const b = this.R.b.bones[this.R.I[bone]]; return v.clone().sub(b.bindPos).applyQuaternion(b.bindRot.clone().invert()).applyMatrix4(this.bone(bone)); }
  along(bone: string, v: Vector3) { const b = this.R.b.bones[this.R.I[bone]]; return v.clone().applyQuaternion(b.bindRot.clone().invert()).transformDirection(this.bone(bone)); }
  /** the dressed torso: `up` 0 = below the hips .. 1 = shoulders, `az` degrees from the front to the left. Point and outward direction */
  skin(up: number, az: number): { p: Vector3; n: Vector3 } {
    const g = this.R.girth, y = lerp(g.y0, g.y1, up), cols = 32, rows = g.r.length / cols, r = g.r[Math.round(clamp(up, 0, 1) * (rows - 1)) * cols + (((Math.round((az / 360) * cols) % cols) + cols) % cols)], n = new Vector3(Math.sin(az * D), 0, Math.cos(az * D)), B = this.R.b.bones, bone = ['spine_03', 'spine_02', 'spine_01', 'pelvis'].find(k => B[this.R.I[k]].bindPos.y <= y) ?? 'pelvis';
    return { p: this.on(bone, n.clone().multiplyScalar(r).add(new Vector3(0, y, g.z))), n: this.along(bone, n) };
  }
  /** middle of the head, and about how thick it is from there */
  head() { return this.pos('head').addScaledVector(this.along('head', new Vector3(0, 1, 0)), 0.055 * this.R.b.height); }
  get skull() { return 0.068 * this.R.b.height; }
  /** says how deep a point is inside this torso */
  inside() { const { b, girth } = this.R, W = this.bones(), Q: Quaternion[] = [], P: Vector3[] = []; for (const i of girth.bones) { Q[i] = new Quaternion().setFromRotationMatrix(W[i]).multiply(b.bones[i].q.clone().multiply(b.bones[i].rNat).invert()); P[i] = new Vector3().setFromMatrixPosition(W[i]); } return sunk(girth, b, Q, P); }
  /** from the middle of a closed hand to the skin of the palm */
  palm(s: Side) { const n = new Vector3(-sign(s), 0, 0).applyQuaternion(this.R.refSock[s]); return clamp(-Math.max(...this.R.girth.arm[s].palm.map(v => v.clone().sub(this.R.sockOff[s]).dot(n))), 0, 0.04); }
  /** how far that hand would have to reach, 1 = a straight arm */
  reach(s: Side, p: Vector3, fingers: Vector3, palm: Vector3) { return this.wrist(s, p, fingers, palm).distanceTo(this.pos('upperarm_' + s)) / this.A; }
  private wrist(s: Side, p: Vector3, z: Vector3, palm: Vector3) { const x = palm.clone().multiplyScalar(-sign(s)); x.addScaledVector(z, -x.dot(z)).normalize(); const q = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, z.clone().cross(x), z)).multiply(this.R.refSock[s].clone().invert()); return p.clone().sub(this.R.sockOff[s].clone().applyQuaternion(q)); }
  /**
   * Bring a hand somewhere: `p` is where the middle of its grip goes, `fingers` the way they point, `palm` the way it faces.
   * `w` 0..1 swings it there from wherever the clip has it, which has to be given by joint angles. `eh` = elbow out, `c` = curl.
   */
  put(s: Side, w: number, p: Vector3, fingers: Vector3, palm: Vector3, o: { eh?: number; c?: number } = {}) {
    if (w <= 0) return; const inv = this.at.clone().invert(), g = sign(s), q = p.clone().applyMatrix4(inv), z = fingers.clone().transformDirection(inv), x = palm.clone().transformDirection(inv).multiplyScalar(-g); x.addScaledVector(z, -x.dot(z)).normalize();
    const e = new Euler().setFromRotationMatrix(new Matrix4().makeBasis(x, z.clone().cross(x), z), 'YXZ'), P = this.p, C = (k: string, v: number) => (P[`${s}.${k}`] = v);
    this.strain = Math.max(this.strain, w * this.reach(s, p, fingers, palm));
    C('x', (g * (q.x - (P.hx ?? 0) * this.L)) / this.A); C('y', q.y / this.A); C('z', (q.z - (P.hz ?? 0) * this.L) / this.A); C('rs', 1); C('ik', w); /* the arm goes first and the hand turns on the way in: by then the forearm lies nearly right, so there is no half turn left that could go either way */ C('ho', smooth(0.35, 1, w)); C('cl', 0); C('hs', 0); C('os', 0); C('wf', 0); C('wd', 0);
    C('by', (g * e.y) / D); C('bp', e.x / D); C('br', (g * e.z) / D); C('eh', o.eh ?? 15); if (o.c !== undefined) C('c', lerp(P[s + '.c'] ?? 0.2, o.c, w)); this.world = null;
  }
}
export interface Scene { a: Actor; b: Actor; u: number; deal: Deal; /** size of the smaller one against a 1.75 m person */ s: number; /** a choice made at the first moment that matters and kept for the whole clip, so nothing jumps */ keep(key: string, choose: () => number): number }

const spotOf = (d: PairDef, k: Deal): Spot => ({ x: 0, z: k.gap, yaw: d.yaw });
const matrix = (s: Spot) => new Matrix4().makeTranslation(s.x, 0, s.z).multiply(new Matrix4().makeRotationY(s.yaw * D));

/** two particular bodies doing one particular thing */
export class Duo {
  readonly deal: Deal; readonly spot: Spot; private last: { u: number; s: Scene } | null = null; private kept = new WeakMap<Deal, Map<string, number>>();
  constructor(readonly def: PairDef, readonly A: Rig, readonly B: Rig) { this.deal = this.settle(); this.spot = spotOf(def, this.deal); }
  get dur() { return CLIP[this.def.id + '_a'].dur; }
  scene(u: number, deal = this.deal): Scene {
    if (deal === this.deal && this.last?.u === u) return this.last.s; const pose = (r: Role) => { const c = CLIP[`${this.def.id}_${r}`]; return evalClip(c, u * c.dur); };
    const s: Scene = { a: new Actor(this.A, pose('a'), new Matrix4()), b: new Actor(this.B, pose('b'), matrix(spotOf(this.def, deal))), u, deal, s: Math.min(this.A.b.height, this.B.b.height) / 1.75, keep: (key, choose) => { const first = this.def.moments[0]; let m = this.kept.get(deal); if (!m) this.kept.set(deal, (m = new Map())); if (!m.has(key) && u !== first) this.scene(first, deal); if (!m.has(key)) m.set(key, choose()); return m.get(key)!; } };
    this.def.touch(s); if (deal === this.deal) this.last = { u, s }; return s;
  }
  /** try distances and ways to bend until the hands get there, the bodies do not overlap, and both stand as naturally as that allows */
  private settle(): Deal {
    const d = this.def, h = (this.A.b.height + this.B.b.height) / 3.5, diff = this.A.b.height - this.B.b.height, few = Math.abs(diff) < 0.06, tall: Role = diff > 0 ? 'a' : 'b'; let best: Deal = { gap: d.gap[1] * h, near: 0, bow: { a: 0, b: 0 } }, low = Infinity;
    const gaps = d.near ? [d.gap[1]] : span(d.gap[0], d.gap[2], 7), nears = d.near ? span(d.near[0], d.near[2], 9) : [0], bows = few && !d.bends ? [0, 0.2] : [0, 0.2, 0.4, 0.6, 0.8, 1, 1.2];
    for (const g of gaps) for (const n of nears) for (const b of bows) { const who = d.bends ?? tall, deal: Deal = { gap: g * h, near: n * h, bow: { a: who === 'a' ? b : 0, b: who === 'b' ? b : 0 } }; let cost = 0.25 * b + (d.near ? 0 : 0.6 * Math.abs(g - d.gap[1]));
      for (const u of d.moments) { const s = this.scene(u, deal), f = Math.max(s.a.strain, s.b.strain, s.a.wish, s.b.wish); cost += 14 * Math.max(0, f - 0.96) + 2 * Math.max(0, f - 0.88) + (12 * Math.max(0, s.a.skull + s.b.skull - s.a.head().distanceTo(s.b.head()))) / h; if (d.solid) cost += (30 * overlap(s.a, s.b)) / h + (d.near ? 0.5 * n : 0); }
      if (cost < low) { low = cost; best = deal; } }
    return best;
  }
  /** how far the hands are from where they should be at the worst of the moments that matter, in metres */
  miss() { return Math.max(0, ...this.def.moments.map(u => { const s = this.scene(u); return Math.max((s.a.strain - 1) * s.a.A, (s.b.strain - 1) * s.b.A); })); }
  /** the clip of one of the two, under a name of its own if it needs one. Metres are the same for both, so a walk takes the pace of whoever sets it */
  clip(r: Role, id = `${this.def.id}_${r}`, label?: string): Clip {
    const c = CLIP[`${this.def.id}_${r}`], lead = this.def.lead ?? 'a', pace = c.speed ? (c.speed * (lead === 'a' ? this.A : this.B).b.legLen) / (r === 'a' ? this.A : this.B).b.legLen : undefined;
    return { ...c, id, label: label ?? c.label, speed: pace, forBody: undefined, mate: { duo: this, role: r }, fn: (p, _t, u) => { const q = this.scene(u)[r].p; for (const k in p) if (!(k in q)) delete p[k]; Object.assign(p, q); } };
  }
}
const span = (a: number, b: number, n: number) => Array.from({ length: n }, (_, i) => lerp(a, b, i / (n - 1)));
/** how deep the two torsos are in each other */
function overlap(a: Actor, b: Actor) { const depth = a.inside(), air = 0.03 * a.R.b.height; let m = 0; for (const up of [0.1, 0.3, 0.5, 0.7, 0.9]) for (const az of [-60, -30, 0, 30, 60]) { const q = b.skin(up, az + (Math.abs(depthYaw(a, b)) > 90 ? 0 : 180)); m = Math.max(m, depth(q.p) - air); } return m; }
const depthYaw = (a: Actor, b: Actor) => Math.acos(clamp(a.dir(0, 0, 1).dot(b.dir(0, 0, 1)), -1, 1)) / D;

const duos = new WeakMap<Rig, WeakMap<Rig, Map<string, Duo>>>();
/** remembered, because the preview asks for it sixty times a second */
export function duoOf(def: PairDef, A: Rig, B: Rig): Duo { let m = duos.get(A); if (!m) duos.set(A, (m = new WeakMap())); let n = m.get(B); if (!n) m.set(B, (n = new Map())); let d = n.get(def.id); if (!d) n.set(def.id, (d = new Duo(def, A, B))); return d; }

/** which pair a clip belongs to, and which of the two it is */
export function pairOf(id: string): { def: PairDef; role: Role } | null { const m = /^(pair_\w+)_([ab])$/.exec(id), def = m && PAIRS.find(p => p.id === m[1]); return def ? { def, role: m![2] as Role } : null; }
export const otherRole = (r: Role): Role => (r === 'a' ? 'b' : 'a');
export const otherId = (id: string) => id.slice(0, -1) + otherRole(id.slice(-1) as Role);
/** the pair with `me` playing `id` and `mate` the other part */
export function duoFor(id: string, me: Rig, mate: Rig): Duo | null { const q = pairOf(id); return q && (q.role === 'a' ? duoOf(q.def, me, mate) : duoOf(q.def, mate, me)); }
/** where the other one stands, seen from the one who plays `r` */
export function mateSpot(d: Duo, r: Role): Spot { if (r === 'a') return d.spot; const m = matrix(d.spot).invert(), p = new Vector3().setFromMatrixPosition(m); return { x: p.x, z: p.z, yaw: -d.spot.yaw }; }

// a clip from the library that nobody has fitted to a partner is meant for somebody of the same build
for (const d of PAIRS) for (const r of ['a', 'b'] as const) CLIP[`${d.id}_${r}`].forBody = R => duoOf(d, R, R).clip(r);

/** place of a handed-over thing seen from the right hand socket of whoever takes it, at the moment it changes hands: until then it sat in the giver's socket */
export function handover(d: Duo): Matrix4 { const q = d.scene(d.def.event!.at); return q.b.bone('hand_r_socket').clone().invert().multiply(q.a.bone('hand_r_socket')); }
const cut = (x: number) => +x.toFixed(4) + 0;
/** what a game has to know to play a pair, besides the two clips */
export function pairFacts(d: Duo, a: { who: string; clip: string }, b: { who: string; clip: string }, rate = 1): object {
  const c = d.clip('a'), v = (c.speed ?? 0) * d.A.b.legLen * rate, e = d.def.event, item = d.def.id === 'pair_give' ? handover(d) : null, q = new Quaternion(), p = new Vector3(); item?.decompose(p, q, new Vector3());
  return { id: d.def.id, label: d.def.label, seconds: cut(d.dur / rate), loops: c.loop, a: { does: d.def.roles.a, ...a }, b: { does: d.def.roles.b, ...b }, b_stands: { ahead: cut(d.spot.z), left: cut(d.spot.x), turned: d.spot.yaw }, ...(v ? { both_move: { metres_per_second: cut(v), direction: c.dir } } : {}), ...(e ? { moment: { second: cut((e.at * d.dur) / rate), what: e.what } } : {}), ...(item ? { item_in_right_hand_of_b: { position: p.toArray().map(cut), rotation_xyzw: q.toArray().map(cut) } } : {}) };
}
export const PAIRS_ABOUT = 'Animations for two people, made to measure for these two. Put A anywhere and B where `b_stands` says, seen from A: metres ahead and to the left, degrees turned to the left (180 = facing A). Start both clips in the same frame. Metres; +Z ahead, +X left, +Y up.';

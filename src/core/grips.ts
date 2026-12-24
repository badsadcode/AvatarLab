/**
 * Hand poses for things a game puts into the hand itself. The library's own clips close every fist by the same amount;
 * these are worked out per character: each finger curls joint by joint until its skin touches the shape it holds.
 *
 * Shapes are given in the frame a held thing uses: origin in the middle of the grip, +Y up, +Z towards the target, metres.
 * That is also the frame of `hand_r_socket` and `hand_l_socket`, so a weapon parented to the right socket needs no offset.
 */
import { Matrix4, Quaternion, Vector3 } from 'three';
import type { Baked, Clip } from './anim';
import type { BodyState } from './body';

type Side = 'l' | 'r';
const FINGERS = ['index', 'middle', 'ring', 'pinky'] as const, D2R = Math.PI / 180, X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
const turn = (a: Vector3, d: number) => new Quaternion().setFromAxisAngle(a, d * D2R);

/** a rounded bar: half width, half length along its own Y, half depth and corner radius; `rake` leans its lower end backwards */
interface Bar { hw: number; hl: number; hd: number; r: number; rake?: number }
const PISTOL: Bar = { hw: 0.015, hl: 0.055, hd: 0.0225, r: 0.01, rake: 20 };
const HANDLE: Bar = { hw: 0.0165, hl: 0.2, hd: 0.0165, r: 0.0165 };
const FOREGRIP: Bar = { hw: 0.016, hl: 0.05, hd: 0.016, r: 0.015 };
const HANDGUARD: Bar = { hw: 0.023, hl: 0.14, hd: 0.023, r: 0.012 };
/** where triggers sit, seen from the middle of the grip */
const TRIGGER = new Vector3(0, 0.022, 0.047);

export interface Grip {
  id: string; label: string; hand: Side; hint: string;
  /** the point of the weapon the pose belongs to: the grip itself or the marker for the second hand */ point: 'grip' | 'hand_l_grip';
  /** where the hand socket goes, seen from that point in the weapon's axes */ position: Vector3; rotation: Quaternion;
  /** local rotation of each finger bone, by bone index */ fingers: Map<number, Quaternion>;
}

/** distance from a point to a bar standing at the origin; negative inside */
function outside(p: Vector3, b: Bar) { const q = b.rake ? p.clone().applyAxisAngle(X, b.rake * -D2R) : p, x = Math.abs(q.x) - b.hw + b.r, y = Math.max(0, Math.abs(q.y) - b.hl), z = Math.abs(q.z) - b.hd + b.r; return Math.hypot(Math.max(0, x), y, Math.max(0, z)) + Math.min(0, Math.max(x, z)) - b.r; }

/** one hand taken out of the body: skin points sorted by bone, in the frame the hand has with the arms stretched out sideways */
class Hand {
  readonly sg: number; readonly palm: Vector3[] = [];
  private bone = new Map<string, { i: number; off: Vector3; rest: Quaternion }>();
  /** skin of each finger: which segment a point lies on, and its place seen from every bone that moves it (0 = hand, 1..3 = segments) */
  private flesh = new Map<string, { seg: number; by: [number, number, Vector3][] }[]>();
  private at: Vector3; private inv: Quaternion;
  constructor(readonly b: BodyState, readonly side: Side) {
    this.sg = side === 'l' ? 1 : -1; const { bones: B, boneIndex: I, human: h } = b, hand = I['hand_' + side], names = [...FINGERS, 'thumb'].flatMap(f => [1, 2, 3].map(k => `${f}_0${k}_${side}`)), of = new Map([[hand, 'hand'], ...names.map(n => [I[n], n] as [number, string])]);
    const flat = (i: number) => B[i].q.clone().multiply(B[i].bindE.clone().invert()), frame = (i: number) => B[i].q.clone().multiply(B[i].rNat);
    for (const n of names) { const i = I[n]; this.bone.set(n, { i, off: B[i].offset.clone().applyQuaternion(frame(B[i].parent)), rest: frame(i) }); }
    this.bone.set('hand', { i: hand, off: new Vector3(), rest: frame(hand) });
    for (let v = 0; v < h.bodyVerts; v++) { let f = '', own = 0, far = 0; const by: [number, number, Vector3][] = [];
      for (let k = 0; k < 4; k++) { const i = h.skinIndex[v * 4 + k], w = h.skinWeight[v * 4 + k], n = of.get(i); if (!n || !w) continue; const at = new Vector3(b.pos[v * 3], b.pos[v * 3 + 1], b.pos[v * 3 + 2]).sub(B[i].bindPos).applyQuaternion(flat(i)); if (n === 'hand') { by.push([0, w, at]); if (w > 0.55) this.palm.push(at); continue; } const j = +n.split('_0')[1][0]; by.push([j, w, at]); f = n.split('_')[0]; own += w; far += w * j; }
      if (own > 0.55) { const l = this.flesh.get(f), x = { seg: Math.min(2, Math.max(0, Math.round(far / own - 0.01) - 1)), by }; if (l) l.push(x); else this.flesh.set(f, [x]); } }
    const s = I[`hand_${side}_socket`]; this.at = B[s].offset.clone().applyQuaternion(frame(hand)); this.inv = frame(s).invert();
  }
  /** into the frame of the socket, which is the frame of whatever is held */
  held(p: Vector3) { return p.clone().sub(this.at).applyQuaternion(this.inv); }
  /** joint angles -> turn of every joint, seen from the hand */
  finger(f: string, a: number[]) { const i = FINGERS.indexOf(f as 'index'), q = new Quaternion(); return a.map((d, j) => { q.multiply(turn(Z, -this.sg * d)); if (!j) q.multiply(turn(Y, this.sg * (i - 1.4) * 3 * (Math.min(1, d / 74) - 0.35))); return q.clone(); }); }
  /** `fold` brings the thumb down in front of the palm, `over` swings it towards the fingertips, `curl` bends its two outer joints */
  thumb(fold: number, over: number, curl: number) { const q = new Quaternion(); return [[fold, over], [34 * curl, 22 * curl], [26 * curl, 26 * curl]].map(([p, y]) => { q.multiply(turn(X, p)).multiply(turn(Y, this.sg * y)); return q.clone(); }); }
  /** skin of the three segments of a finger, in the held frame */
  skin(f: string, turns: Quaternion[]) { const at = [new Vector3()], q = [new Quaternion(), ...turns], out: Vector3[][] = [[], [], []]; for (let j = 1; j <= 3; j++) at.push(this.bone.get(`${f}_0${j}_${this.side}`)!.off.clone().applyQuaternion(q[j - 1]).add(at[j - 1])); const v = new Vector3();
    for (const x of this.flesh.get(f) ?? []) { const p = new Vector3(); let sum = 0; for (const [j, w, o] of x.by) { p.addScaledVector(v.copy(o).applyQuaternion(q[j]).add(at[j]), w); sum += w; } out[x.seg].push(this.held(p.multiplyScalar(1 / sum))); } return out; }
  /** the turns as local bone rotations */
  local(f: string, turns: Quaternion[], out: Map<number, Quaternion>) { let up = this.bone.get('hand')!.rest.clone(); turns.forEach((q, j) => { const x = this.bone.get(`${f}_0${j + 1}_${this.side}`)!, w = q.clone().multiply(x.rest); out.set(x.i, up.clone().invert().multiply(w).normalize()); up = w; }); }
}
const LIMIT = [88, 104, 72], PACE = [1, 1.15, 0.7], SINK = -0.0015;
/** close one finger: a segment that touches stops its own joint and those before it, the rest keeps curling */
function wrap(h: Hand, f: string, gap: (p: Vector3) => number): number[] {
  const a = [0, 0, 0], free = [true, true, true];
  for (let n = 0; n < 60 && free.some(Boolean); n++) { const next = a.map((x, j) => (free[j] ? Math.min(LIMIT[j], x + 2 * PACE[j]) : x)), hit = h.skin(f, h.finger(f, next)).map(s => s.some(p => gap(p) < SINK)); let k = 2; while (k >= 0 && !hit[k]) k--; if (k >= 0) { let stopped = false; for (let j = 0; j <= k; j++) if (free[j]) { free[j] = false; stopped = true; } if (stopped) continue; } next.forEach((x, j) => { if (free[j]) { a[j] = x; if (x >= LIMIT[j]) free[j] = false; } }); }
  return a;
}
/**
 * The thumb goes round the other side and comes to rest on the bar or across the outside of the fingers, as low as it gets.
 * It may enter neither of them nor the palm, and it stays under `top`, where a crossguard or a receiver begins.
 */
function wrapThumb(h: Hand, gap: (p: Vector3) => number, fingers: Vector3[], top: number): Quaternion[] {
  const thin = <T,>(l: T[], n: number) => l.filter((_, i) => i % Math.max(1, Math.ceil(l.length / n)) === 0), block = thin(fingers, 150), inner = Math.max(...h.palm.map(p => -h.sg * h.held(p).x)); let best = h.thumb(0, 0, 0), cost = Infinity;
  for (let fold = -10; fold <= 100; fold += 10) for (let over = -10; over <= 80; over += 10) for (let curl = 0; curl <= 1.5; curl += 0.3) {
    const q = h.thumb(fold, over, curl), s = h.skin('thumb', q), outer = [...thin(s[1], 16), ...thin(s[2], 26)], tip = thin(s[2], 26), mean = (f: (p: Vector3) => number) => tip.reduce((a, p) => a + f(p), 0) / tip.length;
    const sink = Math.max(0, ...outer.map(p => SINK - gap(p))), through = Math.max(0, inner + 0.003 - Math.min(...tip.map(p => -h.sg * p.x))), above = Math.max(0, ...outer.map(p => p.y - top)); let k = (sink + through) * 14 + above * 5 + mean(p => p.y) * 0.6 + (Math.abs(fold - 30) + Math.abs(over - 20) + curl * 20) * 3e-5; if (k >= cost) continue;
    const room = Math.sqrt(Math.min(...outer.map(p => Math.min(...block.map(f => f.distanceToSquared(p)))))), rests = Math.min(room - 0.006, ...tip.map(gap)); k += Math.max(0, 0.006 - room) * 14 + Math.max(0, rests) * 1.5; if (k < cost) { cost = k; best = q; } }
  return best;
}
/** put the fingertip pad on the trigger without going through the grip */
function onTrigger(h: Hand, gap: (p: Vector3) => number, at: Vector3): number[] {
  let best = [20, 45, 25], cost = Infinity;
  for (let a = 0; a <= 64; a += 4) for (let b = 0; b <= 88; b += 4) { const c = b * 0.55, s = h.skin('index', h.finger('index', [a, b, c])), near = Math.min(...s[2].map(p => p.distanceTo(at))), sink = Math.max(0, ...s.flat().map(p => -gap(p))), k = near + sink * 3 + (a + b) * 1e-6; if (k < cost) { cost = k; best = [a, b, c]; } }
  return best;
}
/** slide a bar towards the palm along the palm's own axis until they touch */
function rest(h: Hand, gap: (p: Vector3) => number): Vector3 { const palm = h.palm.map(p => h.held(p)), at = (d: number) => new Vector3(h.sg * -d, 0, 0), touch = (d: number) => palm.some(p => gap(p.clone().sub(at(d))) < SINK); let d = -0.08; if (touch(0.12)) return at(0); d = 0.12; while (d > -0.08 && !touch(d - 0.001)) d -= 0.001; return at(d); }

/** how much larger than life weapons are for this body: the same factor AvatarLab uses for what its characters carry */
export const weaponScale = (b: BodyState) => (b.human.kind === 'block' ? 1.12 : 1) * Math.min(1.15, Math.max(0.72, b.recipe.macro.height / 175));

/** every grip for this body, for weapons at `weaponScale`. Positions are in metres after scaling */
export function grips(b: BodyState): Grip[] {
  const K = weaponScale(b), sized = (x: Bar): Bar => ({ hw: x.hw * K, hl: x.hl * K, hd: x.hd * K, r: x.r * K, rake: x.rake }), PG = sized(PISTOL), HG = sized(HANDGUARD), VG = sized(FOREGRIP), HD = sized(HANDLE);
  const out: Grip[] = [], hand = { l: new Hand(b, 'l'), r: new Hand(b, 'r') }, none = () => new Vector3(), same = () => new Quaternion();
  const pose = (h: Hand, gap: (p: Vector3) => number, index?: number[], thumbGap = gap, top = 0.07 * K) => { const m = new Map<number, Quaternion>(), a: number[][] = [], skin: Vector3[] = []; for (const f of FINGERS) { const x = f === 'index' && index ? index : wrap(h, f, gap); a.push(x); h.local(f, h.finger(f, x), m); skin.push(...h.skin(f, h.finger(f, x)).flat()); } const t = wrapThumb(h, thumbGap, skin, top); h.local('thumb', t, m); const high = Math.max(...skin.map(p => p.y), ...h.skin('thumb', t).flat().map(p => p.y)); return { m, a, high }; };
  const push = (id: string, label: string, side: Side, hint: string, fingers: Map<number, Quaternion>, point: Grip['point'] = 'grip', position = none(), rotation = same()) => out.push({ id, label, hand: side, hint, point, position, rotation, fingers });

  // ---- right hand on a pistol grip, for handguns and long guns alike
  const R = hand.r, grip = (p: Vector3) => outside(p, PG), /* the receiver above the grip is in the thumb's way too */ gun = (p: Vector3) => Math.min(grip(p), Math.max(Math.abs(p.x) - 0.018 * K, 0.04 * K - p.y)), pull = onTrigger(R, grip, TRIGGER.clone().multiplyScalar(K)), fired = pose(R, grip, [pull[0] + 3, pull[1] + 12, pull[2] + 8], gun);
  push('grip_gun', 'Gun grip, finger on the trigger', 'r', 'Pistols and rifles', pose(R, grip, pull, gun).m);
  push('grip_gun_fire', 'Gun grip, trigger pulled', 'r', 'Blend in from grip_gun for each shot', fired.m);
  push('grip_gun_safe', 'Gun grip, finger off the trigger', 'r', 'Carrying and sprinting', pose(R, grip, [4, 6, 4], gun).m);

  // ---- left hand on the gun
  const L = hand.l, second = (id: string, label: string, hint: string, bar: Bar, rotation: Quaternion, /** from the marker to the middle of the bar, in weapon axes */ centre: Vector3) => {
    const gap = (p: Vector3) => outside(p.clone().applyQuaternion(rotation), bar), off = rest(L, gap), at = (p: Vector3) => gap(p.clone().sub(off));
    push(id, label, 'l', hint, pose(L, at).m, 'hand_l_grip', centre.clone().sub(off.clone().applyQuaternion(rotation)), rotation); };
  // under the handguard: palm up and a little to the left, thumb forward, fingers across to the right
  const across = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3(0, -1, 0), new Vector3(0, 0, 1), new Vector3(-1, 0, 0))), under = turn(Z, 22).multiply(turn(Y, 32)).multiply(across), lying = HG;
  { const tip = turn(X, 90), gapBar = (p: Vector3) => outside(p.clone().applyQuaternion(under).applyQuaternion(tip.clone().invert()), lying), off = rest(L, gapBar); push('grip_handguard', 'Left hand under the handguard', 'l', 'Long guns without a foregrip', pose(L, p => gapBar(p.clone().sub(off))).m, 'hand_l_grip', new Vector3(0, lying.hd, 0).sub(off.clone().applyQuaternion(under)), under); }
  second('grip_foregrip', 'Left hand on a vertical foregrip', 'Long guns with a foregrip', VG, turn(Y, -12), none());
  { // around the fingers of the right hand, which are in the way of the grip itself
    const lo = new Vector3(1, 1, 1), hi = new Vector3(-1, -1, -1); for (const [i, f] of FINGERS.entries()) if (i) R.skin(f, R.finger(f, fired.a[i])).forEach(s => s.forEach(p => { lo.min(p); hi.max(p); })); const mid = lo.clone().add(hi).multiplyScalar(0.5), half = hi.clone().sub(lo).multiplyScalar(0.5);
    second('grip_support', 'Left hand around the right hand', 'Handguns held with both hands', { hw: half.x, hl: half.y, hd: half.z, r: Math.min(half.x, half.z) * 0.6 }, turn(Y, -20), mid.sub(new Vector3(0.02, 0, 0.012).multiplyScalar(K))); }

  // ---- handles, for either hand
  // big hands sit lower on it, so that nothing reaches through the crossguard
  for (const h of [hand.r, hand.l]) { const x = pose(h, p => outside(p, HD)), low = Math.min(0.05, Math.max(0, x.high - 0.066 * K)); push('grip_handle_' + h.side, h.side === 'r' ? 'Right hand on a handle' : 'Left hand on a handle', h.side, 'Swords, axes, bats, tools, poles, bows', x.m, h.side === 'r' ? 'grip' : 'hand_l_grip', new Vector3(0, -low, 0)); }
  return out;
}

/** a hair's breadth. Godot drops tracks that equal the rest pose, and a thumb that belongs there would keep the bend of the animation below */
const NUDGE = turn(X, 0.05);
/** a grip as a clip that holds nothing but the fingers of one hand, so a game can lay it over any other animation */
export function gripClip(b: BodyState, g: Grip): Baked {
  const n = 2, clip: Clip = { id: g.id, label: g.label, cat: 'Grips', tags: '', dur: 0.2, loop: true, base: {}, tracks: {} }, root = b.bones[0].bindPos, hip = b.bones[1].offset, twice = (v: Vector3) => new Float32Array([v.x, v.y, v.z, v.x, v.y, v.z]);
  const rot = b.bones.map((x, i) => { const rest = x.parent < 0 ? x.bindRot : b.bones[x.parent].bindRot.clone().invert().multiply(x.bindRot), own = g.fingers.get(i), q = !own ? rest : own.angleTo(rest) < 1e-3 ? own.clone().multiply(NUDGE) : own; return new Float32Array([q.x, q.y, q.z, q.w, q.x, q.y, q.z, q.w]); });
  return { clip, fps: 30, count: n, times: new Float32Array([0, clip.dur]), rot, root: twice(root), pelvis: twice(hip), only: new Set(g.fingers.keys()) };
}

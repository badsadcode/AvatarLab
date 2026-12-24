/**
 * Puts the riding and driving clips onto a vehicle from outside, for one particular body: hips on its seat, hands on its wheel or bars, feet on its pedals.
 * vehicle.ts says where those are. The result is an ordinary clip, so the preview, the exports and the crowds need to know nothing about it.
 *
 * SPACE: the character's root is the origin of the vehicle. A game puts both on the same spot, facing the same way, and that is all it has to do.
 * Every clip keeps what makes it that clip: a pose is the seated pose of this body plus what the clip does on top of its own resting pose.
 */
import { Vector3 } from 'three';
import { joints, solve, type Clip, type Pose, type Rig } from './anim';
import { CLIP, CLIPS } from './clips';
import { CRANK, RESTS } from './clips-wheels';
import { Stage } from './props-kit';
import { clamp, lerp, smooth } from './rng';
import type { Fit, Place } from './vehicle';

const D = Math.PI / 180, LR = [['l', 1], ['r', -1]] as const;
export type Want = 'seat' | 'hands' | 'feet' | 'head';
/** the figure at rest on the vehicle, and what does not work out for this body */
export interface Seat { pose: Pose; /** channels that hold for the vehicle as a whole */ base: Vector3; misses: Partial<Record<Want, number>> }

const clipsOf = (re: RegExp) => CLIPS.filter(c => re.test(c.id)).map(c => c.id);
/** the clips that make sense in this place */
export function ridesFor(p: Place): string[] {
  const f = p.fit; if (f.kind === 'car') return [...(f.wheel ? clipsOf(/^drive_(?!cart)/) : ['car_passenger']), ...clipsOf(f.side >= 0 ? /^car_(enter|exit)_l$/ : /^car_(enter|exit)_r$/)];
  return clipsOf({ bicycle: /^bike_/, motorbike: /^moto_/, moped: /^moped_/ }[f.kind]);
}

/** channels <-> metres, for one body */
class Body {
  readonly L: number; readonly A: number; /** middle of the shoulders the `vs` targets are counted from when mh mz ml are 0 */ readonly sh: Vector3;
  constructor(readonly R: Rig) { this.L = R.leg[0] + R.leg[1]; this.A = R.arm[0] + R.arm[1]; const [a, b] = joints(R, solve(R, { hy: 0, hz: 0, hp: 0, sp: 0, 'l.fk': 1, 'r.fk': 1, 'l.lf': 70, 'r.lf': 70 }, true), ['upperarm_l', 'upperarm_r']); this.sh = a.add(b).multiplyScalar(0.5); }
  hy = (y: number) => (y - this.R.ankle) / (this.L * 0.994) - 1;
  hipY = (hy: number, hc = 0) => lerp(this.R.ankle + this.L * 0.994 * (1 + hy), this.R.leg[1] + this.R.ankle + this.R.seat * 0.75, hc);
  /** x of a foot to its channel, counted outwards from under the hip */
  fx = (x: number, g: number) => (g * x - this.R.b.hipHalf) / this.L - 0.1 * this.R.posture.stance;
  hand = (t: Vector3, g: number) => ({ x: (g * (t.x - this.sh.x)) / this.A, y: (t.y - this.sh.y) / this.A, z: (t.z - this.sh.z) / this.A });
}
/** a point on the rim, `a` degrees from the top outwards on the side `g` */
export const onRim = (w: NonNullable<Fit['wheel']>, a: number, g: number) => { const s = Math.sin(a * D), c = Math.cos(a * D), t = w.tilt * D; return new Vector3(w.at[0] + g * w.r * s, w.at[1] + w.r * c * Math.cos(t), w.at[2] + w.r * c * Math.sin(t)); };
const still = (pose: Pose): Clip => ({ id: 'seat', label: '', cat: '', tags: '', dur: 1, loop: true, base: pose, tracks: {} });

const seats = new WeakMap<Rig, WeakMap<Fit, Seat>>();
/** find the seated pose. Remembered, because every clip of a vehicle starts from the same one */
export function seatOf(R: Rig, f: Fit): Seat { let m = seats.get(R); if (!m) seats.set(R, (m = new WeakMap())); let s = m.get(f); if (!s) m.set(f, (s = f.kind === 'car' ? inCar(R, f) : astride(R, f))); return s; }

/** height of the hips above, and their distance in front of, what the skin of the seat touches */
function rests(R: Rig, p: Pose) { const S = new Stage(R, still(p), true), h = S.p('pelvis', 0), s = S.s, x = h.x, low = S.reach('y', -1, [0], q => Math.abs(q.z - h.z) < 0.1 * s && Math.abs(q.x - x) < 0.2 * s && q.y > h.y - 0.3 * s), back = S.reach('z', -1, [0], q => q.y > low + 0.04 * s && q.y < h.y + 0.1 * s && Math.abs(q.x - x) < 0.14 * s); return { low, back, S }; }

/** ways to fit in, from what costs nothing to what looks bad: `lean` of the torso, how far the cushion gives (0..1), curling up (0..1), and sliding ahead on the seat in metres */
interface Try { lean: number; sink: number; curl: number; ahead: number }
/** the lowest the roof gets within `r` of z */
const ceiling = (roof: [number, number][], z: number, r: number) => { const y = (q: number) => { if (q <= roof[0][0]) return roof[0][1]; for (let i = 1; i < roof.length; i++) if (q <= roof[i][0]) return lerp(roof[i - 1][1], roof[i][1], (q - roof[i - 1][0]) / (roof[i][0] - roof[i - 1][0])); return roof[roof.length - 1][1]; }; return Math.min(y(z - r), y(z), y(z + r)); };
/** as high as a head counts: nobody folds up for a wizard's hat, but hair and caps do count */
const crownIn = (R: Rig) => Math.min(R.crown, R.b.height - R.b.bones[R.I.head].bindPos.y + 0.1);
/** how far a head joint at `h` puts what is above it through the roof */
const over = (R: Rig, h: Vector3, roof?: Fit['roof']) => (roof === undefined ? 0 : Math.max(0, h.y + crownIn(R) + 0.01 - ceiling(roof, h.z + 0.02, 0.09)));
const loose = (p: Pose): Pose => ({ ...p, 'l.ik': 0, 'r.ik': 0, 'l.cl': 0, 'r.cl': 0 });
/** try them until the hands reach without stretching and the head stays under the roof, as close to `calm` as that allows */
function settle(R: Rig, pose: (t: Try) => Pose, calm: number, span: [number, number], /** left and right: where they rest, then where they only have to get to, with a stretched arm if need be */ grips: [Vector3, Vector3][], roof?: Fit['roof'], slide = false): { pose: Pose; hands: number; head: number } {
  const La = R.arm[0] + R.arm[1], crown = crownIn(R), low: [number, number][] = roof === undefined ? [[0, 0]] : [[0, 0], [0.5, 0], [1, 0], [1, 0.33], [1, 0.67], [1, 1]]; let best = { cost: Infinity, pose: {} as Pose, hands: 0, head: 0 };
  for (const [sink, curl] of low) for (const ahead of slide ? [0, 0.07, 0.14, 0.21] : [0]) for (let lean = span[0]; lean <= span[1]; lean += 4) {
    const p = pose({ lean, sink, curl, ahead }), [a, b, h] = joints(R, solve(R, loose(p), true), ['upperarm_l', 'upperarm_r', 'head']), far = Math.max(0, ...grips.map((g, i) => Math.max(a.distanceTo(g[0]), b.distanceTo(g[1])) / La - (i ? 0.07 : 0))), head = over(R, h, roof);
    const cost = 60 * Math.max(0, far - 1) + 4 * Math.max(0, far - 0.9) + 3 * Math.max(0, 0.5 - far) * +!!grips.length + 40 * head + 0.012 * Math.abs(lean - calm) + (slide ? 0.05 * Math.max(0, lean) : 0) + 0.1 * sink + 0.5 * curl + 2 * ahead; if (cost < best.cost) best = { cost, pose: p, hands: Math.max(0, far - 1.06) * La, head: head && head + R.crown - crown }; }
  return best;
}

function inCar(R: Rig, f: Fit): Seat {
  const B = new Body(R), { L } = B, k = L / 0.87, rest = f.wheel ? CLIP.drive_car.base : CLIP.car_passenger.base, hands = f.wheel ? [90, 20, 160].map((a): [Vector3, Vector3] => [onRim(f.wheel!, a, 1), onRim(f.wheel!, a, -1)]) : [];
  let y = f.seat[1] + R.seat, z = f.seat[2] + R.seat + 0.02 * k; const misses: Seat['misses'] = {};
  const make = ({ lean, sink, curl, ahead }: Try): Pose => {
    const hy = y - 0.075 * sink, hz = z + ahead , drop = hy - f.foot[1] - R.ankle, reach = (0.93 * L) ** 2 - drop * drop, free = hz + Math.sqrt(Math.max(0.01, reach)), p: Pose = { ...rest, hc: 0, hg: 0, hx: f.seat[0] / L, hy: B.hy(hy), hz: hz / L, hp: lean - 14 * curl, sp: 5 + 34 * curl, np: 0, mh: 0, mz: 0, ml: 0, 'l.gd': 0, 'r.gd': 0 };
    for (const [s, g] of LR) { const x = f.wheel ? f.seat[0] + (s === 'l' ? 0.13 : -0.09) * k : f.seat[0] + g * 0.12 * k; p[s + '.fx'] = B.fx(x, g); p[s + '.fy'] = f.foot[1] / L; p[s + '.fz'] = Math.min(f.foot[2] - R.ball.z, free, f.wheel ? Infinity : hz + 0.66 * L) / L; p[s + '.fp'] = f.wheel ? -22 : -4; p[s + '.fyaw'] = 6; p[s + '.kn'] = 7; }
    return p; };
  // the body is soft and every one is different: measure what it really rests on in a plain pose, then look for the one that fits
  for (let n = 0; n < 2; n++) { const m = rests(R, make({ lean: -14, sink: 0, curl: 0, ahead: 0 })); y += f.seat[1] - 0.012 * k - m.low; z += f.seat[2] - 0.005 - m.back; }
  const got = settle(R, make, -14, [-30, 26], hands, f.roof, true); if (f.wheel) { got.pose['l.vs'] = got.pose['r.vs'] = 1; if (got.hands > 0.01) misses.hands = got.hands; } if (got.head > 0.01) misses.head = got.head;
  const drop = y - f.foot[1] - R.ankle; if (drop > 0.93 * L) misses.feet = drop - 0.93 * L; return { pose: got.pose, base: B.sh, misses };
}

function astride(R: Rig, f: Fit): Seat {
  const B = new Body(R), { L } = B, rest = RESTS[f.kind as keyof typeof RESTS], G = f.ground, grip = LR.map(([, g]) => new Vector3(g * f.grip![0], f.grip![1] - G, f.grip![2])), misses: Seat['misses'] = {}; let y = f.seat[1] - G + R.seat;
  const make = ({ lean }: Pick<Try, 'lean'>): Pose => { const p: Pose = { ...rest, hx: 0, hy: B.hy(y), hz: f.seat[2] / L, hp: rest.hp + lean * 0.45, sp: rest.sp + lean * 0.55, np: (rest.np ?? 0) - lean * 0.25, mh: 0, mz: 0, ml: 0 };
    for (const [n, [s, g]] of LR.entries()) { p[s + '.fx'] = B.fx(g * f.foot[0], g); p[s + '.fy'] = (f.foot[1] - G) / L; p[s + '.fz'] = (f.foot[2] - R.ball.z) / L; const h = B.hand(grip[n], g); p[s + '.x'] = h.x; p[s + '.y'] = h.y; p[s + '.z'] = h.z; } return p; };
  const go = () => settle(R, make, 0, [-28, 56], [[grip[0], grip[1]]]); let got = go(); for (let n = 0; n < 2; n++) { y += f.seat[1] - G - 0.01 - rests(R, got.pose).low; got = go(); }
  if (got.hands > 0.01) misses.hands = got.hands; const leg = Math.hypot(y - (f.foot[1] - G) + (f.crank ?? 0) - R.ankle, f.foot[2] - R.ball.z - f.seat[2]) - 1.01 * L; if (leg > 0.01) misses.feet = leg; return { pose: got.pose, base: B.sh, misses };
}

/** the clip `c` as this body plays it in that place */
export function ride(R: Rig, c: Clip, f: Fit): Clip {
  const seat = seatOf(R, f), B = new Body(R), { L } = B, S = seat.pose, walk = /^(car_(enter|exit)|\w+_(mount|dismount)$)/.test(c.id), out: Clip = { ...c, rooted: walk || undefined, forBody: undefined };
  const inner = c.fn, before = (p: Pose, t: number, u: number) => inner?.(p, t, u);
  if (f.kind === 'car') {
    const rest = walk ? CLIP.drive_car.base : c.base, end = 0.8, x0 = f.side + Math.sign(f.side || 1) * 0.4 * L, z0 = f.seat[2] + 0.12 * L, KEEP = ['hp', 'sp', 'np', 'hx', 'hz'], room = (seat.misses.head ?? 0) + 0.012, FOOT = ['fx', 'fy', 'fz', 'fp', 'fyaw', 'kn'];
    out.fn = (p, t, u) => { before(p, t, u); const k = walk ? clamp(Math.abs(p.rx ?? 0) / end, 0, 1) : 1, on = (key: string) => (p[key] = lerp(p[key] ?? 0, (S[key] ?? 0) + (p[key] ?? 0) - (rest[key] ?? 0), k));
      p.hy = lerp(B.hy(B.hipY(p.hy ?? 0, p.hc ?? 0)), S.hy, k); p.hc = 0; for (const q of KEEP) on(q); for (const [s] of LR) for (const q of FOOT) on(`${s}.${q}`);
      // being thrown about ends at the roof: where the clip would lift the head through it, do only as much of it as there is room for
      if (!walk && f.roof) { const was = Object.fromEntries(['hy', 'hp', 'sp', 'np'].map(q => [q, p[q]])), part = (n: number) => { for (const q in was) p[q] = lerp(S[q] ?? 0, was[q], n); return over(R, joints(R, solve(R, loose(p), true), ['head'])[0], f.roof) <= room; }; if (!part(1)) { let a = 0, b = 1; for (let i = 0; i < 6; i++) { const m = (a + b) / 2; if (part(m)) a = m; else b = m; } part(a); } }
      if (walk) { p.rx = (x0 * (1 - k)) / L; p.rz = (z0 * (1 - k)) / L; p.ry = (f.ground * (1 - k)) / L; }
      p.mh = p.mz = p.ml = 0; for (const [s, g] of LR) { const w = p[s + '.rim'] ?? 0; if (!w) continue;
        if (!f.wheel) { p[s + '.on'] = w; p[s + '.y'] = lerp(p[s + '.y'] ?? 0, 0.72, w); p[s + '.c'] = lerp(p[s + '.c'] ?? 0.2, 0.25, w); continue; }
        const a = p[s + '.ra'] ?? 90, h = B.hand(onRim(f.wheel, a, g), g); p[s + '.x'] = lerp(p[s + '.x'] ?? 0, h.x, w); p[s + '.y'] = lerp(p[s + '.y'] ?? 0, h.y, w); p[s + '.z'] = lerp(p[s + '.z'] ?? 0, h.z, w); p[s + '.vs'] = w; p[s + '.eh'] = lerp(p[s + '.eh'] ?? 0, 14, w); p[s + '.by'] = lerp(p[s + '.by'] ?? 0, 0, w); p[s + '.bp'] = lerp(p[s + '.bp'] ?? 0, f.wheel.tilt, w); p[s + '.br'] = lerp(p[s + '.br'] ?? 0, 90 - a, w); } };
    return out;
  }
  // astride: everything moves along with the saddle, feet on the ground stay on it, and turning cranks turn as wide as the real ones
  const kind = f.kind as keyof typeof RESTS, rest = RESTS[kind], /* pedals are counted from the middle of the crank: at rest one foot is already ahead of it */ hub: Record<string, number | undefined> = kind === 'bicycle' ? { fy: CRANK.y, fz: CRANK.z } : {}, crank = kind === 'bicycle' && f.crank ? f.crank / L / CRANK.r : 1, dz = S.hz - rest.hz, dy = S.hy - rest.hy, [back, ahead] = f.tyres ?? [f.seat[2] - 0.5, f.seat[2] + 0.8], REACH = { bicycle: [0.44, 0.75], motorbike: [0.89, 0.8], moped: [0.6, 0.7] }[kind], cross = /_mount$/.test(c.id) ? 0.62 : 0;
  out.fn = (p, t, u) => { before(p, t, u); const planted = (s: string) => 1 - smooth(0.03, 0.13, p[s + '.fy'] ?? 0), down = Math.max(planted('l') * (1 - (p['l.fk'] ?? 0)), planted('r') * (1 - (p['r.fk'] ?? 0))), off = smooth(0.05, 0.18, Math.abs((p.hz ?? 0) - rest.hz)) * down, lying = Math.max(p.gnd ?? 0, p.hg ?? 0);
    p.hy = (p.hy ?? 0) + dy * (1 - off) * (1 - lying); p.hz = (p.hz ?? 0) + dz; for (const q of ['hp', 'sp', 'np']) p[q] = (p[q] ?? 0) + (S[q] - (rest[q] ?? 0)) * (1 - off) * (1 - lying);
    for (const [s] of LR) { const w = (1 - planted(s)) * (1 - lying), v = p[s + '.vs'] ?? 0; for (const q of ['fy', 'fz']) { const key = `${s}.${q}`, was = p[key] ?? 0; p[key] = lerp(was + (q === 'fz' ? dz : 0), S[key] + (was - (hub[q] ?? rest[key])) * crank, w); } p[s + '.fx'] = lerp(p[s + '.fx'] ?? 0, S[s + '.fx'] + (p[s + '.fx'] ?? 0) - rest[s + '.fx'], w);
      for (const q of ['x', 'y', 'z']) { const key = `${s}.${q}`; p[key] = lerp(p[key] ?? 0, S[key] + (p[key] ?? 0) - rest[key], v); } }
    p.mh = p.mz = p.ml = 0; if (p.wp) p.wp = (Math.min(1, Math.abs(p.wp) / REACH[+(p.wp > 0)]) * (p.wp < 0 ? back : ahead)) / L; p.rx = (p.rx ?? 0) + cross; p.ry = (p.ry ?? 0) + f.ground / L; };
  return out;
}
/** made to measure by whoever plays it, under its own name: for exports, where several vehicles share a file */
export const rideClip = (c: Clip, f: Fit, id: string, label: string): Clip => { const x: Clip = { ...c, id, label }; x.forBody = R => ({ ...ride(R, c, f), id, label }); return x; };

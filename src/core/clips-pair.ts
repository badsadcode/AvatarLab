/**
 * What two people do together. Each half is a clip of its own that knows nothing about the other: it steps, bends and nods. `touch` then brings the hands
 * to where they belong on the two real bodies (see pair.ts). Arms that touch something are given by joint angles here, never by `ik`: `touch` swings them from there.
 * To add one: two clips called <id>_a and <id>_b of the same length, and an entry in PAIRS.
 */
import { Vector3 } from 'three';
import type { Pose } from './anim';
import { add, both, breathe, FLOOR, gait, inc, K, sin, STAND } from './clipkit';
import { P } from './anim';
import type { Actor, Scene } from './pair';
import { lerp, smooth } from './rng';

export type Role = 'a' | 'b';
export interface PairDef {
  id: string; label: string; /** what each of the two does */ roles: Record<Role, string>; /** which way B faces: 180 = towards A */ yaw: number;
  /** distance between the two in metres for people of 1.75 m: least, liked best, most */ gap: [number, number, number]; /** the same for the closest moment, if they step up to each other */ near?: [number, number, number];
  /** who bends when the arms are too short; the taller one if not given */ bends?: Role; /** the torsos may not overlap */ solid?: boolean; /** when the hands have to be where they should, 0..1 */ moments: number[];
  /** whose legs set the pace when both travel */ lead?: Role; /** something that changes hands or is put on, and when, 0..1 */ event?: { at: number; what: string };
  touch: (s: Scene) => void;
}
export const PAIRS: PairDef[] = [];
const C = 'Two people', AB = ['a', 'b'] as const, OPEN = { hg: 0, hy: 0 };
type Half = [Pose, K, ((p: Pose, t: number, u: number) => void)?];
function pair(d: PairDef, tags: string, dur: number, loop: boolean, a: Half, b: Half, x: { speed?: number; dir?: number } = {}) { PAIRS.push(d); for (const [r, [base, ks, fn]] of [['a', a], ['b', b]] as [Role, Half][]) add(`${d.id}_${r}`, `${d.label}, ${d.roles[r]}`, C, 'pair couple together ' + tags, dur, loop, base, ks, fn, x); }

// ---- tools
/** 0..1..0: there between b and c */
const hold = (u: number, a: number, b: number, c: number, d: number) => smooth(a, b, u) * (1 - smooth(c, d, u));
/** look the other one in the face and bend down as far as was agreed */
function meet(s: Scene, bend: number, gaze = 1) {
  for (const r of AB) { const me = s[r], k = s.deal.bow[r] * bend; if (k) me.add({ hp: 24 * k, sp: 30 * k, hy: -0.13 * k, hz: -0.1 * k, np: -10 * k, 'l.fz': 0.07 * k, 'r.fz': -0.07 * k }); }
  if (!gaze) return; const ha = s.a.pos('head'), hb = s.b.pos('head'), pitch = Math.atan2(ha.y - hb.y, Math.max(0.3, Math.hypot(ha.x - hb.x, ha.z - hb.z))) / (Math.PI / 180); const c = (x: number) => Math.max(-32, Math.min(38, x)) * 0.75 * gaze; s.a.add({ np: c(pitch) }); s.b.add({ np: c(-pitch) });
}
/** a point between two shoulders that asks the same of both arms */
const between = (a: Actor, b: Actor, s: 'l' | 'r' = 'r') => { const p = a.pos('upperarm_' + s), q = b.pos('upperarm_' + s); return p.lerp(q, a.A / (a.A + b.A)); };
/** walk up to somebody and back to where the root stayed: `d` metres, feet one after the other */
function stepUp(me: Actor, d: number, u: number, go: number, there: number, leave: number, home: number) {
  const k = d / me.L, f = (from: number, to: number) => { const a = lerp(go, there, from), b = lerp(go, there, to), c = lerp(leave, home, from), e = lerp(leave, home, to), x = (u - a) / (b - a), y = (u - c) / (e - c); return { z: smooth(a, b, u) - smooth(c, e, u), y: (x > 0 && x < 1 ? Math.sin(Math.PI * x) : 0) + (y > 0 && y < 1 ? Math.sin(Math.PI * y) : 0) }; };
  const l = f(0, 0.62), r = f(0.4, 1), h = f(0.1, 0.92); me.add({ hz: k * h.z, 'l.fz': k * l.z, 'r.fz': k * r.z, 'l.fy': 0.07 * l.y, 'r.fy': 0.07 * r.y, 'l.fp': 12 * l.y, 'r.fp': 12 * r.y });
}
const V = (x: number, y: number, z: number) => new Vector3(x, y, z);
const flat = (v: Vector3) => v.setY(0).normalize();

// ---- handshake
const SHAKE: Pose = P(STAND, { 'r.fz': 0.09, 'l.fz': -0.07, 'r.af': 6, 'r.el': 20 });
const shake = (nod: number): Half => [SHAKE, [[0, { sp: 0, nr: 0, hyaw: 0 }], [0.3, { sp: 6, hyaw: 7 }], [0.5, { sp: 7, nr: nod }], [0.74, { sp: 5, hyaw: 6 }], [1, { sp: 0, nr: 0, hyaw: 0 }]], both(breathe(1), (p, _t, u) => inc(p, 'np', 7 * hold(u, 0.4, 0.5, 0.52, 0.64)))];
pair({ id: 'pair_handshake', label: 'Handshake', roles: { a: 'first person', b: 'second person' }, yaw: 180, gap: [0.6, 0.95, 1.3], moments: [0.35, 0.6], touch: s => {
  const w = hold(s.u, 0.08, 0.3, 0.74, 0.94), { a, b } = s; meet(s, w); const c = between(a, b); c.y -= 0.42 * Math.min(a.A, b.A) - 0.035 * s.s * sin((s.u - 0.32) / 0.14) * hold(s.u, 0.3, 0.38, 0.62, 0.72);
  const f = flat(b.pos('upperarm_r').sub(a.pos('upperarm_r')).lerp(a.dir(0, 0, 1), 0.7)), n = V(0, 1, 0).cross(f); f.y = 0.05; f.normalize();
  a.put('r', w, c.clone().addScaledVector(n, a.palm('r')), f, n, { c: 0.5, eh: 8 }); b.put('r', w, c.clone().addScaledVector(n, -b.palm('r')), f.clone().negate().setY(0.05), n.clone().negate(), { c: 0.5, eh: 8 });
} }, 'greet deal agree', 2.8, false, shake(4), shake(-5));

// ---- hug
const EMBRACE: Half = [P(STAND, { 'b.fx': 0.04 }), [[0, { sp: 0, nr: 0, sr: 0, 'b.af': 3, 'b.aa': 0, 'b.el': 14 }], [0.22, { 'b.af': 44, 'b.aa': 34, 'b.el': 40 }], [0.36, { sp: 5, sr: -4, nr: -13, nyaw: -10 }], [0.7, { sp: 5, sr: -4, nr: -13, nyaw: -10, 'b.af': 44, 'b.aa': 34, 'b.el': 40 }], [0.86, { sp: 2, sr: 0, nr: 0, nyaw: 0 }], [1, { sp: 0, 'b.af': 3, 'b.aa': 0, 'b.el': 14 }]], breathe(2, 0.8)];
pair({ id: 'pair_hug', label: 'Hug', roles: { a: 'first person', b: 'second person' }, yaw: 180, gap: [1, 1.1, 1.2], near: [0.2, 0.3, 0.75], solid: true, moments: [0.45], touch: s => {
  const { a, b, u } = s, w = hold(u, 0.2, 0.38, 0.68, 0.84), d = (s.deal.gap - s.deal.near) / 2; stepUp(a, d, u, 0.04, 0.34, 0.74, 0.98); stepUp(b, d, u, 0.06, 0.36, 0.75, 1); meet(s, hold(u, 0.12, 0.36, 0.7, 0.88), 1 - hold(u, 0.2, 0.36, 0.7, 0.86));
  for (const [me, you, beat] of [[a, b, 0], [b, a, 0.06]] as const) { // right arm over the shoulder, left arm around the ribs; whoever is much smaller goes under with both, and nobody reaches further around than the arms are long
    const low = Math.max(0, Math.min(1, (you.pos('upperarm_l').y - me.pos('upperarm_l').y) / (0.35 * me.A))), pat = Math.max(0, sin((u - 0.42 - beat) / 0.075)) * hold(u, 0.42, 0.44, 0.62, 0.64);
    for (const [side, up, az] of [['r', lerp(0.88, 0.5, low), 170], ['l', lerp(0.56, 0.4, low), -165]] as const) {
      const spot = (k: number) => { const q = you.skin(up, az * (1 - 0.045 * k)), across = V(0, 1, 0).cross(q.n).multiplyScalar(side === 'r' ? 1 : -1).add(V(0, side === 'r' ? -0.35 : 0.25, 0)).normalize(), palm = q.n.clone().negate(); return { p: q.p.addScaledVector(palm, me.palm(side) - 0.006), across, palm }; }; const q = spot(s.keep(beat + side, () => { let k = 0; for (let t = spot(0); k < 15 && me.reach(side, t.p, t.across, t.palm) > 0.95; ) t = spot(++k); return k; }));
      me.put(side, w, q.p.addScaledVector(q.palm, side === 'r' ? -0.035 * pat : 0), q.across, q.palm, { c: 0.12, eh: side === 'r' ? lerp(74, 40, low) : 38 }); } }
} }, 'embrace comfort friend love goodbye', 4.4, false, EMBRACE, EMBRACE);

// ---- handing something over. The thing stands upright in the fist: the giver holds its lower end, the taker grips above
export const ITEM = 0.1; /** between the two fists, metres for a 1.75 m person */
const GIVE: Half = [P(STAND, { 'r.c': 0.86, 'r.el': 30, 'r.af': 8, 'r.fz': 0.08, 'l.fz': -0.06 }), [[0, { sp: 0, hyaw: 0 }], [0.36, { sp: 6, hyaw: 8 }], [0.54, { sp: 6, hyaw: 8, 'r.c': 0.86 }], [0.6, { 'r.c': 0.15 }], [0.8, { sp: 0, hyaw: 0, 'r.af': 8, 'r.el': 26 }], [1, { sp: 0, 'r.c': 0.24, 'r.af': 3, 'r.el': 14 }]], breathe(1)];
const TAKE: Half = [P(STAND, { 'l.fz': -0.05, 'r.fz': 0.07 }), [[0, { sp: 0, hyaw: 0, 'r.af': 3, 'r.el': 14, 'r.c': 0.24, np: 0 }], [0.3, { 'r.c': 0.1 }], [0.44, { sp: 5, hyaw: 8, 'r.c': 0.15 }], [0.51, { 'r.c': 0.86 }], [0.58, { sp: 5, hyaw: 8 }], [0.76, { sp: 2, hyaw: 0, 'r.af': 22, 'r.el': 88, np: 14 }], [0.86, { 'r.af': 20, 'r.el': 84, np: 14 }], [1, { sp: 0, np: 0, 'r.af': 8, 'r.el': 30, 'r.c': 0.86 }]], breathe(1)];
pair({ id: 'pair_give', label: 'Hand something over', roles: { a: 'giving', b: 'taking' }, yaw: 180, gap: [0.6, 1, 1.35], moments: [0.5], event: { at: 0.54, what: 'the item goes from the right hand of A to the right hand of B' }, touch: s => {
  const { a, b, u } = s, wa = hold(u, 0.08, 0.36, 0.6, 0.84), wb = hold(u, 0.2, 0.46, 0.58, 0.78); meet(s, hold(u, 0.08, 0.4, 0.58, 0.84), 1 - 0.6 * hold(u, 0.3, 0.42, 0.54, 0.66)); const c = between(a, b); c.y -= 0.34 * Math.min(a.A, b.A);
  const f = flat(b.pos('upperarm_r').sub(a.pos('upperarm_r')).lerp(a.dir(0, 0, 1), 0.6)), n = V(0, 1, 0).cross(f); a.put('r', wa, c, f, n, { eh: 8 }); b.put('r', wb, c.clone().add(V(0, ITEM * s.s, 0)), f.clone().negate(), n.clone().negate(), { eh: 14 });
} }, 'trade item pass gift pay loot', 3, false, GIVE, TAKE);

// ---- helping somebody up. B's root is where the feet are: that is where B ends up standing
const SIT: Pose = P(STAND, { hg: 1, hy: -0.5, hz: -0.62, hp: -10, sp: 26, 'b.fz': 0.04, 'b.fx': 0.06, 'b.kn': 10, 'b.fyaw': 8, 'l.af': -30, 'l.aa': 28, 'l.el': 6, 'r.af': 58, 'r.aa': 12, 'r.el': 46, 'l.c': 0.1 });
pair({ id: 'pair_helpup', label: 'Help someone up', roles: { a: 'helping', b: 'getting up' }, yaw: 180, gap: [0.66, 0.8, 1.1], bends: 'a', moments: [0.24, 0.45, 0.62], touch: s => {
  const { a, b, u } = s; meet(s, hold(u, 0.04, 0.22, 0.3, 0.6), 0.8 * hold(u, 0, 0.05, 0.95, 1)); const w = hold(u, 0.06, 0.22, 0.8, 0.96), c = between(a, b), f = b.pos('upperarm_r').sub(a.pos('upperarm_r')).normalize(); c.y -= 0.3 * Math.min(a.A, b.A) * smooth(0.55, 0.78, u); f.y = lerp(f.y, 0, smooth(0.5, 0.78, u)); f.normalize();
  const n = V(0, 1, 0).cross(f).normalize(); a.put('r', w, c.clone().addScaledVector(n, a.palm('r')), f, n, { c: 0.62, eh: 10 }); b.put('r', hold(u, 0.04, 0.24, 0.8, 0.96), c.clone().addScaledVector(n, -b.palm('r')), f.clone().negate(), n.clone().negate(), { c: 0.62, eh: 10 });
} }, 'pull lift hand get stand floor friend', 3.4, false,
  [P(STAND, { 'l.fz': 0.12, 'r.fz': -0.16, 'r.af': 6 }), [[0, { hy: -0.01, hp: 0, sp: 0, hz: 0 }], [0.22, { hp: 22, sp: 22, hy: -0.12, hz: -0.06, 'l.af': -6, 'l.aa': 14 }], [0.32, { hp: 16, sp: 18, hy: -0.15, hz: -0.1 }], [0.52, { hp: -2, sp: 4, hy: -0.08, hz: -0.17, 'l.af': 10, 'l.aa': 18, 'l.el': 30 }], [0.78, { hp: 0, sp: 3, hy: -0.02, hz: -0.03 }], [1, { sp: 0, hz: 0, hy: -0.01, 'l.af': 3, 'l.aa': 0, 'l.el': 14 }]], breathe(2, 0.6)],
  [SIT, [[0, SIT], [0.28, { hz: -0.6, sp: 30, hp: -6, hg: 1, hy: -0.5, 'l.af': -30 }], [0.46, { hg: 0.42, hy: -0.54, hz: -0.34, hp: 22, sp: 34, 'l.af': -18, 'l.aa': 24, 'l.el': 20 }], [0.6, { ...OPEN, hy: -0.3, hz: -0.14, hp: 24, sp: 24, 'l.af': 14 }], [0.8, { hy: -0.03, hz: 0, hp: 2, sp: 6, 'b.kn': 2, 'l.af': 6, 'l.aa': 8 }], [1, { ...P(STAND), hg: 0, hz: 0, hp: 0, sp: 0, 'b.kn': 0, 'b.aa': 0 }]], breathe(2, 0.6)]);

// ---- dragging somebody out of danger: hands under the armpits, walking backwards, heels trailing
const LIMP: Pose = P(STAND, { hy: -0.58, hp: -34, sp: 8, hl: 0, np: 44, nr: -24, nyaw: -10, 'b.fz': 0.9, 'b.fx': 0.05, 'b.fp': -24, 'b.fyaw': 24, 'b.af': -34, 'b.aa': 34, 'b.el': 12, 'b.c': 0.35 });
pair({ id: 'pair_drag', label: 'Drag a wounded person', roles: { a: 'dragging', b: 'being dragged' }, yaw: 0, gap: [0.4, 0.75, 1.1], bends: 'a', moments: [0, 0.25, 0.5, 0.75], touch: s => {
  const { a, b } = s, k = s.deal.bow.a; a.add({ hp: 18 * k, sp: 20 * k, hy: -0.24 * k, hz: -0.1 * k, np: -10 * k }); const B = b.R.b.bones, I = b.R.I, h = b.R.b.height;
  for (const side of ['l', 'r'] as const) { const g = side === 'l' ? 1 : -1, j = B[I['upperarm_' + side]].bindPos, pit = b.on('spine_03', V(j.x - g * 0.012 * h, j.y - 0.055 * h, j.z)), up = b.along('spine_03', V(-g * 0.25, 1, 0)), ahead = b.along('spine_03', V(-g * 0.35, 0, 1)), collar = b.skin(0.92, 180 - g * 25).p;
    // someone much smaller does not get around that chest and pulls at the clothes instead
    pit.addScaledVector(up, a.palm(side) - 0.01); const k = s.keep(side, () => { let i = 0; while (i < 8 && a.reach(side, pit.clone().lerp(collar, i / 8), ahead, up) > 0.93) i++; return i / 8; }), p = pit.lerp(collar, k); ahead.multiplyScalar(0.6).add(p.clone().sub(a.pos('upperarm_' + side)).normalize()).normalize(); a.put(side, 1, p, ahead, up, { c: 0.42, eh: 26 }); }
} }, 'wounded rescue pull unconscious body corpse injured medic', 1.5, true,
  [P(STAND, { hp: 18, sp: 12, np: -14 }), [], both(gait({ S: 0.44, duty: 0.64, lift: 0.05, bounce: 0.012, lean: 0, arm: 0, el: 20, push: 24, yaw: 4, twist: 0, crouch: 0.13, width: 0.09, dir: 180, free: true }), (p, _t, u) => { inc(p, 'hp', 18 + 2 * sin(2 * u)); inc(p, 'sp', 12 - 2.5 * sin(2 * u + 0.2)); inc(p, 'np', -8); /* over the shoulder: that is where the way leads */ inc(p, 'nyaw', 46 + 5 * sin(u)); inc(p, 'sr', 16); inc(p, 'nr', 10); })],
  [LIMP, [], (p, _t, u) => { inc(p, 'sp', 1.6 * sin(2 * u + 0.2)); inc(p, 'hr', 1.6 * sin(u)); inc(p, 'nr', 4 * sin(u + 0.12)); inc(p, 'np', 2.5 * sin(2 * u + 0.35)); inc(p, 'l.fz', 0.012 * sin(2 * u)); inc(p, 'r.fz', 0.012 * sin(2 * u + 0.5)); inc(p, 'l.af', 4 * sin(2 * u + 0.4)); inc(p, 'r.af', 4 * sin(2 * u + 0.6)); }], { speed: 0.44 / (0.64 * 1.5), dir: 180 });

// ---- arrest: hands up, one wrist after the other is brought down behind the back, cuffs on
export const CUFFED = 0.7;
const UP: Pose = { 'b.af': 34, 'b.aa': 96, 'b.el': 92, 'b.at': -84, 'b.c': 0.05 };
pair({ id: 'pair_arrest', label: 'Arrest with handcuffs', roles: { a: 'officer', b: 'suspect' }, yaw: 0, gap: [0.44, 0.6, 0.85], bends: 'a', solid: true, moments: [0.2, 0.29, 0.36, 0.48, 0.54, 0.72, 0.95], event: { at: CUFFED, what: 'the handcuffs close around the wrists of B' }, touch: s => {
  const { a, b, u } = s, /* down at the side by its joints, and only then behind the back: there is no straight way there from above the head */ w = { r: smooth(0.31, 0.42, u), l: smooth(0.57, 0.67, u) }, ease = smooth(0.8, 0.95, u); { const k = s.deal.bow.a * smooth(0.22, 0.38, u) * (1 - 0.75 * ease); a.add({ hp: 20 * k, sp: 26 * k, hy: -0.2 * k, hz: -0.06 * k }); }
  const left = b.along('pelvis', V(1, 0, 0)), down = b.along('pelvis', V(0, -1, 0)), k = 0.05 * (b.R.b.height / 1.75);
  // the backs of the hands lie against the body, one next to the other
  for (const q of ['r', 'l'] as const) { const g = q === 'l' ? 1 : -1, fingers = down.clone().addScaledVector(left, -g * 0.55).normalize(), spot = (i: number) => { const f = b.skin(0.2, 180 - g * i * 7); return { p: f.p.addScaledVector(f.n, 0.045 * (b.R.b.height / 1.75)).addScaledVector(left, g * k * Math.max(0, 1 - i * 0.3)), n: f.n }; }; const f = spot(s.keep(q, () => { let i = 0; for (let t = spot(0); i < 11 && b.reach(q, t.p, fingers, t.n) > 0.95; ) t = spot(++i); return i; })); b.put(q, w[q], f.p, fingers, f.n, { eh: 30, c: 0.45 }); }
  /** a hand on something that may be too high for good: then it stays down */
  const near = (q: 'l' | 'r', on: number, p: Vector3, f: Vector3, n: Vector3, o: { c?: number; eh?: number }) => { const far = a.reach(q, p, f, n); a.wish = Math.max(a.wish, on * Math.min(far, 1.3)); a.put(q, on * (1 - smooth(1.05, 1.5, far)), p, f, n, o); };
  // the officer's hands close around the forearms, just above the wrist
  const take = (q: 'l' | 'r', on: number, o: { c?: number; eh?: number }) => { const wrist = b.pos('hand_' + q), arm = wrist.clone().sub(b.pos('lowerarm_' + q)).normalize(), p = wrist.addScaledVector(arm, -0.03 * (b.R.b.height / 1.75)), f = b.pos('spine_02').sub(a.pos('spine_03')).setY(0).normalize(), way = p.clone().sub(a.pos('upperarm_' + q)).normalize(), up = arm.clone().multiplyScalar(arm.y).add(V(0, 0.3, 0)).normalize(), /* thumb up whichever way the arm points: it turns inside the fist */ n = up.clone().cross(f).multiplyScalar(q === 'l' ? -1 : 1).normalize(), fingers = f.clone().addScaledVector(up, -f.dot(up)).normalize().add(way).normalize(); n.addScaledVector(fingers, -n.dot(fingers)).normalize(); a.put(q, on, p, fingers, n, o); const far = a.reach(q, p, fingers, n); if (on > 0.9) a.wish = Math.max(a.wish, 0.9 + 1.2 * Math.max(0, 0.5 - far)); /* not into the own chest either */ return far; };
  // somebody too short to get at raised hands waits until they come down
  const late = s.keep('late', () => (take('r', 0, {}) > 1.02 ? 1 : 0)); a.wish = Math.max(a.wish, late); take('r', late ? hold(u, 0.33, 0.46, 0.8, 0.94) : hold(u, 0.06, 0.19, 0.8, 0.94), { c: 0.8, eh: 30 }); const held = late ? hold(u, 0.57, 0.69, 0.78, 0.86) : hold(u, 0.34, 0.47, 0.76, 0.86), rest = smooth(0.86, 0.98, u);
  if (u < 0.86) take('l', held, { c: 0.8, eh: 30 }); else { const j = b.pos('upperarm_l'), arm = b.pos('lowerarm_l').sub(j), n = b.dir(-1, 0, 0); near('l', rest, j.addScaledVector(arm, 0.45).add(b.dir(1, 0, 0).multiplyScalar(0.045 * (b.R.b.height / 1.75))), b.dir(0, 0.15, 1), n, { c: 0.55, eh: 20 }); }
} }, 'police handcuffs cuff prisoner detain guard surrender', 5.6, false,
  [P(STAND, { 'l.fz': 0.14, 'r.fz': -0.14, 'b.el': 40, 'b.af': 14 }), [[0, { sp: 2, hy: -0.03, nyaw: 0, np: 0 }], [0.18, { sp: 4, nr: 0, nyaw: -8, 'b.af': 14, 'b.el': 40 }], [0.36, { sp: 10, np: 14, hy: -0.06 }], [0.48, { sp: 5, nyaw: 9, np: 0 }], [0.64, { sp: 10, np: 8, nr: 12, nyaw: 0, hy: -0.09 }], [0.76, { sp: 10, np: 10, nr: 12 }], [0.9, { sp: 2, np: 0, nr: 0, hy: -0.03 }], [1, { sp: 2, nyaw: 8, 'r.af': 6, 'r.el': 24 }]], breathe(2, 0.6)],
  [P(STAND, UP, { 'b.fx': 0.07 }), [[0, { ...UP, sp: 0, np: 0, nyaw: 0 }], [0.2, { nyaw: -14, syaw: 0, 'r.af': 34, 'r.aa': 96, 'r.el': 92, 'r.at': -84, 'r.c': 0.05 }], [0.32, { syaw: -8, sp: 4 }], [0.36, { 'r.af': -24, 'r.aa': 24, 'r.el': 46, 'r.at': 0, 'r.c': 0.4 }], [0.46, { syaw: 0, nyaw: 0, 'l.af': 34, 'l.aa': 96, 'l.el': 92, 'l.at': -84, 'l.c': 0.05 }], [0.56, { syaw: 6, nyaw: 8 }], [0.62, { 'l.af': -24, 'l.aa': 24, 'l.el': 46, 'l.at': 0, 'l.c': 0.4 }], [0.68, { syaw: 0, nyaw: 0, sp: 3, np: 12 }], [0.74, { sp: 8 }], [0.8, { sp: 4 }], [1, { sp: 4, np: 20, 'r.af': -24, 'r.aa': 24, 'r.el': 46, 'r.at': 0, 'r.c': 0.4, 'l.af': -24, 'l.aa': 24, 'l.el': 46, 'l.at': 0, 'l.c': 0.4 }]], breathe(3, 0.8)]);

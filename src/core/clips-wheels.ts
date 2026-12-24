/**
 * Bicycle, motorbike, moped, skateboard, kick scooter and inline skates. The vehicles themselves are in props-wheels.ts, built around the rider these clips produce.
 *
 * How a rider stays on: everything is posed on a vehicle standing upright at the origin and pointing along +Z. Feet are placed in that space, hands use `vs`.
 * Leaning into a bend, a wheelie or a powerslide then moves rider and vehicle together with the `w` channels.
 * Extra channels the solver ignores and props-wheels.ts reads: `steer` (bars turned left), `crank` (turns of the pedals, 0 = left one up), `whip` (deck about the steering column),
 * and what the vehicle does without its rider: vx vy vz (leg lengths) vyaw vnose vroll (turned left, nose up, left side down).
 * Loops travel at `speed`. One-off moves that roll on do so too; those that stop or crash carry their distance in `rz`.
 */
import { P, type ClipFn, type Pose } from './anim';
import { act, add, both, breathe, CLIP, cos, FLOOR, goWith, inc, loop, PISTOL, PRONE, RAD, SIDE, sin, STAND, trans, twin, undo, WALK, WALK_SW } from './clipkit';
import { lerp, smooth } from './rng';

const C = 'Bikes & skates', LR = [['l', 1], ['r', -1]] as const;
/** both hands on a bar that belongs to the vehicle. `seat` = hips and lean of the rider at rest; the bars keep their place from there whatever the rider does */
const bars = (seat: [number, number, number], x: number, y: number, z: number, more: Pose = {}): Pose => P({ mh: seat[0], mz: seat[1], ml: seat[2], 'b.ik': 1, 'b.vs': 1, 'b.x': x, 'b.y': y, 'b.z': z, 'b.ho': 1, 'b.br': 84, 'b.by': 6, 'b.bp': 6, 'b.eh': 36, 'b.c': 0.92, 'b.cl': 0 }, more);
/** turn the handlebar left by `a` degrees and take the hands along */
const steer = (p: Pose, a: number) => { p.steer = (p.steer ?? 0) + a; for (const [s, g] of LR) { inc(p, s + '.z', -g * p[s + '.x'] * Math.sin(a * RAD)); inc(p, s + '.by', g * a); } };
/** engine and road shaking through the frame */
const buzz = (n: number, a = 1): ClipFn => (p, _t, u) => { inc(p, 'hy', 0.004 * a * sin(u * n)); inc(p, 'sp', 0.7 * a * sin(u * n + 0.2)); inc(p, 'np', -0.6 * a * sin(u * n + 0.3)); };
/** rest of the body in a bend: hips a little to the inside, eyes level and on the exit. a = degrees to the left */
const bend = (p: Pose, a: number) => { const k = a / 22; inc(p, 'wtilt', a); inc(p, 'hx', 0.05 * k); inc(p, 'sr', 5 * k); inc(p, 'nr', -0.45 * a); inc(p, 'nyaw', 16 * k); };
/** getting on from the left: the figure is posed next to the vehicle `X0` to its left, while the root walks over to it */
const X0 = 0.62, over: ClipFn = (p, _t, u) => { const x = X0 * (1 - smooth(0.2, 0.78, u)); p.rx = x - X0; p.wx = -x; };
const BESIDE = (q: Pose): Pose => P(STAND, { hx: X0, 'l.fx': 0.02 + X0, 'r.fx': 0.02 - X0, mh: q.mh, mz: q.mz, ml: q.ml, 'b.vs': 1, 'l.x': q['l.x'], 'l.y': q['l.y'], 'l.z': q['l.z'], 'r.x': q['r.x'], 'r.y': q['r.y'], 'r.z': q['r.z'], 'b.cl': 0 });
/** the way back starts where the ride left the root */
const getOff = (id: string, label: string, src: string) => { const c = undo(id, label, src, 'park leave stop ' + CLIP[src].tags), fn = c.fn!; c.fn = (p, t, u) => { fn(p, t, u); inc(p, 'rx', X0); }; };
const LEG_OVER = (idle: Pose, h: number): [number, Pose][] => [
  [0.16, { 'l.ik': 1, 'l.c': 0.92, 'l.ho': 1, 'l.br': 84, sp: 16, hp: 8 }],
  [0.4, { 'r.fk': 1, 'r.lf': -52, 'r.la': 24, 'r.kb': 26, 'r.fp': 30, hp: 40, sp: 10, hx: 0.44, hy: h, 'l.fx': 0.5, 'l.kn': 6, np: -14, hz: -0.05 }],
  [0.58, { 'r.lf': -34, 'r.la': 44, 'r.kb': 40, hp: 30, hx: 0.18, 'l.fx': 0.3, 'r.ik': 0.8, 'r.ho': 1 }],
  [0.74, { 'r.lf': 24, 'r.la': 22, 'r.kb': 50, 'r.fp': 0, hp: 12, hx: 0.03, 'l.fx': idle['l.fx'], 'r.ik': 1, 'r.c': 0.92 }]];
/** off the vehicle and onto the right side, sliding to a halt; the vehicle falls the same way and slides on */
const spill = (id: string, label: string, tags: string, dur: number, from: Pose, far: number, on: Pose = {}) => trans(id, label, C, tags, dur, P(from, { rz: 0, gnd: 0, vroll: 0, vz: 0, vyaw: 0, vy: 0 }), [
  [0.12, { hr: -14, sr: -8, 'r.vs': 0.6, vroll: -18, steer: 12, rz: far * 0.22, np: -4 }],
  [0.3, { 'b.fk': 1, 'l.lf': 50, 'l.kb': 60, 'r.lf': 24, 'r.kb': 50, hr: -58, sr: -4, gnd: 0.6, 'b.ik': 0, 'b.ho': 0, 'b.af': 74, 'b.aa': 30, 'b.el': 40, 'b.c': 0.2, hy: -0.4, hx: -0.18, vroll: -62, vy: 0.03, vyaw: 24, vz: 0.35, rz: far * 0.6, hl: 0.3 }],
  [0.46, { hr: -92, gnd: 1, hx: -0.3, hz: -0.1, vroll: -76, vy: 0.05, vyaw: 62, vz: 0.7 + far * 0.1, rz: far * 0.85, 'r.af': 120, 'r.el': 50, steer: 26 }],
  [0.72, { hr: -98, rz: far, vyaw: 84, vz: 0.8 + far * 0.14, nr: 6 }]], P(SIDE, { hx: -0.3, hz: -0.1, rz: far, vroll: -76, vy: 0.05, vyaw: 84, vz: 0.8 + far * 0.14, steer: 26, ...on }));

// ---- bicycle --------------------------------------------------------------------------------
/** height of the bottom bracket, length of the cranks and how far ahead of the origin they turn: soles, in leg lengths */
const PEDAL = { y: 0.335, r: 0.185, z: -0.02 };
const crank = (p: Pose, a: number, w = 1) => { p.crank = a; for (const [s, o] of [['l', 0], ['r', 0.5]] as const) { p[s + '.fy'] = lerp(p[s + '.fy'], PEDAL.y + PEDAL.r * cos(a + o), w); p[s + '.fz'] = lerp(p[s + '.fz'], PEDAL.z + PEDAL.r * sin(a + o), w); p[s + '.fp'] = lerp(p[s + '.fp'] ?? 0, 15 - 11 * sin(a + o), w); } };
const SADDLE: [number, number, number] = [0.06, -0.2, 34], BIKE: Pose = P(STAND, bars(SADDLE, 0.36, -0.56, 0.6), { hy: 0.06, hz: -0.2, hp: 16, sp: 18, np: -6, hl: 0.85, 'b.fx': 0.02, 'b.fyaw': 2, 'b.kn': 3, 'b.fy': PEDAL.y, 'b.fz': PEDAL.z });
crank(BIKE, 0.25);
// off the saddle, over the top tube, one foot on the ground and the other pedal up and ready
const BIKE_IDLE: Pose = P(BIKE, { hy: -0.03, hz: 0.02, hp: 6, sp: 16, wtilt: 7, sr: -5, hr: -4, 'l.fx': 0.13, 'l.fy': 0.022, 'l.fz': 0.03, 'l.fp': 0, 'l.kn': 6, 'r.fy': PEDAL.y + PEDAL.r * 0.8, 'r.fz': PEDAL.z + PEDAL.r * 0.6, 'r.fp': 4, crank: 0.6 });
const pedal = (n = 1): ClipFn => (p, _t, u) => { crank(p, (u * n) % 1); const a = u * n; inc(p, 'hr', 2.2 * sin(a)); inc(p, 'sr', -2.4 * sin(a)); inc(p, 'hy', 0.006 * cos(a * 2)); inc(p, 'sp', 1.2 * cos(a * 2)); steer(p, 1.6 * sin(a)); };
loop('bike_idle', 'Bicycle, wait with foot down', C, 'bike cycle bicycle rest stand', 4, BIKE_IDLE, [[0, { nyaw: 0 }], [0.35, { nyaw: 26 }], [0.7, { nyaw: -22 }]], breathe(2));
loop('bike_ride', 'Bicycle, pedal', C, 'bike cycle bicycle cruise', 0.95, BIKE, [], pedal(), { speed: 6 });
// standing on the pedals the bike swings from side to side under a body that stays over the wheels
loop('bike_sprint', 'Bicycle, stand and sprint', C, 'bike cycle bicycle fast race uphill', 0.6, P(BIKE, { hy: 0.075, hz: 0.02, hp: 30, sp: 22, np: -12 }), [], (p, _t, u) => { crank(p, u); const k = sin(u + 0.02); inc(p, 'wtilt', -8 * k); inc(p, 'hr', 9 * k); inc(p, 'sr', 2 * k); inc(p, 'hx', 0.05 * k); inc(p, 'hy', 0.018 * cos(u * 2 + 0.1)); inc(p, 'sp', 2 * cos(u * 2)); }, { speed: 10 });
const COAST: ClipFn = (p, _t, u) => { inc(p, 'hy', 0.005 * sin(u * 3)); inc(p, 'sp', 1 * sin(u * 2)); inc(p, 'wtilt', 1.2 * sin(u)); steer(p, 2 * sin(u + 0.1)); inc(p, 'nyaw', 5 * sin(u)); };
loop('bike_coast', 'Bicycle, coast', C, 'bike cycle bicycle roll freewheel downhill', 2.4, BIKE, [], COAST, { speed: 7 });
/** outer pedal down and carrying the weight, inner knee out */
const cornering = (a: number): ClipFn => (p, _t, u) => { const inner = a > 0 ? 'l' : 'r'; crank(p, a > 0 ? 0 : 0.5); bend(p, a + 1.2 * sin(u)); steer(p, a * 0.3); p[inner + '.kn'] = 18; inc(p, 'hy', 0.004 * sin(u * 3)); };
for (const [k, n, a] of [['l', 'left', 22], ['r', 'right', -22]] as const) loop('bike_lean_' + k, `Bicycle, lean ${n}`, C, 'bike cycle bicycle turn corner bank', 1.4, BIKE, [], cornering(a), { speed: 7 });
trans('bike_brake', 'Bicycle, brake and stop', C, 'bike cycle bicycle skid', 1.7, BIKE, [[0, { rz: 0 }], [0.22, { hz: -0.3, hy: 0.05, hp: 26, sp: 10, np: -14, 'b.ix': -0.5, wnose: -2, rz: 1.1 }], [0.55, { hz: -0.32, wnose: -4, wp: 0.75, rz: 2.2, 'l.fy': PEDAL.y, 'l.fx': 0.05 }], [0.72, { wnose: 0, hz: -0.1, hy: 0, 'b.ix': 0, rz: 2.35, 'l.fx': 0.14, 'l.fy': 0.12, 'l.fz': 0.05 }]], P(BIKE_IDLE, { rz: 2.35 }));
act('bike_hop', 'Bicycle, bunny hop', C, 'bike cycle bicycle jump trick bmx', 1.05, BIKE, [[0, { ry: 0 }], [0.2, { hy: -0.16, hz: -0.06, sp: 30, wnose: 0, ry: 0 }], [0.36, { hy: 0.06, hz: -0.26, sp: 8, wnose: 26, wp: -0.6, ry: 0.06 }], [0.52, { hy: -0.12, hz: -0.1, wnose: 4, sp: 26, ry: 0.5 }], [0.74, { hy: 0.02, wnose: -3, ry: 0 }], [0.82, { hy: -0.14, sp: 32, wnose: 0 }]], null, { speed: 7 });
loop('bike_wheelie', 'Bicycle, wheelie', C, 'bike cycle bicycle trick back wheel', 0.95, P(BIKE, { wp: -0.44, wnose: 38, hp: 6, sp: 20, hy: 0.06, np: 8 }), [], both(pedal(), (p, _t, u) => { inc(p, 'wnose', 2.5 * sin(u)); inc(p, 'sp', -2 * sin(u)); }), { speed: 5 });
trans('bike_mount', 'Bicycle, get on', C, 'bike cycle bicycle mount start', 2, BESIDE(BIKE), LEG_OVER(BIKE_IDLE, -0.02), BIKE_IDLE, over);
getOff('bike_dismount', 'Bicycle, get off', 'bike_mount');
spill('bike_fall', 'Bicycle, fall off', 'bike cycle bicycle crash accident', 1.9, BIKE, 2.2);

// ---- motorbike ------------------------------------------------------------------------------
const TANK: [number, number, number] = [-0.02, -0.17, 18], MOTO: Pose = P(STAND, bars(TANK, 0.44, -0.54, 0.6), { hy: -0.02, hz: -0.17, hp: 6, sp: 12, np: 0, hl: 0.85, 'b.fx': 0.07, 'b.fy': 0.34, 'b.fz': -0.13, 'b.fp': 4, 'b.fyaw': 6, 'b.kn': 12 });
const MOTO_IDLE: Pose = P(MOTO, { wtilt: 5, sr: -3, 'l.fx': 0.24, 'l.fy': 0.03, 'l.fz': -0.06, 'l.fp': 0, 'l.kn': 14, hy: -0.05 });
loop('moto_idle', 'Motorbike, engine running', C, 'motorcycle bike wait stand foot down', 3, MOTO_IDLE, [[0, { nyaw: 0 }], [0.4, { nyaw: 18 }], [0.75, { nyaw: -20 }]], both(breathe(1), buzz(24, 0.5), (p, _t, u) => { const k = Math.max(0, sin(u * 2)) ** 6; inc(p, 'r.bp', -26 * k); }));
// up on the left leg, the right one kicks the lever down with the whole weight, twice
act('moto_kick', 'Motorbike, kick-start', C, 'motorcycle bike engine start', 2.4, MOTO_IDLE, [[0.14, { hy: 0.0, hz: -0.02, hx: 0.04, hp: 14, sp: 16, 'r.fy': 0.56, 'r.fz': -0.2, 'r.fx': 0.12, 'r.fp': 10 }], [0.26, { hy: 0.0, 'r.fy': 0.6 }], [0.34, { hy: -0.07, 'r.fy': 0.2, 'r.fz': -0.28, sp: 24, 'r.fp': 0 }], [0.5, { hy: 0.0, 'r.fy': 0.6, 'r.fz': -0.2, sp: 16, 'r.fp': 10 }], [0.58, { hy: -0.07, 'r.fy': 0.2, 'r.fz': -0.28, sp: 24, 'r.fp': 0 }], [0.72, { hy: -0.03, 'r.fy': 0.3, hz: -0.1 }], [0.84, { 'r.bp': -30, hz: -0.17, hy: -0.05 }]]);
loop('moto_ride', 'Motorbike, ride', C, 'motorcycle bike cruise', 2, MOTO, [], both(buzz(12), (p, _t, u) => { inc(p, 'wtilt', 1.4 * sin(u)); steer(p, 1.2 * sin(u)); inc(p, 'nyaw', 6 * sin(u + 0.15)); }), { speed: 15 });
loop('moto_fast', 'Motorbike, full throttle', C, 'motorcycle bike race tuck speed', 1, P(MOTO, { hz: -0.3, hy: 0, hp: 38, sp: 38, np: -30, hl: 0.6, 'b.eh': 20, 'r.bp': -20 }), [], buzz(9, 1.3), { speed: 32 });
const hangOff = (a: number): ClipFn => (p, _t, u) => { const i = a > 0 ? 'l' : 'r'; bend(p, a + sin(u)); steer(p, a * 0.12); inc(p, 'hx', a * 0.0022); p[i + '.kn'] = 40; inc(p, i + '.fyaw', 14); inc(p, 'hyaw', a * 0.25); };
for (const [k, n, a] of [['l', 'left', 32], ['r', 'right', -32]] as const) loop('moto_lean_' + k, `Motorbike, lean ${n}`, C, 'motorcycle bike turn corner bank knee', 1.4, P(MOTO, { hp: 14, sp: 22, np: -8 }), [], both(buzz(9, 0.8), hangOff(a)), { speed: 18 });
trans('moto_brake', 'Motorbike, brake and stop', C, 'motorcycle bike', 1.7, MOTO, [[0, { rz: 0 }], [0.2, { hp: -2, sp: 8, np: 2, wnose: -3, wp: 0.8, 'b.ix': -0.5, hz: -0.13, rz: 2.6 }], [0.58, { wnose: -4, rz: 5.4 }], [0.72, { wnose: 1, sp: 18, rz: 5.8 }], [0.84, { wnose: 0, 'b.ix': 0, 'l.fx': 0.24, 'l.fy': 0.1, 'l.fz': 0 }]], P(MOTO_IDLE, { rz: 5.8 }));
loop('moto_wheelie', 'Motorbike, wheelie', C, 'motorcycle bike trick back wheel', 1.6, P(MOTO, { wp: -0.89, wnose: 34, hp: 14, sp: 22, np: 6 }), [], both(buzz(11), (p, _t, u) => { inc(p, 'wnose', 3 * sin(u)); inc(p, 'sp', -2 * sin(u)); }), { speed: 14 });
act('moto_look_back', 'Motorbike, look back', C, 'motorcycle bike shoulder check chase', 1.8, MOTO, [[0.3, { nyaw: 74, syaw: 26, sr: 6, hyaw: 6, np: 4 }], [0.62, { nyaw: 78, syaw: 28 }]], buzz(12), { speed: 15 });
add('moto_pistol', 'Motorbike, aim pistol', C, 'motorcycle bike gun shoot chase one hand', 2, true, P(MOTO, { 'r.vs': 0, 'r.x': 0.12, 'r.y': 0.05, 'r.z': 1.05, 'r.br': 0, 'r.by': 0, 'r.bp': 0, 'r.eh': 26, 'r.c': PISTOL['r.c'], 'r.ix': PISTOL['r.ix'], syaw: 14, nyaw: -6, sp: 8 }), [], both(buzz(12, 0.7), (p, _t, u) => { inc(p, 'r.y', 0.02 * sin(u * 2)); inc(p, 'r.x', 0.02 * sin(u)); }), { speed: 15, needs: 'pistol' });
// shares its root with the driver: put both characters on the same spot
loop('moto_passenger', 'Motorbike, passenger', C, 'motorcycle bike pillion ride behind back seat', 2, P(STAND, { hy: 0.05, hz: -0.62, hp: 4, sp: 14, hl: 0.85, 'b.fx': 0.1, 'b.fy': 0.42, 'b.fz': -0.44, 'b.fp': 2, 'b.kn': 16, 'b.ik': 1, 'b.x': 0.2, 'b.y': -0.42, 'b.z': 0.62, 'b.ho': 1, 'b.br': 14, 'b.by': -20, 'b.eh': 30, 'b.c': 0.45 }), [], both(buzz(12), (p, _t, u) => { inc(p, 'wtilt', 1.4 * sin(u)); p.steer = 1.2 * sin(u); inc(p, 'nyaw', 24 + 12 * sin(u)); }), { speed: 15 });
trans('moto_mount', 'Motorbike, get on', C, 'motorcycle bike mount start', 2, BESIDE(MOTO), LEG_OVER(MOTO_IDLE, -0.03), MOTO_IDLE, over);
getOff('moto_dismount', 'Motorbike, get off', 'moto_mount');
spill('moto_crash', 'Motorbike, crash', 'motorcycle bike fall accident slide', 2.4, MOTO, 6);

// ---- moped ----------------------------------------------------------------------------------
const BENCH: [number, number, number] = [-0.1, -0.24, 6], MOPED: Pose = P(STAND, bars(BENCH, 0.38, -0.42, 0.66), { hy: -0.1, hz: -0.24, hp: 0, sp: 6, hl: 0.85, 'b.fx': 0.01, 'b.fy': 0.25, 'b.fz': 0.26, 'b.fp': 0, 'b.fyaw': 4, 'b.kn': 4 });
const MOPED_IDLE: Pose = P(MOPED, { wtilt: 4, sr: -3, 'l.fx': 0.2, 'l.fy': 0.025, 'l.fz': 0.06, 'l.kn': 12 });
loop('moped_idle', 'Moped, engine running', C, 'scooter vespa motor wait foot down', 3, MOPED_IDLE, [[0, { nyaw: 0 }], [0.4, { nyaw: -20 }], [0.75, { nyaw: 18 }]], both(breathe(1), buzz(21, 0.5)));
loop('moped_ride', 'Moped, ride', C, 'scooter vespa motor cruise', 2, MOPED, [], both(buzz(11), (p, _t, u) => { inc(p, 'wtilt', 1.8 * sin(u)); steer(p, 2 * sin(u)); inc(p, 'nyaw', 8 * sin(u + 0.15)); }), { speed: 11 });
for (const [k, n, a] of [['l', 'left', 20], ['r', 'right', -20]] as const) loop('moped_lean_' + k, `Moped, lean ${n}`, C, 'scooter vespa motor turn corner', 1.4, MOPED, [], both(buzz(8, 0.8), (p, _t, u) => { bend(p, a + sin(u)); steer(p, a * 0.25); }), { speed: 11 });
trans('moped_brake', 'Moped, brake and stop', C, 'scooter vespa motor', 1.6, MOPED, [[0, { rz: 0 }], [0.2, { sp: 12, np: -4, wnose: -2, wp: 0.7, 'b.ix': -0.5, rz: 1.9 }], [0.58, { wnose: -3, rz: 3.9 }], [0.72, { wnose: 1, sp: 4, rz: 4.2, 'l.fx': 0.14, 'l.fz': 0.16, 'l.fy': 0.16 }], [0.86, { wnose: 0, 'b.ix': 0 }]], P(MOPED_IDLE, { rz: 4.2 }));
// no leg over the back: the foot goes through between the seat and the shield
trans('moped_mount', 'Moped, get on', C, 'scooter vespa motor mount start', 1.9, BESIDE(MOPED), [[0.16, { 'l.ik': 1, 'l.c': 0.92, 'l.ho': 1, 'l.br': 84, sp: 10 }], [0.4, { 'r.fk': 1, 'r.lf': 66, 'r.kb': 74, 'r.la': 12, hx: 0.42, 'l.fx': 0.46, hp: -4, sp: 14, hy: -0.03 }], [0.6, { 'r.lf': 62, 'r.kb': 60, 'r.la': 26, hx: 0.14, 'l.fx': 0.3, 'r.ik': 0.8, 'r.ho': 1, hz: -0.12 }], [0.78, { 'r.fk': 0.5, 'r.la': 6, hx: 0.02, 'l.fx': 0.2, hz: -0.22, 'r.ik': 1, 'r.c': 0.92 }]], MOPED_IDLE, over);
getOff('moped_dismount', 'Moped, get off', 'moped_mount');

/** riders at rest, which ride.ts moves onto a vehicle from outside */
export const RESTS = { bicycle: BIKE, motorbike: MOTO, moped: MOPED }, CRANK = PEDAL;

// ---- skateboard -----------------------------------------------------------------------------
// the rider stands sideways: the whole figure is turned right, so its left foot points down the road. Feet stand on the deck as on higher ground (`gd`)
export const DECK = 0.135;
const SKATE: Pose = P(STAND, { wyaw: -90, hy: DECK - 0.09, 'b.gd': DECK, 'l.fx': 0.17, 'r.fx': 0.17, 'b.fz': -0.04, 'l.fyaw': 24, 'r.fyaw': 2, 'b.kn': 6, hyaw: 12, syaw: 26, nyaw: 52, nr: 0, sp: 10, 'b.aa': 26, 'b.af': 8, 'b.el': 26 });
const wobble = (n = 1): ClipFn => (p, _t, u) => { inc(p, 'wtilt', 1.4 * sin(u * n)); inc(p, 'sr', 2 * sin(u * n)); inc(p, 'l.aa', 6 * sin(u * n + 0.1)); inc(p, 'r.aa', -6 * sin(u * n + 0.1)); inc(p, 'hy', 0.008 * cos(u * n * 2)); };
loop('skate_ride', 'Skateboard, roll', C, 'skate board cruise coast', 2.4, SKATE, [], wobble(), { speed: 6 });
loop('skate_crouch', 'Skateboard, crouch and roll', C, 'skate board downhill tuck fast', 1.8, P(SKATE, { hy: DECK - 0.42, sp: 34, hp: 14, 'b.kn': 14, 'b.aa': 34, 'l.af': 30, 'r.af': -24, nyaw: 58 }), [], wobble(), { speed: 9 });
// the front foot points ahead and carries; the back one reaches down, runs back along the road and comes home
loop('skate_push', 'Skateboard, push', C, 'skate board kick accelerate', 1.35, P(SKATE, { 'l.fyaw': 64, 'l.fx': 0.1, 'l.kn': 0, hyaw: 58, syaw: 20, nyaw: 14, 'b.aa': 14 }), [], (p, _t, u) => {
  const down = smooth(0.06, 0.22, u) * (1 - smooth(0.56, 0.76, u)), k = smooth(0.2, 0.56, u), off = Math.sin(Math.PI * smooth(0.02, 0.24, u)) + Math.sin(Math.PI * smooth(0.52, 0.8, u));
  p['r.gd'] = DECK * (1 - down); p['r.fx'] = lerp(0.16, lerp(-0.42, 0.52, k), down); p['r.fz'] = lerp(-0.04, 0.24, down); p['r.fyaw'] = lerp(-26, -78, down); p['r.fy'] = 0.1 * off; p['r.fp'] = 34 * smooth(0.4, 0.56, u) * (1 - smooth(0.6, 0.8, u));
  p.hy = DECK - 0.1 - 0.12 * down; inc(p, 'hx', 0.05 - 0.04 * down); inc(p, 'sp', 12 * down); inc(p, 'hp', 6 * down); const s = Math.sin(Math.PI * 2 * smooth(0.05, 0.95, u)); p['l.af'] = 24 * s; p['r.af'] = -26 * s; }, { speed: 5.5 });
for (const [k, n, a] of [['l', 'left', 18], ['r', 'right', -18]] as const) loop('skate_carve_' + k, `Skateboard, carve ${n}`, C, 'skate board turn lean bank', 1.6, P(SKATE, { hy: DECK - 0.2, sp: a > 0 ? 6 : 20, 'b.aa': 40 }), [], (p, _t, u) => { inc(p, 'wtilt', a + 1.5 * sin(u)); inc(p, 'nyaw', a * 0.8); inc(p, 'syaw', a * 0.5); inc(p, 'np', a * 0.4); inc(p, 'hy', 0.01 * sin(u * 2)); }, { speed: 6 });
const POP: [number, Pose][] = [[0, { ry: 0 }], [0.2, { hy: DECK - 0.44, sp: 32, 'b.aa': 16, 'b.af': -14, ry: 0, vnose: 0, vy: 0, 'b.fy': 0, 'r.fp': 0 }], [0.33, { hy: DECK + 0.02, sp: 4, 'b.aa': 70, 'b.af': 20, ry: 0.05, vnose: 24, vy: 0.08, 'l.fy': 0.24, 'r.fy': 0, 'r.fp': 26 }], [0.5, { hy: DECK - 0.2, ry: 0.56, 'b.fy': 0.12, vnose: 0, vy: 0.12, 'r.fp': 0, sp: 22 }], [0.72, { hy: DECK - 0.08, ry: 0, 'b.fy': 0, vy: 0 }], [0.81, { hy: DECK - 0.38, sp: 30, 'b.aa': 44 }]];
act('skate_ollie', 'Skateboard, ollie', C, 'skate board jump trick', 1.15, SKATE, POP, null, { speed: 6 });
// the board spins about its long axis under feet that stay up until it is round
act('skate_kickflip', 'Skateboard, kickflip', C, 'skate board jump trick flip', 1.2, SKATE, POP.map(([t, q]) => [t, t === 0.5 ? { ...q, ry: 0.66, 'b.fy': 0.3, hy: DECK - 0.08, 'l.fz': 0.06 } : t === 0.72 ? { ...q, 'l.fz': -0.04 } : q]), (p, _t, u) => { p.vroll = 360 * smooth(0.35, 0.62, u); }, { speed: 6 });
/** top of the rail or ledge being ground along, in leg lengths above the road */
export const RAIL = 0.46;
loop('skate_grind', 'Skateboard, grind rail', C, 'skate board trick slide 50-50', 1.2, P(SKATE, { ry: RAIL, hy: DECK - 0.24, sp: 18, 'b.aa': 62, 'b.af': 4, 'b.el': 18 }), [], both(wobble(1), (p, _t, u) => { inc(p, 'wtilt', 2 * sin(u)); inc(p, 'l.aa', 14 * sin(u)); inc(p, 'r.aa', -14 * sin(u)); }), { speed: 5 });
act('skate_slide', 'Skateboard, powerslide stop', C, 'skate board brake skid', 1.5, SKATE, [[0, { rz: 0 }], [0.2, { hy: DECK - 0.26, 'b.aa': 34, rz: 1 }], [0.34, { wyaw: -174, wnose: 17, hyaw: -10, syaw: -18, nyaw: -4, hy: DECK - 0.34, sp: 26, 'l.aa': 62, 'r.aa': 62, 'b.af': 34, rz: 1.7 }], [0.66, { wyaw: -176, wnose: 10, rz: 2.7 }], [0.74, { wnose: 0, rz: 2.8 }], [1, { rz: 2.8 }]]);
trans('skate_step_on', 'Skateboard, step on', C, 'skate board start mount', 1.3, P(STAND, { wyaw: 0, vyaw: -90, 'b.gd': 0 }), [[0.3, { 'l.fy': 0.1, 'l.gd': DECK * 0.9, 'l.fz': 0.24, hx: -0.03, sp: 8 }], [0.45, { 'l.fy': 0, 'l.gd': DECK, 'l.fz': 0.2, hy: 0.02, wyaw: -20 }], [0.68, { 'r.fy': 0.12, 'r.gd': DECK, wyaw: -66, hy: 0.06, 'b.aa': 34 }]], SKATE, p => { p.vyaw = -90 - p.wyaw; });
trans('skate_bail', 'Skateboard, bail', C, 'skate board fall slip accident', 1.7, P(SKATE, { rz: 0, vx: 0, hg: 0 }), [[0.16, { 'b.aa': 80, 'b.af': 30, hr: -16, sr: 14, 'l.fx': 0.36, 'l.fy': 0.12, vx: 0.2, rz: 0.7, hy: DECK - 0.14 }], [0.36, { hr: -12, gnd: 0.9, hg: 0.75, 'b.gd': 0, 'l.fy': 0.3, 'l.fx': 0.4, 'r.fy': 0.08, 'b.fz': 0.4, vx: 1.2, rz: 1.3, 'b.ik': 0.6, np: 14 }], [0.5, { hr: -4, gnd: 1, hg: 1, hp: -20, sp: 34, 'l.fy': 0.1, 'r.fy': 0, 'b.fz': 0.62, vx: 2, rz: 1.5, 'b.ik': 1 }], [0.7, { hp: -8, 'l.fy': 0, 'l.fx': 0.06, vx: 2.6, rz: 1.55, np: 20 }]], P(FLOOR, { wyaw: -90, vx: 2.9, rz: 1.55, nyaw: 40, hl: 0.75 }));
goWith('skate_carry', 'Carry skateboard', C, 'skate board walk hold under arm', 1.1, { ...WALK, sw: WALK_SW }, P({ 'l.af': 2, 'l.aa': 20, 'l.el': 14, 'l.at': 8, 'l.c': 0.6, 'r.af': 4, 'r.el': 18, 'r.aa': 6 }), (p, _t, u) => { p['r.af'] = -4 + 20 * cos(u); });

// ---- kick scooter ---------------------------------------------------------------------------
const FLAT = 0.1, KICK: Pose = P(STAND, bars([0, 0, 10], 0.32, -0.4, 0.56), { hy: FLAT - 0.05, hz: -0.03, hp: 3, sp: 7, 'b.gd': FLAT, 'b.fm': 1, 'b.fx': 0, 'l.fz': 0.12, 'r.fz': -0.24, 'l.fyaw': 6, 'r.fyaw': 16, 'r.fp': 12 });
const roll: ClipFn = (p, _t, u) => { inc(p, 'wtilt', 1.5 * sin(u)); steer(p, 3 * sin(u)); inc(p, 'hy', 0.006 * sin(u * 2)); };
loop('scoot_ride', 'Kick scooter, roll', C, 'push scooter kickboard cruise coast', 2.2, KICK, [], roll, { speed: 5 });
loop('scoot_push', 'Kick scooter, push', C, 'push scooter kickboard kick accelerate', 0.95, P(KICK, { 'l.fz': 0.06 }), [], (p, _t, u) => {
  const down = smooth(0.04, 0.16, u) * (1 - smooth(0.5, 0.64, u)), k = smooth(0.1, 0.52, u), back = smooth(0.5, 0.98, u);
  p['r.gd'] = 0; p['r.fm'] = 1; p['r.fx'] = 0.17; p['r.fz'] = lerp(lerp(0.36, -0.56, k), 0.36, back); p['r.fy'] = (1 - down) * (0.05 + 0.1 * Math.sin(Math.PI * back)); p['r.fp'] = 40 * smooth(0.34, 0.54, u) * (1 - smooth(0.7, 0.94, u)) - 6 * (1 - smooth(0, 0.12, u)); p['r.fyaw'] = 4;
  p.hy = FLAT - 0.13 - 0.05 * down; inc(p, 'hp', 8 * down); inc(p, 'sp', 9 + 5 * down); inc(p, 'hr', 3 * cos(u)); inc(p, 'hx', 0.03); }, { speed: 6 });
for (const [k, n, a] of [['l', 'left', 13], ['r', 'right', -13]] as const) loop('scoot_turn_' + k, `Kick scooter, turn ${n}`, C, 'push scooter kickboard lean corner', 1.4, P(KICK, { hy: FLAT - 0.11 }), [], (p, _t, u) => { bend(p, a + sin(u)); steer(p, a * 0.7); }, { speed: 5 });
act('scoot_brake', 'Kick scooter, brake', C, 'push scooter kickboard stop fender foot', 1.3, KICK, [[0, { rz: 0 }], [0.22, { 'r.fy': 0.12, 'r.fz': -0.5, 'r.fp': 0, hz: -0.1, hy: FLAT - 0.12, rz: 0.9 }], [0.32, { 'r.fy': 0.075, 'r.fp': -4, sp: 0, hp: 8 }], [0.68, { rz: 1.9 }], [1, { rz: 1.95 }]]);
const HOP: [number, Pose][] = [[0, { ry: 0 }], [0.22, { hy: FLAT - 0.36, sp: 26, hp: 8, ry: 0 }], [0.36, { hy: FLAT - 0.01, sp: 6, ry: 0.06 }], [0.52, { hy: FLAT - 0.18, ry: 0.46, wnose: 8, sp: 16 }], [0.72, { hy: FLAT - 0.06, ry: 0, wnose: 0 }], [0.81, { hy: FLAT - 0.3, sp: 24 }]];
act('scoot_hop', 'Kick scooter, hop', C, 'push scooter kickboard jump bunny trick', 1.05, KICK, HOP, null, { speed: 5 });
act('scoot_whip', 'Kick scooter, tailwhip', C, 'push scooter kickboard jump trick spin deck', 1.25, KICK, HOP.map(([t, q]) => [t, t === 0.52 ? { ...q, wnose: 0, ry: 0.72, 'b.fy': 0.34, 'b.fx': 0.12, 'l.fz': 0.1, 'r.fz': -0.1, hy: FLAT - 0.02 } : t === 0.72 ? { ...q, 'b.fy': 0, 'b.fx': 0, 'l.fz': 0.12, 'r.fz': -0.24 } : q]), (p, _t, u) => { p.whip = 360 * smooth(0.34, 0.64, u); }, { speed: 5 });

// ---- inline skates --------------------------------------------------------------------------
/** how much higher the soles stand on wheels */
export const BLADE = 0.11;
const BLADES: Pose = P(STAND, { 'b.gd': BLADE, hy: BLADE - 0.1, 'b.kn': 4, sp: 12, hp: 6, 'b.aa': 20, 'b.el': 28, 'b.fx': 0.03 });
/**
 * Skating stride: each foot sets down under the body, glides, and is pushed out sideways and back with the toes turned out; then it swings home low over the ground.
 * out/back = where a push ends, low = bend of the knees, `dir` -1 = the same backwards
 */
const stride = (o: { out: number; back: number; low: number; lean: number; arm: number; dir?: 1 | -1 }): ClipFn => (p, _t, u) => {
  const d = o.dir ?? 1; for (const [s, k0] of [['l', 0], ['r', 0.5]] as const) { const f = (u + k0) % 1, on = f < 0.6, k = on ? f / 0.6 : (f - 0.6) / 0.4, push = on ? smooth(0.35, 1, k) : 1 - smooth(0, 0.92, k);
    p[s + '.fx'] = lerp(-0.07, o.out, push); p[s + '.fz'] = d * lerp(0.06, -o.back, push) + (on ? 0 : -0.1 * d * Math.sin(Math.PI * k)); p[s + '.fy'] = on ? 0 : 0.11 * Math.sin(Math.PI * k); p[s + '.fyaw'] = d * lerp(4, 38, push); p[s + '.fp'] = on ? 0 : 22 * Math.sin(Math.PI * k) * (d > 0 ? 1 : 0.3);
    p[s + '.af'] = 6 - o.arm * cos(f - 0.12) * d; p[s + '.aa'] = 16; p[s + '.ax'] = 14 * Math.max(0, -cos(f - 0.12)); p[s + '.el'] = 34; }
  const w = sin(u + 0.02); p.hx = 0.085 * w; p.hy = BLADE - o.low + 0.02 * cos(2 * u); p.hr = -4 * w; p.sr = 6 * w; p.hp = o.lean * 0.45; p.sp = o.lean * 0.55; p.syaw = 6 * w; p.hyaw = -5 * w; };
loop('blade_idle', 'Inline skates, stand', C, 'rollerblades roller skates idle wait balance', 3.6, P(BLADES, { 'l.fyaw': 6, 'l.fz': 0.12, 'r.fyaw': 44, 'r.fz': -0.12, 'r.fx': 0 }), [], both(breathe(2), (p, _t, u) => { inc(p, 'hx', 0.015 * sin(u)); inc(p, 'sr', -2 * sin(u)); inc(p, 'l.aa', 5 * sin(u)); inc(p, 'r.aa', -5 * sin(u)); }));
loop('blade_skate', 'Inline skates, skate', C, 'rollerblades roller skates stride', 1.5, BLADES, [], stride({ out: 0.34, back: 0.2, low: 0.17, lean: 26, arm: 22 }), { speed: 6 });
loop('blade_sprint', 'Inline skates, sprint', C, 'rollerblades roller skates race fast speed', 0.92, BLADES, [], stride({ out: 0.42, back: 0.32, low: 0.26, lean: 54, arm: 46 }), { speed: 11 });
loop('blade_glide', 'Inline skates, glide', C, 'rollerblades roller skates coast roll', 2.6, P(BLADES, { 'l.fz': 0.1, 'r.fz': -0.08, 'b.fyaw': 2, hy: BLADE - 0.15 }), [], (p, _t, u) => { inc(p, 'sr', 2.5 * sin(u)); inc(p, 'hx', 0.02 * sin(u)); inc(p, 'l.aa', 5 * sin(u)); inc(p, 'r.aa', -5 * sin(u)); inc(p, 'nyaw', 6 * sin(u)); }, { speed: 6 });
/** through a bend to the left: the outer foot steps across the inner one, which is pushed out underneath */
const crossing: ClipFn = (p, _t, u) => {
  const half = (f: number) => { const on = f < 0.58, k = on ? f / 0.58 : (f - 0.58) / 0.42; return { push: on ? smooth(0, 1, k) : 1 - smooth(0, 1, k), lift: on ? 0 : Math.sin(Math.PI * k) }; }, l = half(u), r = half((u + 0.5) % 1);
  // measured from the middle line, + = own side. The left one is pushed out to the right behind the other leg, the right one sets down across the front
  p['l.fm'] = p['r.fm'] = 1; p['l.fx'] = lerp(0.12, -0.3, l.push); p['r.fx'] = lerp(-0.16, 0.42, r.push); p['l.fy'] = 0.12 * l.lift; p['r.fy'] = 0.17 * r.lift; p['l.fz'] = lerp(0.02, -0.26, l.push); p['r.fz'] = lerp(0.22, -0.06, r.push) + 0.08 * r.lift; p['l.fyaw'] = 4; p['r.fyaw'] = 8;
  p.wtilt = 17; p.hy = BLADE - 0.2 + 0.015 * cos(2 * u); p.hp = 14; p.sp = 16; p.nr = -8; p.nyaw = 18; p.syaw = 16 + 4 * sin(u); p.sr = -5; p['l.af'] = -20 + 10 * sin(u); p['r.af'] = 40 + 14 * sin(u); p['l.aa'] = p['r.aa'] = 24; };
loop('blade_cross_l', 'Inline skates, crossover left', C, 'rollerblades roller skates turn bend corner', 1.3, BLADES, [], crossing, { speed: 7 });
twin('blade_cross_r', 'Inline skates, crossover right', 'blade_cross_l');
loop('blade_back', 'Inline skates, skate backwards', C, 'rollerblades roller skates reverse', 1.5, P(BLADES, { nyaw: 62 }), [], both(stride({ out: 0.24, back: 0.14, low: 0.2, lean: 18, arm: 10, dir: -1 }), p => { p['l.aa'] = p['r.aa'] = 34; p.syaw += 16; }), { speed: 4.5, dir: 180 });
act('blade_brake', 'Inline skates, heel brake', C, 'rollerblades roller skates stop', 1.5, BLADES, [[0, { rz: 0 }], [0.24, { 'r.fz': 0.34, 'l.fz': -0.1, 'r.fp': -14, hy: BLADE - 0.24, sp: 18, 'b.af': 46, 'b.aa': 22, 'b.el': 20, rz: 1.3 }], [0.66, { hy: BLADE - 0.28, rz: 2.5 }], [0.78, { 'r.fp': 0, 'r.fz': 0.1, rz: 2.6 }], [1, { rz: 2.6 }]]);
const LEAP: [number, Pose][] = [[0, { ry: 0 }], [0.22, { hy: BLADE - 0.4, sp: 30, 'b.af': -26, ry: 0 }], [0.36, { hy: BLADE - 0.02, sp: 4, 'b.af': 40, 'b.aa': 60, ry: 0.06 }], [0.52, { hy: BLADE - 0.16, ry: 0.58, 'b.fy': 0.16, 'l.fz': 0.06, 'r.fz': -0.1, sp: 18 }], [0.72, { hy: BLADE - 0.08, ry: 0, 'b.fy': 0 }], [0.81, { hy: BLADE - 0.36, sp: 28, 'b.af': 24, 'b.aa': 46 }]];
act('blade_jump', 'Inline skates, jump', C, 'rollerblades roller skates trick air', 1.1, BLADES, LEAP, null, { speed: 6 });
act('blade_spin', 'Inline skates, 360 jump', C, 'rollerblades roller skates trick spin turn air', 1.2, BLADES, LEAP.map(([t, q]) => [t, t === 0.52 ? { ...q, ry: 0.66, 'b.aa': 18, 'b.af': 34, 'b.el': 84, nyaw: 26 } : q]), (p, _t, u) => { p.wyaw = 360 * smooth(0.3, 0.76, u); }, { speed: 6 });
loop('blade_grind', 'Inline skates, grind rail', C, 'rollerblades roller skates trick slide', 1.2, P(BLADES, { wyaw: -90, ry: RAIL, hy: BLADE - 0.28, 'b.gd': 0.04, 'b.fx': 0.2, 'b.fz': -0.06, 'b.kn': 12, syaw: 24, nyaw: 56, sp: 18, 'b.aa': 60, 'b.el': 18 }), [], (p, _t, u) => { inc(p, 'wtilt', 2 * sin(u)); inc(p, 'l.aa', 14 * sin(u)); inc(p, 'r.aa', -14 * sin(u)); inc(p, 'sr', 3 * sin(u)); }, { speed: 5 });
trans('blade_fall', 'Inline skates, fall', C, 'rollerblades roller skates trip accident', 1.7, P(BLADES, { rz: 0, gnd: 0 }), [[0.16, { sp: 34, hp: 20, 'r.fz': -0.5, 'r.fy': 0.16, 'b.af': 60, 'b.aa': 50, rz: 0.7, np: -20 }], [0.38, { hy: -0.45, hp: 50, sp: 22, 'b.fk': 1, 'b.lf': 34, 'b.kb': 84, 'b.fp': 40, gnd: 0.7, 'b.af': 112, 'b.aa': 24, 'b.el': 40, rz: 1.4, hl: 0.2 }], [0.54, { hp: 84, sp: 0, gnd: 1, 'b.lf': 4, 'b.kb': 34, 'b.af': 140, rz: 1.8, np: -34, 'b.gd': 0 }]], P(PRONE, { rz: 2, 'b.af': 140, 'b.aa': 20, 'b.el': 50 }));

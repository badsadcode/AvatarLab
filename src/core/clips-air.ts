/** Off the ground: ropes, jetpack, wingsuit, web swinging and flying like a superhero. What the body hangs from or flies with is in props-air.ts. */
import { Euler, Quaternion, Vector3 } from 'three';
import { evalClip, P, type ClipFn, type Pose } from './anim';
import { act, add, AIR, both, CLIP, cos, inc, loop, RAD, sin, STAND, trans, undo } from './clipkit';
import { lerp, smooth } from './rng';

const T = 'Traversal', F = 'Flight', W = 'Powers';
const SIDES = [['l', 0], ['r', 0.5]] as const;
/** the pose of a clip at a moment, without the distance covered: where the next clip takes over */
const still = (id: string, u = 0): Pose => { const p = evalClip(CLIP[id], u * CLIP[id].dur); delete p.rx; delete p.ry; delete p.rz; return p; };

/**
 * Hips of a flying body. The hips channels turn yaw first, then pitch, then roll, so a body lying flat in the air cannot bank with `hr` alone.
 * `pitch` = nose down (90 = flat on the belly), `bank` = left side down, about the direction of flight; `spin` = about the body's own long axis.
 */
export function flying(p: Pose, pitch: number, bank = 0, spin = 0) {
  const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1), turn = (a: Vector3, d: number) => new Quaternion().setFromAxisAngle(a, d * RAD);
  const e = new Euler().setFromQuaternion(turn(Z, -bank).multiply(turn(X, pitch)).multiply(turn(Y, spin)), 'YXZ'); p.hyaw = e.y / RAD; p.hp = e.x / RAD; p.hr = -e.z / RAD;
}

// ---- ropes ----------------------------------------------------------------------------------
// both hands on one line in front of the chest, the rope running down between the knees and clamped by the feet
export const ON_ROPE: Pose = P({ hy: 0, 'b.ik': 1, 'b.cl': 0 /* there is only one rope, a wide chest has to reach around itself */, 'b.x': 0.015, 'l.y': 0.8, 'r.y': 0.48, 'b.z': 0.34, 'b.ho': 1, 'b.br': 0, 'b.bp': 0, 'b.eh': 36, 'b.c': 0.92, 'b.fk': 0, 'b.fa': 1, 'b.fx': -0.055, 'b.fy': 0.3, 'b.fz': 0.19, 'b.fp': 24, 'b.fyaw': 4, 'b.kn': 38, sp: 2, np: -20, hl: 0.6 });
/** hand over hand with constant speed; the legs tuck up, clamp the rope and push, once per pair of hands */
const HAND_OVER_HAND: ClipFn = (p, _t, u) => {
  for (const [s, o] of SIDES) { const h = (u + o) % 1, up = h < 0.62 ? 0 : (h - 0.62) / 0.38, k = up ? smooth(0, 1, up) : 1 - h / 0.62, off = Math.sin(Math.PI * up); p[s + '.y'] = 0.24 + 0.56 * k; p[s + '.x'] = 0.015 + 0.09 * off; p[s + '.z'] = 0.34 + 0.02 * off; p[s + '.c'] = 0.92 - 0.6 * off; }
  const f = (u + 0.12) % 1, up = f < 0.64 ? 0 : (f - 0.64) / 0.36, k = up ? smooth(0, 1, up) : 1 - f / 0.64, off = Math.sin(Math.PI * up);
  for (const s of ['l', 'r']) { p[s + '.fy'] = 0.12 + 0.43 * k; p[s + '.fz'] = 0.19 - 0.04 * off + 0.05 * k; p[s + '.fx'] = -0.055 + 0.05 * off; p[s + '.kn'] = 34 + 16 * k; p[s + '.fp'] = 26 - 14 * k; }
  p.sr = 5 * sin(u + 0.1); p.hr = -3 * sin(u + 0.1); p.sp = 2 + 9 * k; p.np = -24; p.nyaw = 7 * sin(u);
};
loop('rope_climb_up', 'Climb rope, up', T, 'hand over hand ascend', 1.7, ON_ROPE, [], HAND_OVER_HAND, { rise: 0.67 / 1.7 });
undo('rope_climb_down', 'Climb rope, down', 'rope_climb_up', 'hand under hand descend');
const DANGLE: ClipFn = (p, _t, u) => { inc(p, 'hr', 3 * sin(u)); inc(p, 'sr', -2 * sin(u)); inc(p, 'nyaw', 24 * sin(u + 0.1)); inc(p, 'sp', 1.5 * cos(u * 2)); };
loop('rope_hang', 'Hold on to rope', T, 'hang climb idle rest', 3.4, ON_ROPE, [], DANGLE);
loop('rope_slide', 'Slide down rope', T, 'fast rope descend fireman pole', 0.9, P(ON_ROPE, { 'l.y': 0.5, 'r.y': 0.24, 'b.c': 0.7, 'b.fy': 0.16, 'b.fz': 0.2, 'b.fp': 6, 'b.kn': 44, np: 12, sp: 8, hl: 0.4 }), [], (p, _t, u) => { inc(p, 'hr', 2.5 * sin(u)); inc(p, 'sr', -2 * sin(u)); inc(p, 'l.y', 0.012 * sin(u * 3)); inc(p, 'r.y', 0.012 * cos(u * 3)); inc(p, 'l.fy', 0.012 * sin(u * 2)); inc(p, 'r.fy', 0.012 * sin(u * 2)); }, { rise: -2.6 });
trans('rope_grab', 'Jump and grab rope', T, 'climb start mount', 0.95, STAND, [[0.26, { hy: -0.26, sp: 20, hp: 8, np: -28, 'b.af': -30, 'b.fk': 0, 'b.ik': 0, ry: 0 }], [0.44, { hy: 0, sp: -2, hp: 0, 'b.fp': 42, 'b.fy': 0, 'b.fa': 0, 'b.af': 120, 'b.el': 20, 'b.ik': 0.5, ry: 0.02 }], [0.62, { ry: 0.44, 'b.ik': 1, 'l.y': 0.92, 'r.y': 0.62, 'b.x': 0.03, 'b.z': 0.34, 'b.c': 0.3, 'b.fa': 1, 'b.fy': 0.14, 'b.fz': -0.05, 'b.kn': 14, 'b.fp': 30 }], [0.76, { ry: 0.36, 'b.c': 0.92, 'b.fy': 0.42, 'b.fz': 0.1, 'b.kn': 46, sp: 8 }]], P(ON_ROPE, { ry: 0.4 }));
trans('rope_let_go', 'Let go of rope', T, 'drop land dismount', 0.95, ON_ROPE, [[0, { ry: 0.4 }], [0.2, { 'b.c': 0.1, 'b.x': 0.16, 'b.z': 0.4, 'l.y': 0.62, 'r.y': 0.48, ry: 0.36, np: 14, 'b.fy': 0.2, 'b.fx': 0.02, 'b.kn': 14 }], [0.42, { 'b.ik': 0, 'b.af': 34, 'b.aa': 40, 'b.el': 30, ry: 0, 'b.fa': 0, 'b.fy': 0, 'b.fz': 0, 'b.fp': 16, hy: -0.06 }], [0.62, { hy: -0.34, sp: 28, hp: 14, 'b.fp': 0, 'b.kn': 10, 'b.af': 22, 'b.aa': 26, np: 0 }]], P(STAND, { ry: 0 }));

/** a pendulum: the body hangs from a point `R` leg lengths above the hips and swings `A` degrees to either side */
export const SWING = { R: 3.3, A: 34 };
const swung = (p: Pose, a: number) => { p.rz = SWING.R * Math.sin(a * RAD); p.ry = SWING.R * (1 - Math.cos(a * RAD)); p.hp = -a; };
const SWINGER: Pose = P(ON_ROPE, { 'l.y': 0.86, 'r.y': 0.6, 'b.z': 0.24, 'b.os': 1, 'b.fk': 1, 'b.lf': 26, 'b.kb': 44, 'b.fp': 34, 'b.la': 2, hl: 0.55, np: -4 });
// legs thrown forward on the way out, folded back on the way home: that is what keeps a swing going
loop('rope_swing', 'Swing on rope', T, 'pendulum vine jungle tarzan', 3, SWINGER, [], (p, _t, u) => { const v = cos(u), a = sin(u); swung(p, SWING.A * a); for (const s of ['l', 'r']) { p[s + '.lf'] = 30 + 34 * smooth(-0.4, 1, v) + 12 * a; p[s + '.kb'] = 26 + 58 * smooth(-0.2, 1, -v); } p['r.lf'] -= 10; p['r.kb'] += 12; p.sp = 4 + 9 * a; });
trans('rope_swing_start', 'Run onto rope', T, 'swing jump grab vine', 0.9, P(STAND, { sp: 10 }), [[0, { rz: -1.75, ry: 0.55 }], [0.24, { hy: -0.16, sp: 20, 'l.fz': 0.18, 'r.fz': -0.34, 'r.fp': 40, 'b.fk': 0, 'b.ik': 0.3, 'b.af': 70, rz: -1.75, ry: 0.55 }], [0.52, { hy: 0, 'b.ik': 1, 'l.y': 0.86, 'r.y': 0.6, 'b.x': 0.03, 'b.c': 0.4, 'b.fk': 1, 'l.lf': 50, 'l.kb': 60, 'r.lf': -10, 'r.kb': 40, hp: 26, rz: -1.55, ry: 0.42 }], [0.7, { 'b.c': 0.92, hp: 22, rz: -1.2, ry: 0.24 }]], (() => { const p = { ...still('rope_swing', 0) }; p.rz = 0; p.ry = 0; return p; })());
trans('rope_swing_jump', 'Jump off swinging rope', T, 'release leap vine', 0.8, still('rope_swing', 0.25), [[0, { rz: 0, ry: 0 }], [0.22, { 'b.lf': 78, 'b.kb': 40, sp: 16, rz: 0.3, ry: 0.16 }], [0.42, { 'b.c': 0.05, 'b.y': 0.7, 'b.z': 0.5, 'b.x': 0.3, hp: -14, rz: 0.95, ry: 0.34 }], [0.7, { 'b.ik': 0, 'b.af': 70, 'b.aa': 58, 'b.lf': 48, 'b.kb': 50, hp: 4, rz: 1.75, ry: 0.36 }]], P(AIR, { rz: 2.4, ry: 0.2 }));
// a grappling hook, spun beside the shoulder and let fly; the left hand keeps the coil
const HOOK: Pose = P(STAND, { hyaw: -24, nyaw: 22, sp: 2, 'l.fz': 0.18, 'r.fz': -0.2, 'r.fyaw': 34, hy: -0.03, 'b.ik': 1, 'l.x': 0.3, 'l.y': -0.5, 'l.z': 0.46, 'l.c': 0.85, 'l.eh': 24, 'r.x': 0.34, 'r.y': 0.84, 'r.z': 0.1, 'r.c': 0.85, 'r.eh': 60, np: -14 });
loop('rope_twirl', 'Spin rope and hook', T, 'lasso grappling grapple swing lariat', 0.75, HOOK, [], (p, _t, u) => { inc(p, 'r.x', 0.07 * sin(u)); inc(p, 'r.z', 0.07 * cos(u)); inc(p, 'syaw', 3 * sin(u)); inc(p, 'sr', 2 * cos(u)); inc(p, 'hx', 0.008 * sin(u)); });
act('rope_throw', 'Throw rope and hook', T, 'lasso grappling grapple lariat cast', 1.5, HOOK, [[0.2, { syaw: -26, 'r.x': 0.5, 'r.y': 0.7, 'r.z': -0.3, sp: -8, hz: -0.05 }], [0.36, { syaw: 24, 'r.x': 0.16, 'r.y': 0.62, 'r.z': 0.68, sp: 14, hz: 0.09, 'r.fp': 26, 'r.c': 0.1, np: -30 }], [0.52, { 'r.y': 0.4, 'r.z': 0.8 }], [0.8, { 'r.x': 0.1, 'r.y': 0, 'r.z': 0.62, 'r.c': 0.85, syaw: 6, sp: 4, hz: 0, 'r.fp': 0 }]]);

// ---- jetpack --------------------------------------------------------------------------------
// the fists rest on two control sticks that belong to the pack, so they never leave their place in front of the hips
export const STICKS: Pose = P({ 'b.ik': 1, 'b.os': 1, 'b.ho': 1, 'b.x': 0.5, 'b.y': -0.52, 'b.z': 0.42, 'b.br': 0, 'b.bp': 12, 'b.eh': 14, 'b.c': 0.92, 'b.cl': 1 });
/** where the hands are headed while `ik` fades in or out, so they take the short way to the sticks */
const REACH: Pose = { 'b.x': 0.5, 'b.y': -0.52, 'b.z': 0.42 };
const JET: Pose = P(STICKS, { hy: 0.12, 'b.fk': 1, 'b.lf': 14, 'b.kb': 26, 'b.fp': 42, 'b.la': 5, sp: 4, np: 4, hl: 0.8 });
const LEGS_DRIFT = (a = 1): ClipFn => (p, _t, u) => { for (const [s, o] of SIDES) { inc(p, s + '.lf', 6 * a * sin(u + o)); inc(p, s + '.kb', 7 * a * sin(u + o + 0.2)); } };
const THRUST: ClipFn = (p, t) => { const k = Math.sin(t * 2 * Math.PI * 10); inc(p, 'hy', 0.0025 * k); inc(p, 'sr', 0.25 * k); };
loop('jet_hover', 'Jetpack, hover', F, 'jet pack float idle rocket', 3, JET, [], both((p, _t, u) => { inc(p, 'hy', 0.045 * sin(u)); inc(p, 'hx', 0.03 * cos(u)); inc(p, 'hr', 3 * cos(u)); inc(p, 'hp', 3 * sin(u + 0.2)); inc(p, 'sp', -2 * sin(u)); }, LEGS_DRIFT()));
loop('jet_forward', 'Jetpack, fly forward', F, 'jet pack rocket cruise', 2, P(JET, { hp: 34, np: -12, 'l.lf': 12, 'r.lf': -6, 'l.kb': 38, 'r.kb': 30 }), [], both((p, _t, u) => { inc(p, 'hy', 0.025 * sin(u)); inc(p, 'hr', 2 * cos(u)); }, LEGS_DRIFT(0.7)), { speed: 5 });
loop('jet_fast', 'Jetpack, full thrust', F, 'jet pack rocket boost speed', 1.2, P(JET, { hp: 70, sp: 2, np: -44, hl: 0, 'l.lf': 6, 'r.lf': -2, 'l.kb': 12, 'r.kb': 20, 'b.fp': 56, 'b.la': 3 }), [], both(THRUST, (p, _t, u) => { inc(p, 'hy', 0.015 * sin(u)); inc(p, 'sr', 1.5 * cos(u)); }, LEGS_DRIFT(0.4)), { speed: 14 });
loop('jet_back', 'Jetpack, fly backwards', F, 'jet pack rocket brake', 2, P(JET, { hp: -24, sp: 14, 'b.lf': 34, 'b.kb': 30 }), [], both((p, _t, u) => inc(p, 'hy', 0.025 * sin(u)), LEGS_DRIFT(0.8)), { speed: 2.6, dir: 180 });
for (const [s, k] of [['l', 1], ['r', -1]] as const) loop('jet_' + s, `Jetpack, fly ${s === 'l' ? 'left' : 'right'}`, F, 'jet pack rocket strafe sideways', 2, P(JET, { hr: 22 * k, sr: -8 * k, nr: -4 * k, [`${s}.lf`]: 26, [`${s}.kb`]: 44 }), [], both((p, _t, u) => inc(p, 'hy', 0.025 * sin(u)), LEGS_DRIFT(0.8)), { speed: 3, dir: 90 * k });
loop('jet_up', 'Jetpack, climb', F, 'jet pack rocket ascend rise', 1.2, P(JET, { hy: 0.1, sp: -3, np: -20, 'b.lf': 2, 'b.kb': 8, 'b.fp': 60, 'b.la': 2 }), [], both(THRUST, LEGS_DRIFT(0.5)), { rise: 4 });
trans('jet_takeoff', 'Jetpack, take off', F, 'jet pack rocket launch start', 1.6, P(STAND, REACH), [[0, { ry: 0 }], [0.22, { ...STICKS, 'b.fk': 0, np: 8 }], [0.4, { hy: -0.24, sp: 18, hp: 8, 'b.kn': 8, 'b.fk': 0, ry: 0 }], [0.54, { hy: 0, sp: -2, hp: 0, 'b.fp': 46, 'b.kn': 0, 'b.fk': 0, ry: 0, np: -14 }], [0.68, { ry: 0.4, 'b.fk': 1, 'b.lf': 2, 'b.kb': 10, 'b.fp': 58 }]], P(JET, { ry: 1.5 }));
trans('jet_land', 'Jetpack, land', F, 'jet pack rocket touch down', 1.5, JET, [[0, { ry: 1.5 }], [0.3, { ry: 0.6, hp: -8, 'b.lf': 26, 'b.kb': 30, np: 18 }], [0.52, { ry: 0, hy: -0.03, 'b.fk': 0, 'b.fp': 18, 'b.fz': 0.04, hp: 0 }], [0.68, { hy: -0.26, sp: 20, hp: 9, 'b.fp': 0, 'b.kn': 8, np: 4, ...STICKS }], [0.84, { hy: -0.05, sp: 5, hp: 2 }]], P(STAND, REACH, { ry: 0 }));

// ---- skydiving and wingsuit -----------------------------------------------------------------
loop('skydive', 'Skydive, belly down', F, 'free fall parachute air', 1.6, { hl: 0, np: -48, sp: -16, 'b.fk': 1, 'l.lf': -12, 'r.lf': -12, 'b.la': 20, 'b.kb': 48, 'b.fp': 40, 'b.aa': 84, 'b.af': 0, 'b.el': 62, 'b.at': -84, 'b.c': 0.1 } as Pose, [], (p, _t, u) => { flying(p, 84 + 2 * sin(u), 4 * cos(u)); for (const [s, o] of SIDES) { inc(p, s + '.aa', 5 * sin(u + o)); inc(p, s + '.el', 4 * sin(u * 3 + o)); inc(p, s + '.kb', 7 * sin(u * 2 + o)); } });
// arms and legs hold the cloth tight and do not move against the body; steering is done with the whole of it
export const WINGS: Pose = P({ hy: 0.14, hl: 0, np: -44, sp: -5, 'b.fk': 1, 'b.lf': -3, 'b.la': 19, 'b.kb': 4, 'b.fp': 58, 'b.aa': 68, 'b.af': 0, 'b.el': 5, 'b.at': 0, 'b.c': 0.25 }), TUCKED: Pose = P(WINGS, { 'b.aa': 30, 'b.la': 9, np: -30 });
const RUSH: ClipFn = (p, t) => { inc(p, 'sr', 0.5 * Math.sin(t * 2 * Math.PI * 5)); inc(p, 'hy', 0.004 * Math.sin(t * 2 * Math.PI * 5)); };
const glide = (id: string, label: string, tags: string, pose: Pose, pitch: number, bank: number, x: { speed: number; rise: number }, look = 0) => loop(id, label, F, 'wingsuit wing suit glide squirrel ' + tags, 2, P(pose, { nyaw: 0 }), [], both((p, _t, u) => { flying(p, pitch + 2 * sin(u), bank + 2.5 * cos(u)); inc(p, 'hy', 0.02 * sin(u)); p.nyaw = look; }, RUSH), x);
glide('wing_glide', 'Wingsuit, glide', 'cruise', WINGS, 78, 0, { speed: 14, rise: -4 });
glide('wing_turn_l', 'Wingsuit, bank left', 'turn steer', WINGS, 76, 38, { speed: 14, rise: -5 }, 22);
glide('wing_turn_r', 'Wingsuit, bank right', 'turn steer', WINGS, 76, -38, { speed: 14, rise: -5 }, -22);
glide('wing_dive', 'Wingsuit, dive', 'fast steep', TUCKED, 122, 0, { speed: 14, rise: -14 });
glide('wing_climb', 'Wingsuit, pull up', 'flare brake slow', WINGS, 48, 0, { speed: 9, rise: 2 });
glide('wing_boost', 'Wingsuit with jets, boost', 'jetpack rocket thrust just jet', WINGS, 72, 0, { speed: 20, rise: 2 });
const lying = (p: Pose, pitch: number): Pose => { const q = { ...p }; flying(q, pitch); return q; };
trans('wing_open', 'Wingsuit, spread wings', F, 'wingsuit wing suit deploy open', 0.8, lying(P(TUCKED, { 'b.aa': 14, 'b.la': 3 }), 104), [[0.3, { 'b.aa': 12, 'b.la': 2, hp: 106 }], [0.62, { 'b.la': 21, 'b.aa': 72, hp: 64, sp: -12 }]], lying(WINGS, 78));
act('wing_roll', 'Wingsuit, barrel roll', F, 'wingsuit wing suit trick spin', 1.1, WINGS, [], (p, _t, u) => { flying(p, 78, 360 * smooth(0, 1, u)); inc(p, 'hy', 0.4 * Math.sin(Math.PI * u) ** 2); /* the lower arm needs the room */ }, { speed: 14 });
trans('wing_land', 'Wingsuit, flare and land', F, 'wingsuit wing suit touch down run', 1.6, lying(WINGS, 60), [[0, { ry: 1.7, rz: 0 }], [0.3, { hp: 18, sp: 4, np: -4, ry: 0.85, rz: 2, 'b.lf': 34, 'b.kb': 30, 'b.aa': 72 }], [0.46, { ry: 0, rz: 3.0, hp: -6, sp: 6, 'b.fk': 0, 'l.fz': 0.3, 'r.fz': -0.02, 'l.fp': -10, 'b.fp': 0, 'b.aa': 64, hy: -0.05, np: 6 }], [0.62, { hy: -0.28, hp: 12, sp: 22, 'l.fz': 0.2, 'r.fz': -0.26, 'r.fp': 26, 'b.aa': 44, rz: 3.5 }], [0.82, { hy: -0.08, hp: 3, sp: 8, 'r.fz': 0.0, 'r.fp': 0, 'r.fy': 0, rz: 3.9 }]], P(STAND, { ry: 0, rz: 4.05 }));

// ---- flying like a superhero ----------------------------------------------------------------
// aimed at a point out of reach, so the arm is straight whatever its length
const FIST: Pose = { 'r.ik': 1, 'r.os': 1, 'r.x': 0.36, 'r.y': 1.5, 'r.z': 0.3, 'r.ho': 1, 'r.bp': -90, 'r.br': 70, 'r.c': 1, 'r.eh': 30, 'r.cl': 0 };
const HERO: Pose = P({ hl: 0, np: -52, sp: -8, 'b.fk': 1, 'b.fp': 62, 'b.la': 1, 'l.lf': 0, 'l.kb': 4, 'r.lf': 10, 'r.kb': 34, 'l.aa': 8, 'l.af': -8, 'l.el': 10, 'l.at': 10, 'l.c': 0.9 }, FIST);
const BOTH: Pose = P(HERO, { 'b.ik': 1, 'b.os': 1, 'b.x': 0.34, 'b.y': 1.5, 'b.z': 0.3, 'b.ho': 1, 'b.bp': -90, 'b.br': 70, 'b.c': 1, 'b.eh': 30, 'b.cl': 0, 'b.lf': 0, 'b.kb': 3 });
const HOVER: Pose = P({ hy: 0.12, 'b.fk': 1, 'l.lf': 2, 'l.kb': 8, 'r.lf': 20, 'r.kb': 44, 'b.fp': 52, 'b.la': 2, 'b.aa': 20, 'b.af': 4, 'b.el': 24, 'b.at': 10, 'b.c': 0.4, sp: -5, np: 4, hl: 0.9 });
loop('hero_hover', 'Hero flight, hover', F, 'superhero fly float idle super', 3.6, HOVER, [], both((p, _t, u) => { inc(p, 'hy', 0.04 * sin(u)); inc(p, 'hp', 1.5 * cos(u)); inc(p, 'sp', -1.2 * sin(u * 2)); inc(p, 'l.aa', 3 * sin(u)); inc(p, 'r.aa', 3 * sin(u)); }, LEGS_DRIFT(0.4)));
loop('hero_hover_proud', 'Hero flight, hover, fists on hips', F, 'superhero fly float idle super pose', 3.6, P(HOVER, { 'l.lf': 0, 'l.kb': 4, 'r.lf': 2, 'r.kb': 6, 'b.la': 4, 'b.ik': 1, 'b.cl': 0, 'b.x': 0.44, 'b.y': -0.86, 'b.z': 0.06, 'b.eh': 82, 'b.fo': 30, 'b.wf': 24, 'b.c': 0.9, sp: -8, np: -4 }), [], (p, _t, u) => { inc(p, 'hy', 0.04 * sin(u)); inc(p, 'nyaw', 16 * sin(u)); inc(p, 'sp', -1.2 * sin(u * 2)); });
const soar = (id: string, label: string, tags: string, pose: Pose, pitch: number, bank: number, dur: number, x: { speed: number; rise?: number }, look = 0) => loop(id, label, F, 'superhero fly super ' + tags, dur, P(pose, { nyaw: look }), [], both((p, _t, u) => { flying(p, pitch + 1.5 * sin(u), bank + 2 * cos(u)); inc(p, 'hy', 0.015 * sin(u)); }, LEGS_DRIFT(0.35)), x);
soar('hero_fly_slow', 'Hero flight, cruise', 'slow glide', P(HERO, { 'r.ik': 0, 'r.ho': 0, 'r.os': 0, 'b.aa': 15, 'b.af': -12, 'b.el': 12, 'b.c': 0.4, np: -40, 'r.kb': 26 }), 62, 0, 2.4, { speed: 6 });
soar('hero_fly', 'Hero flight, one fist forward', 'fast', HERO, 82, 0, 1.6, { speed: 18 });
soar('hero_fly_fast', 'Hero flight, both fists forward', 'faster supersonic', BOTH, 86, 0, 1.2, { speed: 34 });
soar('hero_turn_l', 'Hero flight, bank left', 'turn steer', P(HERO, { sr: 0 }), 80, 42, 1.6, { speed: 18 }, 20);
soar('hero_turn_r', 'Hero flight, bank right', 'turn steer', P(HERO, { sr: 0 }), 80, -42, 1.6, { speed: 18 }, -20);
soar('hero_rise', 'Hero flight, straight up', 'ascend climb sky', P(HERO, { np: -18 }), 8, 0, 1.4, { speed: 0, rise: 16 });
soar('hero_dive', 'Hero flight, dive', 'down steep attack', BOTH, 138, 0, 1.2, { speed: 14, rise: -16 });
act('hero_roll', 'Hero flight, barrel roll', F, 'superhero fly super spin dodge', 0.9, HERO, [], (p, _t, u) => flying(p, 82, 0, 360 * smooth(0, 1, u)), { speed: 18 });
trans('hero_takeoff', 'Hero flight, take off', F, 'superhero fly super launch jump', 1.3, STAND, [[0, { ry: 0 }], [0.38, { hy: -0.5, sp: 34, hp: 16, np: -34, 'l.fz': 0.16, 'r.fz': -0.2, 'r.fp': 34, 'b.fk': 0, 'r.ik': 1, 'r.x': 0.4, 'r.y': -0.6, 'r.z': 0.36, 'r.ho': 0, 'l.af': 34, 'b.el': 40, 'b.aa': 22, 'b.c': 1, ry: 0 }], [0.46, { hy: -0.47, 'r.y': -0.1, 'r.z': 0.8 }], [0.58, { hy: 0, sp: -2, hp: 0, 'l.fz': 0, 'r.fz': 0, 'b.fp': 50, ...FIST, np: -34, ry: 0, 'b.fk': 0 }], [0.72, { 'b.fk': 1, 'l.lf': 0, 'l.kb': 4, 'r.lf': 12, 'r.kb': 40, ry: 1.4, 'l.aa': 10, 'l.af': -6, 'l.el': 8 }]], lying(P(HERO, { np: -18, ry: 5 }), 8));
trans('hero_stop', 'Hero flight, stop and hover', F, 'superhero fly super brake', 1, lying(HERO, 82), [[0, { rz: 0 }], [0.4, { hp: 10, np: -10, 'r.ik': 0.3, 'r.y': 0.6, 'r.z': 0.5, 'b.lf': 40, 'b.kb': 50, sp: 6, rz: 1.6 }], [0.66, { hp: -14, 'r.ik': 0, 'b.aa': 34, 'b.lf': 30, 'b.kb': 40, sp: 8, rz: 2.3 }]], P(HOVER, { rz: 2.5 }));
trans('hero_land', 'Hero flight, soft landing', F, 'superhero fly super touch down', 1.3, HOVER, [[0, { ry: 1.3 }], [0.5, { ry: 0.04, 'b.aa': 32, 'r.lf': 28, 'r.kb': 36, 'l.lf': 6, 'l.kb': 6 }], [0.6, { ry: 0, 'b.fk': 0, hy: -0.03, 'l.fz': 0.1, 'r.fz': -0.1, 'l.fp': 14, 'r.fp': 30, 'r.fy': 0.02 }], [0.76, { hy: -0.13, sp: 9, 'b.fp': 0, 'r.fy': 0, 'r.fp': 10, 'b.aa': 20 }]], P(STAND, { ry: 0 }));
// down on one knee with a fist in the ground: bad for the knees, but everybody does it
const LANDED: Pose = P(STAND, { hy: -0.58, hp: 28, sp: 42, np: 12, hl: 0.3, 'l.fz': 0.34, 'l.fx': 0.14, 'l.fyaw': 24, 'l.kn': 18, 'r.fk': 1, 'r.lf': 2, 'r.kb': 104, 'r.la': 10, 'r.fp': -24, 'r.toe': 40, 'r.ik': 1, 'r.rs': 1, 'r.x': 0.12, 'r.y': 0.05, 'r.z': 0.82, 'r.ho': 1, 'r.bp': 90, 'r.br': 0, 'r.c': 1, 'r.eh': 34, 'l.af': -46, 'l.aa': 44, 'l.el': 16, 'l.c': 0.9 });
act('hero_land_fist', 'Hero landing, fist down', F, 'superhero super impact kneel three point', 2.6, STAND, [[0, { ...P(BOTH), ...P(AIR), 'b.ik': 0, 'b.ho': 0, 'b.os': 0, np: 20, ry: 2.6, 'r.af': 130, 'r.el': 40, 'b.c': 1 }], [0.13, { ry: 0, 'b.fk': 0, hy: -0.1, 'b.fp': 14 }], [0.19, { ...LANDED, hl: 0.3, ry: 0 }], [0.55, { hy: -0.57, np: 14 }], [0.7, { np: -22, hl: 0.8 }], [0.86, { hy: -0.3, hp: 12, sp: 18, 'r.ik': 0, 'r.rs': 0, 'r.fk': 0, 'r.fz': -0.2, 'r.fp': 24, 'l.fz': 0.16, np: -4, 'l.af': -8, 'l.aa': 16 }], [1, { ry: 0 }]]);

// ---- web swinging ---------------------------------------------------------------------------
/** the two middle fingers folded onto the palm cannot be told apart from a plain half fist here, so the wrist does the talking */
const SHOOT = (s: 'l' | 'r'): Pose => ({ [s + '.ik']: 1, [s + '.ho']: 1, [s + '.bp']: -24, [s + '.br']: -90, [s + '.c']: 0.45, [s + '.ix']: -0.4, [s + '.eh']: 24 });
/** one swing on each hand per loop. `h` = height won over the arc, in leg lengths */
export const WEB = { arc: 7, h: 1.3, top: 4.6, hold: [0.06, 0.88] as const };
const webAt = (u: number) => { const side: 'l' | 'r' = u % 1 < 0.5 ? 'r' : 'l', k = (u * 2) % 1, a = lerp(40, -44, k); return { side, k, a }; };
const SWINGING: ClipFn = (p, _t, u) => {
  const { side, k, a } = webAt(u), o = side === 'r' ? 'l' : 'r', sg = side === 'r' ? 1 : -1, on = smooth(0, 0.1, k) * (1 - smooth(0.86, 1, k)), dip = Math.sin(Math.PI * k), kick = smooth(0.3, 0.75, k) * (1 - smooth(0.86, 1, k)), fold = smooth(0.7, 1, k) * (1 - 0) + (1 - smooth(0, 0.3, k));
  p.ry = WEB.h * (0.5 + 0.5 * cos(k)); p.hp = lerp(16, a * 0.95, on) + 10 * (1 - on); p.hyaw = 0; p.hr = 7 * sg * dip; p.sr = -6 * sg * dip; p.syaw = 14 * sg * dip; p.sp = lerp(20, -6, smooth(0.05, 0.5, k)) + 18 * smooth(0.55, 1, k); p.nyaw = -8 * sg * dip;
  // the hand on the line is pulled straight, the free one trails and then reaches out for the next shot
  const reach = smooth(0.7, 1, k), carry = 1 - smooth(0, 0.22, k);
  p[side + '.x'] = lerp(0.42, 0.16, on); p[side + '.y'] = lerp(0.55, 1.15, on); p[side + '.z'] = lerp(0.72, 0.24, on); p[side + '.c'] = lerp(0.3, 0.92, on);
  p[o + '.x'] = lerp(lerp(0.66, 0.42, reach), 0.42, carry); p[o + '.y'] = lerp(lerp(-0.42, 0.55, reach), 0.55, carry); p[o + '.z'] = lerp(lerp(-0.3, 0.72, reach), 0.72, carry); p[o + '.c'] = 0.3;
  p[side + '.lf'] = 22 + 58 * kick + 34 * fold * (1 - kick); p[side + '.kb'] = 40 + 60 * fold * (1 - kick) - 18 * kick; p[o + '.lf'] = 2 + 62 * kick + 40 * fold * (1 - kick); p[o + '.kb'] = 58 + 40 * fold * (1 - kick) - 30 * kick;
};
loop('web_swing', 'Web swing', W, 'spider swinging city rope superhero', 2.6, P({ hy: 0.02, hl: 0.75, np: -6, 'b.fk': 1, 'b.fp': 40, 'b.la': 8, 'b.ik': 1, 'b.os': 1, 'b.ho': 0, 'b.eh': 30, 'b.cl': 0 }), [], SWINGING, { speed: (WEB.arc * 2) / 2.6 });
act('web_shoot', 'Shoot web', W, 'spider wrist attack superhero', 0.95, P(STAND, { hy: -0.08, sp: 6, 'l.fz': 0.14, 'r.fz': -0.16, 'r.fp': 8, 'b.kn': 8 }), [[0.24, { syaw: -20, 'r.ik': 1, 'r.x': 0.34, 'r.y': -0.1, 'r.z': 0.3, hy: -0.14, 'r.c': 0.8 }], [0.4, { syaw: 24, ...SHOOT('r'), 'r.x': 0.1, 'r.y': 0.04, 'r.z': 0.96, hz: 0.07, hy: -0.13, 'l.af': -24, 'l.aa': 34, 'l.el': 44 }], [0.68, { 'r.z': 0.94, 'r.y': 0.06 }]]);
trans('web_zip', 'Zip along web', W, 'spider pull dash superhero', 1.15, P(STAND, { hy: -0.05 }), [[0, { rz: 0, ry: 0 }], [0.2, { hy: -0.3, sp: 24, hp: 10, np: -24, ...P(SHOOT('l'), SHOOT('r')), 'b.x': 0.14, 'b.y': 0.3, 'b.z': 0.9, 'b.hs': 0, 'b.fk': 0, rz: 0, ry: 0 }], [0.34, { hy: -0.32, 'b.z': 0.74, 'b.c': 0.92 }], [0.48, { hy: 0, sp: 4, hp: 40, 'b.fp': 48, 'b.fk': 0.6, 'b.lf': 0, 'b.kb': 20, 'b.y': 0.5, 'b.z': 0.8, rz: 0.4, ry: 0.3 }], [0.68, { hp: 72, 'b.fk': 1, 'b.lf': 12, 'b.kb': 34, 'b.y': -0.3, 'b.z': 0.3, 'b.x': 0.42, sp: -8, np: -40, hl: 0.2, rz: 3, ry: 1.3 }]], P(AIR, { hp: 40, np: -26, 'b.lf': 60, 'b.kb': 80, rz: 6, ry: 2 }));
trans('web_flip', 'Let go of web, back flip', W, 'spider release somersault trick superhero', 1.1, { ...still('web_swing', 0.42), rz: 0, ry: 0 }, [[0, { rz: 0, ry: 0 }], [0.2, { 'b.ik': 0.5, 'b.lf': 90, 'b.kb': 60, hp: -70, sp: 24, hl: 0, rz: 0.7, ry: 0.5 }], [0.45, { 'b.ik': 0, 'b.af': 50, 'b.el': 70, 'b.aa': 16, 'b.lf': 112, 'b.kb': 128, sp: 38, np: 14, hp: -190, rz: 1.7, ry: 0.95 }], [0.72, { hp: -318, 'b.lf': 70, 'b.kb': 76, 'b.aa': 60, 'b.el': 30, sp: 16, rz: 2.8, ry: 0.8 }]], P(AIR, { hp: -360, hl: 0.75, rz: 4, ry: 0.2 }));
// upside down on one line: knees out, soles together on the web
loop('web_hang', 'Hang upside down from web', W, 'spider idle inverted superhero', 4, P({ hy: 0.2, hr: 180, hl: 0, sp: 4, np: -8, 'b.fk': 1, 'b.lf': 62, 'b.la': 50, 'b.lt': 34, 'b.kb': 128, 'b.fp': 48, 'b.ik': 1, 'b.os': 1, 'b.ho': 1, 'b.cl': 0, 'l.x': 0, 'l.y': -0.62, 'l.z': 0.36, 'r.x': 0, 'r.y': -0.34, 'r.z': 0.36, 'b.br': 0, 'b.bp': 0, 'b.c': 0.9, 'b.eh': 56 }), [], (p, _t, u) => { inc(p, 'hr', 4 * sin(u)); inc(p, 'nyaw', 16 * sin(u + 0.2)); inc(p, 'hy', 0.02 * cos(u)); });
const PERCH: Pose = P(STAND, { hy: -0.62, hp: 26, sp: 30, np: -14, hl: 0.8, 'b.fx': 0.24, 'b.fz': 0.02, 'b.fp': 30, 'b.fyaw': 44, 'b.kn': 34, 'r.ik': 1, 'r.rs': 1, 'r.x': 0.05, 'r.y': 0.07, 'r.z': 0.7, 'r.ho': 1, 'r.br': 90, 'r.c': 0.15, 'r.eh': 20, 'l.ik': 1, 'l.x': 0.5, 'l.y': -0.4, 'l.z': 0.5, 'l.c': 0.3, 'l.eh': 34 });
loop('web_perch', 'Perch on the edge', W, 'spider crouch idle rooftop superhero', 3.6, PERCH, [[0, { nyaw: 0 }], [0.3, { nyaw: 32, nr: 6 }], [0.55, { nyaw: 26, nr: 4 }], [0.8, { nyaw: -28, nr: -6 }]], (p, _t, u) => { inc(p, 'hy', 0.012 * sin(u * 2)); inc(p, 'sp', 2 * sin(u * 2)); });
act('web_pull', 'Yank with web', W, 'spider grab disarm throw superhero', 1.3, P(STAND, { hy: -0.08, sp: 6, 'l.fz': 0.16, 'r.fz': -0.18, 'b.kn': 8 }), [[0.22, { ...P(SHOOT('l'), SHOOT('r')), 'b.x': 0.12, 'b.y': 0, 'b.z': 0.95, hz: 0.06, sp: 12 }], [0.36, { 'b.c': 0.95, 'b.z': 0.88 }], [0.58, { 'b.y': -0.4, 'b.z': 0.12, 'b.x': 0.42, 'b.eh': 54, syaw: -26, sp: -10, hz: -0.13, hy: -0.2, 'r.fz': -0.26 }], [0.74, { 'b.y': -0.42, 'b.z': 0.16 }]]);
/** flat against the wall on fingertips and toes, opposite hand and foot together */
const SCUTTLE: ClipFn = (p, _t, u) => { for (const [s, o] of SIDES) { const cyc = (f: number) => { const g = f % 1, up = g < 0.6 ? 0 : (g - 0.6) / 0.4; return { k: up ? smooth(0, 1, up) : 1 - g / 0.6, off: Math.sin(Math.PI * up) }; }, h = cyc(u + o), f = cyc(u + o + 0.5); p[s + '.x'] = 0.42 + 0.1 * h.off; p[s + '.y'] = 0.1 + 0.56 * h.k; p[s + '.z'] = 0.42 - 0.1 * h.off; p[s + '.fy'] = 0.16 + 0.42 * f.k; p[s + '.fz'] = 0.3 - 0.08 * f.off; } p.hr = 9 * sin(u); p.sr = -13 * sin(u); p.hx = 0.03 * sin(u); p.nyaw = 8 * sin(u); };
loop('web_wall_up', 'Crawl up wall', W, 'spider climb stick superhero', 0.95, P(CLIP.climb_wall.base, { hy: -0.1, hz: 0.06, 'b.bp': -84, 'b.c': 0.05, 'b.fx': 0.34, 'b.kn': 62, 'b.fyaw': 48, 'b.fp': 40, sp: 8, np: -38 }), [], SCUTTLE, { rise: 0.42 / (0.6 * 0.95) });
undo('web_wall_down', 'Crawl down wall', 'web_wall_up', 'spider climb stick superhero descend');

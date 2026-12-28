/**
 * How the bodies of aliens.ts move where nothing else fits. The beetle, the reaper and the strider walk with the clips of the spider, the needle wing flies like the bat,
 * the rift hound runs like the hound and the stalker creeps like the wendigo: see clips-nightmares.ts.
 */
import { P, type ClipFn, type Pose } from './anim';
import { act, add, both, breathe, gait, inc, loop, sin, STAND, sway, trans, undo } from './clipkit';
import { fore, four, shiver, type Four } from './clips-nightmares';
import { smooth } from './rng';

const C = 'The hive', bump = (a: number, b: number, c: number, d: number, u: number) => smooth(a, b, u) * (1 - smooth(c, d, u));

// ---- worm: a chain that stands in the ground. tk bends it forwards, tw sideways, hy sinks it ---------------------
const W = 'worm monster alien burrow', WORM: Pose = P(STAND, { hl: 0, 'b.fk': 1, jaw: 6 }), DEEP: Pose = P(STAND, { hl: 0, 'b.fk': 1, hy: -3.6, jaw: 0, tk: -14 });
loop('worm_idle', 'Worm: sway', C, W + ' idle', 4, WORM, [], (p, _t, u) => { p.tk = 4 * sin(u * 2); p.tw = 5 * sin(u); p.jaw = 10 + 9 * sin(u * 2 + 0.3); p.ta = 1.3; });
act('worm_strike', 'Worm: strike', C, W + ' attack bite', 1.3, WORM, [[0.34, { tk: -17, jaw: 34, hy: 0.1 }], [0.46, { tk: 15, jaw: 40, hy: 0 }], [0.52, { jaw: 0, tk: 17 }], [0.68, { tk: 13, jaw: 0 }]]);
act('worm_roar', 'Worm: roar', C, W + ' scream threat', 2.4, WORM, [[0.2, { tk: 14, jaw: 0 }], [0.36, { tk: -14, jaw: 42 }], [0.76, { tk: -12, jaw: 38 }]], both(shiver(1.5, u => bump(0.3, 0.38, 0.7, 0.8, u)), (p, _t, u) => { inc(p, 'tw', 6 * bump(0.3, 0.4, 0.7, 0.8, u) * sin(u * 5)); }));
act('worm_spit', 'Worm: spit', C, W + ' attack ranged', 1.4, WORM, [[0.4, { tk: -13, jaw: -4, ta: 0.4 }], [0.5, { tk: 4, jaw: 38 }], [0.62, { tk: 6, jaw: 30 }]]);
act('worm_hit', 'Worm: hit', C, W + ' hurt damage', 0.7, WORM, [[0.22, { tk: -11, tw: 13, jaw: 28 }], [0.55, { tk: -3, tw: 4, jaw: 12 }]]);
trans('worm_burrow', 'Worm: burrow', C, W, 1.8, WORM, [[0.2, { tk: -10, hy: 0.2, jaw: 26 }], [0.4, { tk: 6, hy: -0.4, jaw: 0 }]], DEEP); undo('worm_emerge', 'Worm: burst out of the ground', 'worm_burrow');
add('worm_death', 'Worm: death', C, W + ' die', 2.6, false, WORM, [[0, { tk: 0, tw: 0, jaw: 6, ta: 1.3 }], [0.2, { tk: -16, jaw: 42, ta: 3 }], [0.36, { tw: 12, tk: -8 }], [0.62, { tk: 18, tw: -4, jaw: 24, ta: 1 }], [0.7, { tk: 16.5 }], [1, { tk: 18, tw: -5, jaw: 20, ta: 0 }]]);

// ---- toad ---------------------------------------------------------------------------------------------------------
const T = 'toad frog beast monster alien four legs', TOAD: Pose = P(STAND, { hy: -0.42, hp: 58, sp: 6, hl: 0, np: -56, 'b.fx': 0.26, 'b.fz': -0.05, 'b.fyaw': 28, 'b.kn': 34, 'b.fp': 6, ...fore(0.62, 0.12, 0.95), 'b.by': 22, 'b.eh': 34, jaw: 8 });
const hopper = (id: string, label: string, dur: number, g: Four, q: Pose, back = 0) => add(id, label, C, T + ' locomotion', dur, true, P(TOAD, q), [], both(four(g, { hind: -0.05, fp: 6, up: 0.12, swing: 14 }), (p, _t, u) => { p.ta = 1.6; inc(p, 'nr', back * sin(u)); }), { speed: g.S / (g.duty * dur), dir: 0 });
loop('toad_idle', 'Toad: sit and stare', C, T + ' idle', 4, TOAD, [[0, { nyaw: -5 }], [0.5, { nyaw: 6 }]], both((p, _t, u) => { inc(p, 'hy', 0.02 * sin(u * 2)); inc(p, 'sp', 2.5 * sin(u * 2)); inc(p, 'jaw', 4 * sin(u * 2 + 0.2)); p.ta = 1.8; }));
hopper('toad_walk', 'Toad: waddle', 1.3, { S: 0.42, duty: 0.64, lift: 0.12, at: [0, 0.5, 0.25, 0.75], bounce: 0.015, z: 0.95 }, {}, 4);
hopper('toad_hop', 'Toad: hop', 0.8, { S: 0.5, duty: 0.44, lift: 0.3, at: [0, 0, 0.12, 0.12], bounce: 0.06, flex: 5, z: 0.95 }, {});
act('toad_gulp', 'Toad: gulp', C, T + ' attack bite', 1.2, TOAD, [[0.34, { hy: -0.5, hz: -0.14, sp: 14, np: -52, jaw: 0 }], [0.48, { hy: -0.36, hz: 0.24, sp: -4, np: -62, jaw: 34 }], [0.56, { jaw: 0 }], [0.74, { hz: 0.06, np: -66, jaw: 0 }]]);
act('toad_roar', 'Toad: bellow', C, T + ' threat scream', 2.4, TOAD, [[0.2, { hy: -0.52, sp: 16, np: -46, jaw: 0 }], [0.36, { hy: -0.36, sp: -4, np: -70, jaw: 32 }], [0.76, { jaw: 28 }]], shiver(1.1, u => bump(0.3, 0.38, 0.7, 0.8, u)));
act('toad_hit', 'Toad: hit', C, T + ' hurt damage', 0.7, TOAD, [[0.22, { hy: -0.52, hx: -0.06, hr: -7, np: -40, nyaw: 14, jaw: 24 }], [0.55, { hr: -2, nyaw: 4 }]]);
add('toad_death', 'Toad: flat', C, T + ' die', 1.8, false, TOAD, [[0, { hy: -0.42, hp: 58, np: -56, jaw: 8, hr: 0, 'b.x': 0.62, 'b.fx': 0.26, ta: 1.8 }], [0.2, { hy: -0.36, np: -72, jaw: 32 }], [0.55, { hy: -0.62, hp: 72, np: -56, jaw: 10, 'b.x': 0.86, 'b.fx': 0.42 }], [0.66, { hy: -0.58 }], [1, { hy: -0.62, hp: 74, np: -58, nr: 8, jaw: 14, 'b.x': 0.88, 'b.fx': 0.44, ta: 0 }]]);

// ---- behemoth: knuckles on the ground --------------------------------------------------------------------------------
const M = 'behemoth golem lava beast giant monster alien four legs', BEHEMOTH: Pose = P(STAND, { hy: -0.14, hp: 56, sp: 14, hl: 0, np: -50, 'b.fx': 0.16, 'b.fz': -0.12, 'b.fyaw': 16, 'b.kn': 16, 'b.fp': 4, ...fore(0.52, 0.3, 0.95), 'b.c': 0.3, 'b.eh': 26, 'b.by': 10, jaw: 6 });
const stomp = (id: string, label: string, dur: number, g: Four, q: Pose) => add(id, label, C, M + ' locomotion', dur, true, P(BEHEMOTH, q), [], both(four(g, { hind: -0.12, fp: 4, up: 0.3, swing: 14 }), (p, _t, u) => { inc(p, 'hr', 3 * sin(u)); }), { speed: g.S / (g.duty * dur), dir: 0 });
loop('behemoth_idle', 'Behemoth: smoulder', C, M + ' idle', 4, BEHEMOTH, [[0, { nyaw: -7 }], [0.5, { nyaw: 8, jaw: 12 }]], (p, _t, u) => { inc(p, 'hy', 0.015 * sin(u * 2)); inc(p, 'sp', 2 * sin(u * 2)); inc(p, 'np', -2 * sin(u * 2)); });
stomp('behemoth_walk', 'Behemoth: walk', 1.5, { S: 0.5, duty: 0.66, lift: 0.14, at: [0, 0.5, 0.25, 0.75], bounce: 0.02, z: 0.95 }, {});
stomp('behemoth_charge', 'Behemoth: charge', 0.72, { S: 0.6, duty: 0.4, lift: 0.22, at: [0, 0.12, 0.45, 0.57], bounce: 0.035, flex: 7, z: 0.95 }, { hy: -0.22, np: -34, jaw: 20 });
act('behemoth_slam', 'Behemoth: slam', C, M + ' attack smash ground', 1.8, BEHEMOTH, [[0.34, { hp: 6, sp: -8, np: -14, hy: -0.12, 'b.y': 1.7, 'b.z': 0.7, 'b.x': 0.5, 'b.bp': -30, jaw: 30 }], [0.42, { hp: 4, 'b.y': 1.74 }], [0.54, { hp: 52, sp: 26, np: -48, hy: -0.28, 'b.y': 0.3, 'b.z': 1.15, 'b.x': 0.3, 'b.bp': 0, jaw: 34 }], [0.7, { hy: -0.3 }]]);
act('behemoth_swipe', 'Behemoth: swipe', C, M + ' attack claw', 1.3, BEHEMOTH, [[0.34, { 'r.x': 0.95, 'r.y': 0.8, 'r.z': 0.8, 'r.bp': -20, syaw: -18, sr: 7, jaw: 24 }], [0.5, { 'r.x': -0.2, 'r.y': 0.45, 'r.z': 1.25, syaw: 20, sr: -4 }], [0.64, { 'r.x': -0.1, 'r.y': 0.32, 'r.z': 1.1 }]]);
act('behemoth_roar', 'Behemoth: roar', C, M + ' threat scream', 2.6, BEHEMOTH, [[0.2, { sp: 26, np: -20, hy: -0.24, jaw: 0 }], [0.36, { sp: 4, hp: 38, np: -56, hy: -0.12, jaw: 34 }], [0.78, { jaw: 30 }]], shiver(1.2, u => bump(0.3, 0.38, 0.72, 0.8, u)));
act('behemoth_hit', 'Behemoth: hit', C, M + ' hurt damage', 0.8, BEHEMOTH, [[0.24, { hr: -5, sr: -6, nyaw: 18, np: -30, hy: -0.2, jaw: 20 }], [0.55, { hr: -2, nyaw: 6 }]]);
add('behemoth_death', 'Behemoth: go out', C, M + ' die', 2.6, false, BEHEMOTH, [[0, { hy: -0.14, hp: 56, sp: 14, np: -50, jaw: 6, 'b.x': 0.52, 'b.z': 0.95, 'b.fz': -0.12, 'b.fp': 4, sr: 0 }], [0.18, { sp: 4, np: -58, jaw: 32 }], [0.42, { hy: -0.4, 'b.fz': -0.24, 'b.fp': 30, sp: 28, np: -20 }], [0.66, { hy: -0.6, hp: 62, sp: 22, np: -28, 'b.x': 0.8, 'b.z': 1.0, 'b.fz': -0.4, 'b.fp': 44, jaw: 14 }], [1, { hy: -0.62, hp: 66, sp: 20, np: -24, nr: 8, sr: 5, 'b.x': 0.82, 'b.z': 1.02, 'b.fz': -0.42, 'b.fp': 46, jaw: 18 }]]);

// ---- star: drifts, never lands of its own will ---------------------------------------------------------------------------
const F = 'star floater tentacle monster alien fly', STAR: Pose = P(STAND, { hl: 0, hy: 0.3, 'b.fk': 1, 'b.fp': 40, ta: 1.4 }), bob: ClipFn = (p, _t, u) => { inc(p, 'hy', 0.09 * sin(u)); inc(p, 'hr', 4 * sin(u + 0.25)); };
loop('star_float', 'Star: float', C, F + ' idle', 4, STAR, [], both(bob, (p, _t, u) => { p.tk = 6 * sin(u * 2); }));
add('star_drift', 'Star: drift', C, F + ' locomotion', 2, true, P(STAR, { hp: 20 }), [], both(bob, (p, _t, u) => { p.tk = 16 * Math.max(0, sin(u)) ** 2 - 6; inc(p, 'hp', 7 * sin(u)); }), { speed: 1.4, dir: 0 });
act('star_grab', 'Star: grab', C, F + ' attack tentacle', 1.8, STAR, [[0.3, { hp: -22, hz: -0.2, tk: -14 }], [0.46, { hp: 26, hz: 0.5, tk: 4 }], [0.64, { hp: 14, hz: 0.4, tk: 34 }], [0.78, { hz: 0.1, tk: 30 }]]);
act('star_beam', 'Star: stare', C, F + ' attack magic ranged', 2.4, STAR, [[0.26, { hp: 12, tk: 24, hy: 0.26 }], [0.36, { hp: -8, tk: -16, hy: 0.42, ta: 3 }], [0.76, { hp: -6, tk: -14 }]], shiver(0.5));
act('star_hit', 'Star: hit', C, F + ' hurt damage', 0.8, STAR, [[0.24, { hp: -20, hr: 16, hz: -0.25, tk: 22 }], [0.55, { hp: 6, hr: -5, tk: 6 }]]);
add('star_death', 'Star: fall', C, F + ' die', 2.2, false, STAR, [[0, { hy: 0.3, hp: 0, hr: 0, tk: 0, ta: 1.4 }], [0.18, { hy: 0.46, hp: -14, tk: -16, ta: 3 }], [0.56, { hy: -0.3, hp: -60, hr: 8, tk: 8 }], [0.68, { hy: -0.59, hp: -88, tk: -8 }], [0.76, { hy: -0.53 }], [1, { hy: -0.59, hp: -90, hr: 6, tk: 2, ta: 0.1 }]]);

// ---- pods: they do not walk. That is the good news ---------------------------------------------------------------------------
const N = 'pod nest egg plant alien', POD: Pose = P(STAND, { hl: 0, ta: 1 });
loop('pod_idle', 'Pods: pulse', C, N + ' idle', 3, POD, [], (p, _t, u) => { const k = sin(u * 2); inc(p, 'sp', 1.2 * sin(u)); inc(p, 'hy', 0.01 * k); p.jaw = 6 + 6 * k; p.ta = 1.2; });
act('pod_burst', 'Pods: burst open', C, N + ' attack spawn', 2.2, POD, [[0.36, { hy: -0.12, jaw: -14, ta: 2.4 }], [0.46, { hy: 0.06, jaw: 60, ta: 4 }], [0.7, { hy: 0, jaw: 44, ta: 2 }]], shiver(1, u => bump(0.05, 0.32, 0.42, 0.48, u)));
act('pod_hit', 'Pods: hit', C, N + ' hurt damage', 0.7, POD, [[0.2, { sp: -9, sr: 7, jaw: 30, ta: 3 }], [0.5, { sp: 4, sr: -3, jaw: 8 }]]);
add('pod_death', 'Pods: wilt', C, N + ' die', 2.6, false, POD, [[0, { sp: 0, sr: 0, hy: 0, jaw: 6, ta: 1 }], [0.16, { sp: -8, jaw: 40, ta: 3.4 }], [0.6, { sp: 26, sr: 10, hy: -0.16, jaw: 58, ta: 1 }], [1, { sp: 34, sr: 13, hy: -0.2, jaw: 66, ta: 0 }]]);

// ---- the warden's forearms are swords -------------------------------------------------------------------------------------------
const B = 'blade warden alien warrior', BLADES: Pose = P(STAND, { hy: -0.15, hp: 8, sp: 16, np: -14, 'b.fx': 0.14, 'l.fz': 0.2, 'r.fz': -0.2, 'b.fyaw': 18, 'r.fp': 8, 'b.kn': 10, 'b.af': 10, 'b.aa': 36, 'b.el': 46, 'b.at': 18, 'b.c': 0.5, 'b.sh': 4 });
loop('warden_idle', 'Warden: ready', C, B + ' idle', 3, BLADES, [[0, { nyaw: -5 }], [0.5, { nyaw: 6 }]], both(breathe(2, 1.5), sway(1, 1.2)));
add('warden_run', 'Warden: run, arms back', C, B + ' locomotion', 0.6, true, BLADES, [], both(gait({ S: 1.05, duty: 0.36, lift: 0.28, run: true, bounce: 0.03, lean: 0, arm: 6, el: 20, armBase: -34, crouch: 0.12, aa: 32, push: 42, twist: 8, width: 0.05 }), p => { inc(p, 'sp', 22); inc(p, 'hp', 12); inc(p, 'np', -26); }), { speed: 1.05 / (0.36 * 0.6), dir: 0 });
act('warden_slash', 'Warden: slash', C, B + ' attack', 1, BLADES, [[0.3, { 'r.ik': 1, 'r.x': 0.7, 'r.y': 0.4, 'r.z': 0.1, 'r.eh': 50, syaw: -34, sp: 8, hy: -0.1 }], [0.48, { 'r.x': -0.24, 'r.y': -0.2, 'r.z': 0.74, syaw: 34, sp: 24, hz: 0.16, hy: -0.24, jaw: 18 }], [0.62, { 'r.x': -0.36, 'r.y': -0.4, 'r.z': 0.5, syaw: 40 }]]);
act('warden_cross', 'Warden: cross cut', C, B + ' attack heavy', 1.3, BLADES, [[0.36, { 'b.ik': 1, 'b.x': 0.72, 'b.y': 0.44, 'b.z': 0.06, 'b.eh': 46, sp: -8, np: -4, hy: -0.06, hz: -0.08, jaw: 20 }], [0.5, { 'b.x': -0.06, 'l.y': -0.1, 'r.y': -0.24, 'b.z': 0.8, sp: 28, hz: 0.18, hy: -0.26 }], [0.66, { 'b.x': 0.5, 'b.y': -0.5, 'b.z': 0.3, sp: 32 }]]);
act('warden_block', 'Warden: guard', C, B + ' block defend', 1.4, BLADES, [[0.2, { 'b.ik': 1, 'b.x': 0.14, 'l.y': 0.12, 'r.y': 0.02, 'b.z': 0.46, 'b.eh': 60, 'b.c': 0.9, hy: -0.24, sp: 22, hz: -0.06 }], [0.74, { hy: -0.26 }]]);

// ---- the strider dies like the spider, but its cap is a longer way down ----------------------------------------------------------
add('strider_death', 'Strider: death', C, 'strider monster alien die', 2.2, false, P(STAND, { hl: 0 }), [[0, { hy: -0.06, hr: 0, xc: 0, xa: 0, jaw: 0 }], [0.16, { hy: 0.5, hr: 4, xa: 0.4, jaw: 30 }], [0.36, { hy: 0.4, hr: 110, xa: 1, xc: 0.1 }], [0.54, { hy: -0.4, hr: 180, xc: 0.35, xa: 1 }], [0.72, { xc: 0.8 }], [0.82, { xc: 0.7 }], [1, { hy: -0.4, hr: 180, xc: 1, xa: 1, jaw: 8, ta: 0 }]]);

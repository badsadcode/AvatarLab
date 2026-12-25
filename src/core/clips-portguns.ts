/**
 * The crew of a gun on wheels behind a gun port. It lies lower than the deck cannon of clips-guns.ts and rolls back a whole metre, but only just clears the ship's side: loading and ramming happen from beside the muzzle,
 * and the back end of the rammer sticks out through the open port. How hands keep to places on a gun is explained in clips-guns.ts.
 * The measurements are those of BadShipyard's broadside guns (BroadsideFeature.cs), which NoorArmory's "Ship's cannon" shares. Change them only together.
 */
import { Vector3 } from 'three';
import { P, type ClipFn, type Pose } from './anim';
import { act, both, breathe, gait, loop, sin, STAND } from './clipkit';
import { aimed, at, DOWN, fit, GUNNERS, HANDS, MATCH, near, spot, swung } from './clips-guns';

/** metres from the point on deck below the pins of the barrel: +Z is where the gun points, run out. `side`: where the ship's side begins; the port in it is `wide` to each side and goes from `sill` to `head` */
export const PORTGUN = { axis: 0.612, muzzle: 1.218, breech: -0.882, knob: -1.03, vent: -0.816, thick: 0.155, recoil: 1, side: 0.575, wide: 0.39, sill: 0.28, head: 0.98 };
const G = PORTGUN, MOUTH = G.muzzle - G.recoil, J = 'Ships & boats';
/** as BadShipyard's `use_cannon_n_load`, `use_cannon_n`, `use_cannon_n_fire` and `use_cannon_n_run`; the last one is measured from the gun itself, with which it rolls along */
Object.assign(GUNNERS, {
  portgun_load: spot(0.5, MOUTH - 0.05, -Math.PI / 2), portgun_ram: spot(0.5, MOUTH - 0.05, -Math.PI / 2), portgun_run_out: spot(0, G.knob - 0.37, 0),
  portgun_aim: spot(0.68, G.vent, Math.atan2(-0.68, -G.vent)), portgun_fire: spot(-0.68, G.vent, Math.PI / 2),
});
const seen = (id: string, x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(GUNNERS[id].clone().invert());

// ---- loading, from beside the muzzle: the port is on the left, the barrel runs away to the right
const mouth = (out: number, y = 0, x = 0) => seen('portgun_load', x, G.axis + y, MOUTH + out);
act('portgun_load', 'Load a gun behind a port', J, 'ship gunner cannon broadside shot ball navy pirate', 3.2, P(STAND, DOWN, near('l', 0.12, 0.98, 0.35, { br: -80, c: 0.3 }), near('r', -0.12, 0.92, 0.33, { br: -40, c: 0.3 }), { 'b.fx': 0.1, np: 14, sp: 6 }),
  [[0.12, { ...near('l', 0.12, 0.98, 0.35) }], [0.32, { ...at('l', mouth(0.15), { br: -20, c: 0.3 }), ...at('r', seen('portgun_load', 0.02, G.axis + 0.12, MOUTH - 0.14), { br: 90, by: 10, c: 0.25, eh: 30 }), sp: 34, hy: -0.2, hz: -0.04, syaw: 6, 'b.kn': 14 }], [0.42, { ...at('l', mouth(0.1), { br: -6 }) }], [0.6, { ...at('l', mouth(0.02), { br: 0, c: 0.15 }), sp: 37, syaw: -4, hr: -3 }], [0.68, { ...at('l', mouth(0.03)) }], [0.86, { sp: 6, hy: 0, hz: 0, syaw: 0, hr: 0, 'b.kn': 0, ...near('l', 0.22, 0.94, 0.3, { br: 0 }), ...near('r', -0.22, 0.94, 0.3, { br: 0, by: 0 }) }]]);
/** the ball leaves the hand and is gone down the barrel at these moments */
export const PORT_LOADED = [0.42, 0.6] as const;
/** the rammer lies in the barrel all the time; the right hand is this far from the muzzle at its furthest and nearest */
export const STROKE = [0.28, 0.1] as const;
const pole = (out: number): Pose => at('r', mouth(out), { bp: 0, by: 0, br: -90 });
loop('portgun_ram', 'Ram a gun behind a port', J, 'ship gunner cannon broadside load navy pirate', 2.2, P(STAND, HANDS, pole(STROKE[0]), { 'r.c': 0.92, 'r.eh': 46, 'l.wpn': 1, 'l.gy': -0.24, 'l.bp': 0, 'l.br': 0, 'l.c': 0.92, 'l.eh': 30, 'l.x': 0.6, 'l.y': G.axis, 'l.z': 0.5, 'l.m': 1, 'l.fx': 0.24, 'r.fx': 0.2, 'l.fyaw': 24, 'r.fyaw': 20, 'b.kn': 12, hy: -0.3, hz: 0.08, sp: 40, np: -4 }),
  [[0, { ...pole(STROKE[0]), 'l.gy': -0.2, hx: 0, hyaw: 21, syaw: 20, sr: 6, nyaw: -44 }], [0.34, { ...pole(STROKE[1]), 'l.gy': -0.3, hx: -0.05, hyaw: 10, syaw: 12, sr: 8, nyaw: -30, jaw: 6 }], [0.44, { ...pole(STROKE[1] + 0.07), hx: -0.03 }], [0.52, { ...pole(STROKE[1]), hx: -0.06, jaw: 6 }], [0.6, { ...pole(STROKE[1] + 0.03), hx: -0.04, 'l.gy': -0.3, hyaw: 10, syaw: 12, sr: 8, jaw: 0 }], [0.95, { ...pole(STROKE[0]), 'l.gy': -0.2, hx: 0, hyaw: 21, syaw: 20, sr: 6, nyaw: -44 }]]);

// ---- running out: a walk of exactly half a metre a second, bent over the breech. The gun moves along, so the hands stay where they are
export const PUSH = 0.5;
const STEP = 1, DUTY = 0.66, against = (x: number) => seen('portgun_run_out', x, G.axis + 0.05, G.breech + 0.03);
const shove = (leg: number) => { const S = (PUSH * STEP * DUTY) / leg; return { speed: PUSH / leg, fn: both(gait({ S, duty: DUTY, lift: 0.05, bounce: 0.008, arm: 0, el: 0, lean: 44, crouch: 0.17, yaw: 3, twist: 1, strike: 0, push: 46, width: 0.07, back: 0.5, free: true, toeOut: 10 }), p => { p.hp = 10; p.hz = -0.06; p.np = -24; }) as ClipFn }; };
loop('portgun_run_out', 'Push a gun out of its port', J, 'ship gunner cannon broadside push heave navy pirate', STEP, P(STAND, HANDS, at('l', against(0.15), { bp: -62, br: 20, c: 0.12, eh: 26 }), at('r', against(-0.15), { bp: -62, br: 20, c: 0.12, eh: 26 })), [], shove(0.727).fn, { speed: shove(0.727).speed });

// ---- aiming: squatting beside the breech, eyes along the barrel
const top = (z: number, thick: number, u: number, x = 0.04) => { const a = (-aimed(u) * Math.PI) / 180; return seen('portgun_aim', x, G.axis + thick * Math.cos(a) - z * Math.sin(a), z * Math.cos(a) + thick * Math.sin(a)); }, REST = [['r', -0.68, 0.165, 0.04], ['l', -0.4, 0.12, 0.11]] as const;
loop('portgun_aim', 'Aim a gun through its port', J, 'ship gunner cannon broadside sight elevate navy pirate', 4, P(STAND, HANDS, at('r', top(-0.68, 0.165, 0), { br: 90, c: 0.3, eh: 30 }), at('l', top(-0.4, 0.12, 0, 0.11), { br: 62, by: 16, c: 0.3, eh: 64 }), { 'l.fz': 0.1, 'r.fz': -0.24, 'b.fx': 0.14, 'r.fyaw': 24, 'r.fp': 34, 'b.kn': 16, hy: -0.4, hz: -0.14, hr: -3, sp: 40, syaw: -6, nyaw: 44, nr: 4, hl: 0.3 }), [[0, { nyaw: 44, np: -20 }], [0.3, { np: -17 }], [0.7, { nyaw: 47, np: -23 }]],
  both(breathe(1), (p, _t, u) => { for (const [s, z, w, x] of REST) { const v = top(z, w, u, x); p[s + '.x'] = s === 'l' ? v.x : -v.x; p[s + '.y'] = v.y; p[s + '.z'] = v.z; } p.hy = (p.hy ?? 0) - 0.012 * sin(u); }));

// ---- firing: like the deck cannon, only further down
const VENT = seen('portgun_fire', 0, G.axis + G.thick, G.vent), lit = (up: number, away: number, turn: Pose) => at('r', VENT.clone().add(new Vector3(0, up, -away)).sub(swung(-1, P(at('r', [0, 0, 0], turn)), 'r', MATCH)), turn);
act('portgun_fire', 'Fire a gun through its port', J, 'ship gunner cannon broadside shoot navy pirate', 3.4, P(STAND, DOWN, near('r', -0.28, 0.98, 0.28, { bp: 20, c: 0.92, eh: 24 }), { 'b.fx': 0.08, 'l.fz': 0.06, 'r.fz': -0.12 }),
  [[0.14, { ...near('r', -0.34, 1.06, 0.3), 'r.bp': 24, nyaw: -10, hz: -0.02 }], [0.32, { ...lit(0.07, 0.02, { bp: 116, by: -44 }), sp: 20, hz: -0.1, hy: -0.12, nyaw: 0, np: 8 }], [0.38, { ...near('l', 0.2, 1.36, 0.42, { br: -20, bp: -20, by: -30, c: 0.15, eh: 50 }), nyaw: 40, np: 6, 'b.sh': 10 }], [0.44, { ...lit(0.004, 0, { bp: 120, by: -44 }) }], [0.475, { ...lit(0.004, 0, { bp: 120, by: -44 }) }], [0.56, { ...near('r', -0.42, 1.04, 0.26, { bp: 56, by: -20 }), sp: 2, hz: -0.18, hy: -0.12, syaw: 14, 'b.sh': 16 }], [0.7, { sp: 2, hy: -0.08 }], [0.86, { ...near('r', -0.3, 1.0, 0.28, { bp: 16, by: 0 }), ...near('l', 0.27, 0.8, 0.06, { bp: 0, br: 0, by: 0, eh: 0, c: 0.3 }), syaw: 0, nyaw: -20, np: -4, 'b.sh': 0, hz: 0, hy: 0 }]]);

fit('portgun_load', { beside: true }); fit('portgun_ram', { beside: true }); fit('portgun_run_out', { own: shove }); fit('portgun_aim', { beside: true }); fit('portgun_fire', { tool: MATCH, beside: true });

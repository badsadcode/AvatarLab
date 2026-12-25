/** The guns for the clips in clips-guns.ts (on a slide on deck) and clips-portguns.ts (on wheels behind a port). They have the measurements of the real thing and do not grow with the character: slide, carriage and barrel move as BadShipyard's controls `turn`, `recoil` and `raise` move them. */
import { Matrix4 } from 'three';
import { aimed, DECKGUN, GUNNERS, LOADED, MUZZLE_AHEAD, runIn, SHOT } from './clips-guns';
import { PORT_LOADED, PORTGUN } from './clips-portguns';
import { v3 } from './geo';
import { mat } from './materials';
import { ease, M, slab, wheel, type Stage } from './props-kit';
import { lerp } from './rng';

const PI = Math.PI, D = DECKGUN, W = PORTGUN, wood = (c: string) => mat('wood', c), iron = () => mat('gunmetal', '#34373a');
type On = (ids: string, f: (S: Stage) => void) => void;

/** `back`: metres the gun has run in, `up`: degrees the muzzle is raised, both at clip time t */
function deckgun(S: Stage, back: (t: number) => number, up: (t: number) => number = () => 0) {
  const home = GUNNERS[S.clip.id].clone().invert(), carriage = (t: number) => home.clone().multiply(M(0, D.slideTop, D.trunnion - back(t))), barrel = (t: number) => carriage(t).multiply(M(0, D.axis - D.slideTop, 0, 0, (-up(t) * PI) / 180)), n = S.low ? 9 : 18;
  S.node('Slide', home, m => { m(wood('#4a2f1e'), g => { for (const x of [-0.17, 0.17]) slab(g, x - 0.055, x + 0.055, 0.12, D.slideTop, D.slideAft, D.slideFore, 0.008); for (const z of [D.slideAft + 0.07, 0, D.slideFore - 0.07]) slab(g, -0.12, 0.12, 0.13, 0.25, z - 0.06, z + 0.06, 0.005); }); m(iron(), g => { for (const z of [D.slideAft + 0.12, D.slideFore - 0.1]) for (const x of [-0.17, 0.17]) wheel(g, x, 0.075, z, 0.075, 0.08, 8); g.cyl(0.1, 0.1, 0.13, 8); }); });
  S.node('Carriage', carriage, m => m(wood('#7a3f2a'), g => { for (const x of [-0.17, 0.17]) for (const [z0, z1, y] of [[-0.48, -0.36, 0.2], [-0.36, -0.23, 0.38], [-0.23, -0.1, 0.56], [-0.1, 0.14, 0.72], [0.14, 0.28, 0.62]]) slab(g, x - 0.035, x + 0.035, 0.02, y, z0, z1, 0.004); slab(g, -0.14, 0.14, 0.03, 0.13, -0.44, -0.32, 0.004); slab(g, -0.14, 0.14, 0.03, 0.36, 0.14, 0.24, 0.004); slab(g, -0.13, 0.13, 0.4, 0.45, -0.36, 0.14, 0.004); slab(g, -0.06, 0.06, 0.45, 0.575, -0.5, -0.3, 0.004); }));
  S.node('Cannon', barrel, m => { const b = D.breech; m(iron(), g => { g.at(0, 0, 0, PI / 2, 0, 0, () => g.lathe([[0, b - 0.09], [0.042, b - 0.075], [0.042, b - 0.045], [0.028, b - 0.025], [0.095, b], [D.thick, b + 0.035], [0.122, -0.15], [0.103, 0.2], [0.078, D.muzzle - 0.13], [0.1, D.muzzle - 0.05], [0.1, D.muzzle - 0.015], [0.05, D.muzzle], [0.05, D.muzzle - 0.03]], n)); g.at(-0.215, 0, 0, 0, 0, -PI / 2, () => g.cyl(0.045, 0.045, 0.43, 8)); }); m(mat('polymer', '#0b0b0c'), g => g.at(0, 0, D.muzzle - 0.026, PI / 2, 0, 0, () => g.cyl(0.05, 0.05, 0.02, n))); });
  return barrel;
}
/** a gun on four small wheels, and the ship's side with its port */
function portgun(S: Stage, back: (t: number) => number, up: (t: number) => number = () => 0, hull = true) {
  const home = GUNNERS[S.clip.id].clone().invert(), carriage = (t: number) => home.clone().multiply(M(0, 0, -back(t))), barrel = (t: number) => carriage(t).multiply(M(0, W.axis, 0, 0, (-up(t) * PI) / 180)), n = S.low ? 10 : 20;
  S.node('Carriage', carriage, m => { m(wood('#7a2f24'), g => { for (const x of [-0.2055, 0.2055]) for (const [z0, z1, y] of [[-0.818, -0.553, 0.39], [-0.553, -0.354, 0.461], [-0.354, -0.133, 0.531], [-0.133, 0.332, 0.602], [0.332, 0.508, 0.55]]) slab(g, x - 0.0375, x + 0.0375, 0.2, y, z0, z1, 0.004); slab(g, -0.25, 0.25, 0.15, 0.28, 0.257, 0.407, 0.006); slab(g, -0.25, 0.25, 0.14, 0.27, -0.755, -0.615, 0.006); slab(g, -0.17, 0.17, 0.305, 0.355, -0.76, 0.01, 0.004); slab(g, -0.065, 0.065, 0.355, 0.45, -0.79, -0.49, 0.004); }); m(wood('#4a2f1e'), g => { for (const x of [-0.328, 0.328]) { wheel(g, x, 0.17, 0.332, 0.17, 0.09, 10); wheel(g, x, 0.145, -0.685, 0.145, 0.09, 10); } }); });
  S.node('Cannon', barrel, m => { const b = W.breech, e = W.muzzle; m(iron(), g => { g.at(0, 0, 0, PI / 2, 0, 0, () => g.lathe([[0, W.knob], [0.05, W.knob + 0.025], [0.05, W.knob + 0.07], [0.032, b - 0.03], [0.11, b], [0.15, b + 0.04], [0.146, -0.3], [0.128, 0.34], [0.09, e - 0.17], [0.112, e - 0.06], [0.112, e - 0.02], [0.06, e], [0.06, e - 0.03]], n)); g.at(-0.247, 0, 0, 0, 0, -PI / 2, () => g.cyl(0.055, 0.055, 0.494, 8)); }); m(mat('polymer', '#0b0b0c'), g => g.at(0, 0, e - 0.028, PI / 2, 0, 0, () => g.cyl(0.06, 0.06, 0.02, n))); });
  if (hull) S.node("Ship's side", home, m => { const z = W.side, h = 1.3, w = 1.15; m(wood('#94663d'), g => { slab(g, -w, w, 0, W.sill, z, z + 0.09, 0.004); slab(g, -w, w, W.head, h, z, z + 0.09, 0.004); for (const x of [-1, 1]) slab(g, x * W.wide, x * w, W.sill, W.head, z, z + 0.09, 0.004); }); m(wood('#6d4527'), g => { for (const x of [-1, 1]) slab(g, x * W.wide, x * (W.wide + 0.09), 0, h, z - 0.05, z + 0.1, 0.006); for (const y of [W.sill, W.head]) slab(g, -W.wide, W.wide, y - (y < 0.5 ? 0.07 : 0), y + (y < 0.5 ? 0 : 0.07), z - 0.05, z + 0.1, 0.006); }); });
  return barrel;
}
const since = (S: Stage, t: number) => t - SHOT * S.dur, rollBack = (S: Stage, way: number, time: number) => (t: number) => way * (since(S, t) < 0 ? 0 : ease(0, time, since(S, t)));
/** flash and smoke where the muzzle is before the shot */
function goesOff(S: Stage, barrel: (t: number) => Matrix4, end: number) {
  const muzzle = barrel(0).multiply(M(0, 0, end)); S.node('Muzzle flash', t => (since(S, t) < 0 || since(S, t) > 0.14 ? null : muzzle.clone().multiply(M(0, 0, 0, 0, PI / 2))), m => m(mat('glow', '#ffc04a', { emissive: 3 }), g => g.lathe([[0, 0], [0.13, 0.16], [0.06, 0.34], [0, 0.62]], 7)));
  for (let i = 0; i < 9; i++) S.node('Smoke', t => { const d = since(S, t) - 0.03; if (d < 0) return null; const a = 1 - Math.exp(-d * 3.2), g = Math.min(1, d * 9) * (1 - ease(0.9, 1.75, d)); return muzzle.clone().multiply(M(Math.sin(i * 2.4) * 0.34 * a, 0.05 + 0.16 * d + 0.16 * Math.cos(i * 1.9) * a, 0.12 + (0.5 + 0.1 * (i % 5)) * a, i)).scale(v3(1, 1, 1).multiplyScalar(Math.max(1e-3, g * (0.6 + a)))); }, m => m(mat('cotton', '#d8d6d0'), g => g.sphere(0.13, 6, 5)));
}
const shot = (m: any, r = 0.046) => m(mat('iron'), (g: any) => g.sphere(r, 8, 6));

export function gunProps(on: On) {
  on('cannon_ram', S => { deckgun(S, () => D.recoil); S.held('rammer'); S.hands.add('l'); });
  on('cannon_load', S => {
    deckgun(S, () => D.recoil); S.hands.add('l').add('r'); const [a, b] = LOADED, from = S.hand('r', a), hold = (k: Matrix4) => { const p = v3().setFromMatrixPosition(k); return M(p.x, p.y + 0.07 * S.R.k, p.z + 0.02); };
    S.node('Cannonball', (t, k) => { const u = t / S.dur; if (u >= b) return null; if (u <= a) return hold(k('hand_r_socket')); const w = ease(a, b, u); return M(lerp(from.x, 0, Math.min(1, w * 3)), lerp(from.y + 0.07 * S.R.k, D.axis, Math.min(1, w * 3)), lerp(from.z + 0.02, MUZZLE_AHEAD + 0.12, w)); }, m => shot(m));
  });
  on('cannon_run_out', S => { deckgun(S, t => D.recoil * runIn(t / S.dur)); S.hands.add('l').add('r'); });
  on('cannon_aim', S => { deckgun(S, () => 0, t => aimed(t / S.dur)); S.hands.add('l').add('r'); });
  on('cannon_fire', S => { S.held('linstock'); S.hands.add('l'); goesOff(S, deckgun(S, rollBack(S, D.recoil, 0.16)), D.muzzle); });

  // ---- behind a port
  on('portgun_load', S => {
    portgun(S, () => W.recoil); S.hands.add('l').add('r'); const [a, b] = PORT_LOADED, r = 0.056, palm = (k: Matrix4) => v3().setFromMatrixPosition(k).add(v3(-1, 0, 0).transformDirection(k).multiplyScalar(r + 0.02 * S.R.k)), from = palm(S.bone('hand_l_socket', a)), mouth = v3(0, W.axis, W.muzzle - W.recoil).applyMatrix4(GUNNERS[S.clip.id].clone().invert());
    S.node('Cannonball', (t, k) => { const u = t / S.dur; if (u >= b) return null; if (u <= a) return M(...palm(k('hand_l_socket')).toArray()); const w = ease(a, b, u), n = Math.min(1, w * 3); return M(lerp(from.x, mouth.x - 0.12, w), lerp(from.y, mouth.y, n), lerp(from.z, mouth.z, n)); }, m => shot(m, r));
  });
  on('portgun_ram', S => { portgun(S, () => W.recoil); S.held('rammer'); S.hands.add('l'); });
  on('portgun_run_out', S => { portgun(S, () => 0, () => 0, false); S.hands.add('l').add('r'); });
  on('portgun_aim', S => { portgun(S, () => 0, t => aimed(t / S.dur)); S.hands.add('l').add('r'); });
  on('portgun_fire', S => { S.held('linstock'); S.hands.add('l'); goesOff(S, portgun(S, rollBack(S, W.recoil, 0.3)), W.muzzle); });
}

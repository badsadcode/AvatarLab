/** The deck cannon for the clips in clips-guns.ts. It has the measurements of the real thing and does not grow with the character: slide, carriage and barrel move as BadShipyard's controls `turn`, `recoil` and `raise` move them. */
import { Matrix4 } from 'three';
import { aimed, DECKGUN, GUNNERS, LOADED, MUZZLE_AHEAD, runIn, SHOT } from './clips-guns';
import { v3 } from './geo';
import { mat } from './materials';
import { ease, M, slab, wheel, type Stage } from './props-kit';
import { lerp } from './rng';

const PI = Math.PI, D = DECKGUN, wood = (c: string) => mat('wood', c), iron = () => mat('gunmetal', '#34373a');
type On = (ids: string, f: (S: Stage) => void) => void;

/** `back`: metres the gun has run in, `up`: degrees the muzzle is raised, both at clip time t */
function deckgun(S: Stage, back: (t: number) => number, up: (t: number) => number = () => 0) {
  const home = GUNNERS[S.clip.id].clone().invert(), carriage = (t: number) => home.clone().multiply(M(0, D.slideTop, D.trunnion - back(t))), barrel = (t: number) => carriage(t).multiply(M(0, D.axis - D.slideTop, 0, 0, (-up(t) * PI) / 180)), n = S.low ? 9 : 18;
  S.node('Slide', home, m => { m(wood('#4a2f1e'), g => { for (const x of [-0.17, 0.17]) slab(g, x - 0.055, x + 0.055, 0.12, D.slideTop, D.slideAft, D.slideFore, 0.008); for (const z of [D.slideAft + 0.07, 0, D.slideFore - 0.07]) slab(g, -0.12, 0.12, 0.13, 0.25, z - 0.06, z + 0.06, 0.005); }); m(iron(), g => { for (const z of [D.slideAft + 0.12, D.slideFore - 0.1]) for (const x of [-0.17, 0.17]) wheel(g, x, 0.075, z, 0.075, 0.08, 8); g.cyl(0.1, 0.1, 0.13, 8); }); });
  S.node('Carriage', carriage, m => m(wood('#7a3f2a'), g => { for (const x of [-0.17, 0.17]) for (const [z0, z1, y] of [[-0.48, -0.36, 0.2], [-0.36, -0.23, 0.38], [-0.23, -0.1, 0.56], [-0.1, 0.14, 0.72], [0.14, 0.28, 0.62]]) slab(g, x - 0.035, x + 0.035, 0.02, y, z0, z1, 0.004); slab(g, -0.14, 0.14, 0.03, 0.13, -0.44, -0.32, 0.004); slab(g, -0.14, 0.14, 0.03, 0.36, 0.14, 0.24, 0.004); slab(g, -0.13, 0.13, 0.4, 0.45, -0.36, 0.14, 0.004); slab(g, -0.06, 0.06, 0.45, 0.575, -0.5, -0.3, 0.004); }));
  S.node('Cannon', barrel, m => { const b = D.breech; m(iron(), g => { g.at(0, 0, 0, PI / 2, 0, 0, () => g.lathe([[0, b - 0.09], [0.042, b - 0.075], [0.042, b - 0.045], [0.028, b - 0.025], [0.095, b], [D.thick, b + 0.035], [0.122, -0.15], [0.103, 0.2], [0.078, D.muzzle - 0.13], [0.1, D.muzzle - 0.05], [0.1, D.muzzle - 0.015], [0.05, D.muzzle], [0.05, D.muzzle - 0.03]], n)); g.at(-0.215, 0, 0, 0, 0, -PI / 2, () => g.cyl(0.045, 0.045, 0.43, 8)); }); m(mat('polymer', '#0b0b0c'), g => g.at(0, 0, D.muzzle - 0.026, PI / 2, 0, 0, () => g.cyl(0.05, 0.05, 0.02, n))); });
  return barrel;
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
  on('cannon_fire', S => {
    const since = (t: number) => t - SHOT * S.dur, barrel = deckgun(S, t => D.recoil * (since(t) < 0 ? 0 : ease(0, 0.16, since(t)))), muzzle = barrel(0).multiply(M(0, 0, D.muzzle)); S.held('linstock'); S.hands.add('l');
    S.node('Muzzle flash', t => (since(t) < 0 || since(t) > 0.14 ? null : muzzle.clone().multiply(M(0, 0, 0, 0, PI / 2))), m => m(mat('glow', '#ffc04a', { emissive: 3 }), g => g.lathe([[0, 0], [0.13, 0.16], [0.06, 0.34], [0, 0.62]], 7)));
    for (let i = 0; i < 9; i++) S.node('Smoke', t => { const d = since(t) - 0.03; if (d < 0) return null; const a = 1 - Math.exp(-d * 3.2), g = Math.min(1, d * 9) * (1 - ease(0.9, 1.75, d)); return muzzle.clone().multiply(M(Math.sin(i * 2.4) * 0.34 * a, 0.05 + 0.16 * d + 0.16 * Math.cos(i * 1.9) * a, 0.12 + (0.5 + 0.1 * (i % 5)) * a, i)).scale(v3(1, 1, 1).multiplyScalar(Math.max(1e-3, g * (0.6 + a)))); }, m => m(mat('cotton', '#d8d6d0'), g => g.sphere(0.13, 6, 5)));
  });
}

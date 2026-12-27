/** Things only a monster would call a weapon. Registered from equipment.ts like the other packs (+Y up along the grip, +Z where the hand points). */
import { v3 } from './geo';
import type { Kit } from './equipment-medieval';
import { mat } from './materials';
import { Rng } from './rng';
import { rock } from './shapes';

const PI = Math.PI;
export function monsterGear({ tool, rod, plateYZ }: Kit) {
  tool('treeclub', 'Uprooted tree', 'Blunt & axes', 'troll giant ogre monster nordic fantasy', [['Bark', mat('barkskin', '#5f4a34')], ['Leaves', mat('fur', '#5a7434')], ['Cut wood', mat('wood', '#b98f5a')]], G => {
    G(0, g => { g.tube([v3(0, -0.34, 0), v3(0.004, 0, 0), v3(-0.012, 0.35, 0.012), v3(0.01, 0.72, 0), v3(0, 0.98, 0.012)], t => [0.021, 0.021, 0.034, 0.058, 0.07][Math.round(t * 4)], 7, { keep: true });
      for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2 + 0.3, s = Math.sin(a), c = Math.cos(a), o = v3(s * 0.045, 0.94, c * 0.045); g.tube([o, o.clone().add(v3(s * 0.07, 0.07, c * 0.07)), o.clone().add(v3(s * 0.15, 0.05 + 0.08 * (i % 2), c * 0.15))], t => 0.026 * (1 - 0.75 * t), 5); }
      for (const [y, a] of [[0.45, 0.6], [0.66, 3.4]]) g.tube([v3(Math.sin(a) * 0.03, y, Math.cos(a) * 0.03), v3(Math.sin(a) * 0.13, y - 0.05, Math.cos(a) * 0.13)], t => 0.015 * (1 - 0.5 * t), 5); });
    G(1, g => { const R = new Rng(2); for (const [y, a, r] of [[0.39, 0.6, 0.05], [0.6, 3.4, 0.045]]) rock(g, R, v3(Math.sin(a) * 0.14, y, Math.cos(a) * 0.14), v3(r, 0, 0), v3(0, r * 0.8, 0), v3(0, 0, r), { n: 13, rough: 0.2, square: 2.2 }); }); G(2, g => rod(g, -0.348, -0.336, 0.0175, 0.0175, 7)); }, 'two');
  tool('stonemaul', 'Boulder on a stick', 'Blunt & axes', 'troll giant ogre goblin monster fantasy', [['Boulder', mat('stone', '#7c7a74')], ['Shaft', mat('wood', '#5f4a34')], ['Rope', mat('canvas', '#a8946a')]], G => {
    G(1, g => g.tube([v3(0, -0.36, 0), v3(0.004, 0.1, 0.004), v3(0, 0.78, 0)], t => 0.021 + 0.006 * t, 7)); G(0, g => rock(g, new Rng(8), v3(0, 0.72, 0), v3(0.115, 0, 0), v3(0, 0.12, 0), v3(0, 0, 0.17), { n: 20, rough: 0.2, square: 3.2 }));
    G(2, g => { for (const [x, z] of [[0.5, 0.35], [-0.5, 0.35]]) g.at(0, 0.72, 0, 0, x * 1.2, 0, () => g.torus(0.118 + z * 0.03, 0.011, 12, 4)); for (let i = 0; i < 3; i++) rod(g, 0.5 + i * 0.024, 0.522 + i * 0.024, 0.032, 0.032, 7); }); }, 'two');
  tool('bigfork', 'Oversized fork', 'Polearms', 'veggie kitchen cook goblin ogre monster', [['Steel', mat('steel')], ['Handle', mat('wood', '#7a4a2a')]], (G, low) => {
    G(1, g => rod(g, -0.42, 0.34, 0.017, 0.014, low ? 7 : 12)); G(0, g => { rod(g, 0.32, 0.4, 0.019, 0.013, low ? 7 : 12); rod(g, 0.38, 0.66, 0.0105, 0.012, 6); plateYZ(g, [[-0.02, 0.64], [0.02, 0.64], [0.074, 0.72], [0.074, 0.96], [0.064, 0.99], [0.052, 0.96], [0.052, 0.765], [0.033, 0.765], [0.033, 0.96], [0.0215, 0.99], [0.01, 0.96], [0.01, 0.765], [-0.01, 0.765], [-0.01, 0.96], [-0.0215, 0.99], [-0.033, 0.96], [-0.033, 0.765], [-0.052, 0.765], [-0.052, 0.96], [-0.064, 0.99], [-0.074, 0.96], [-0.074, 0.72]], 0.011); }); }, 'two');
  tool('anchor', 'Ship\'s anchor', 'Blunt & axes', 'sea draugr troll drowned pirate monster', [['Iron', mat('rust', '#6a5f58')], ['Rope', mat('canvas', '#8a7a58')]], (G, low) => {
    G(0, g => { rod(g, -0.3, 0.86, 0.02, 0.025, low ? 7 : 12); g.tube(Array.from({ length: 9 }, (_, i) => { const a = -1.25 + (i / 8) * 2.5; return v3(0, 0.56 + Math.cos(a) * 0.32, Math.sin(a) * 0.33); }), t => 0.03 * (1 - 0.55 * Math.abs(t * 2 - 1)), 6, { keep: true }); for (const s of [-1, 1]) plateYZ(g, ([[0.27, 0.6], [0.345, 0.56], [0.375, 0.72], [0.31, 0.7]] as [number, number][]).map(([z, y]) => [s * z, y] as [number, number]), 0.06); g.at(0, -0.34, 0, 0, PI / 2, 0, () => g.torus(0.045, 0.011, 12, 5)); g.at(0, -0.24, 0, 0, 0, PI / 2, () => g.cyl(0.013, 0.013, 0.24, 6)); }); G(1, g => { for (let i = 0; i < 4; i++) rod(g, -0.08 + i * 0.045, -0.04 + i * 0.045, 0.026, 0.026, low ? 7 : 12); }); }, 'two');
}

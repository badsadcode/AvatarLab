/** Clothes for the trades of a village and for villages beyond Europe: beekeepers, clergy, butchers, alpine herders, saloon keepers and savanna elders. */
import type { Field } from './cloth';
import { v3 } from './geo';
import { mat } from './materials';
import { lerp, smooth } from './rng';
import { P, def, hat, legOff, limbPlate, topOff } from './garments';
import { feather } from './garments-medieval';
import { braces } from './garments-zone';

const PI = Math.PI;

def({ id: 'beehat', label: 'Beekeeper hat with veil', cat: 'Headwear', slot: 'head', hair: 'top', tags: 'beekeeper village farmer modern historical', ownColour: true, mats: [['Straw', mat('linen', '#d2b26c')], ['Band', mat('linen', '#6b4a2a')], ['Net', mat('canvas', '#22201e')], ['Collar', mat('linen', '#d8ccab')]], build: (f, _p, m) => {
  hat(f, [m[0], m[1]], 0.1, 0, 0.085, 0.75, 0); const H = f.H, h = f.head(), y0 = f.headP(0, 0.44, 0).y - 0.004 * H, y1 = f.joint('neck_01').y - 0.015 * H, R = Math.max(...[0, 1.2, 2.4, PI].map(a => f.headR(a, 0.2))) + 0.062 * H, n = f.low ? 16 : 26, rows = f.low ? 5 : 9;
  const at = (a: number, v: number) => { const r = R * (1 + 0.06 * Math.sin(v * PI)) * lerp(1, 0.94, smooth(0.8, 1, v)); return v3(Math.sin(a) * r, lerp(y0, y1, v), h.c.z + Math.cos(a) * r); }, w = (v: number): [number, number][] => { const k = smooth(0.55, 1, v) * 0.8; return [[f.bone('head'), 1 - k], [f.bone('spine_03'), k]]; };
  f.build('Bee net', m[2], g => { const r = () => 0.0014 * H; for (let i = 0; i < n; i++) g.tube(Array.from({ length: rows + 1 }, (_, j) => at((i / n) * 2 * PI, j / rows)), r, 3, { w: t => w(t), keep: true }); for (let j = 1; j < rows; j++) g.tube(Array.from({ length: n + 1 }, (_, i) => at((i / n) * 2 * PI, j / rows)), r, 3, { w: () => w(j / rows), keep: true }); }, 'head');
  f.build('Net collar', m[3], g => g.shell(f.low ? 16 : 32, 2, (u, v) => { const p = at(u * 2 * PI, 1); p.x *= lerp(1.12, 1, v); p.z = h.c.z + (p.z - h.c.z) * lerp(1.12, 1, v); p.y += lerp(-0.03, 0.012, v) * H; return p; }, 0.006 * H, { closedU: true, w: () => w(1) }), 'spine_03');
} });

def({ id: 'chasuble', label: 'Chasuble', cat: 'Outerwear', slot: 'outer', tags: 'medieval priest clergy church bishop formal', ownColour: true, mats: [['Silk', mat('brocade', '#4f6b3a')], ['Gold bands', mat('gold')]], params: [P('len', 'Length', 0.3, 0.8, 0.52), P('sleeve', 'Shoulder width', 0.4, 1.3, 0.9)], torso: 0.045, hip: 0.04, build: (f, p, m) => {
  const b = Math.max(0.014, f.wear.torsoMax + 0.006); f.shell(`chs${p.sleeve}`, 'Chasuble', m[0], [f.above(1.6), f.neck(5.7, 0.4, 0.5, 0.3), f.sleeve(p.sleeve)], { offset: topOff(f, b, { sleeve: 0.03, body: 0.006 }), smooth: 26, wrinkle: 0.005, hem: 0.005 });
  const out = Math.max(b + 0.004, f.wear.hipMax + 0.006); f.skirt('Chasuble skirt', m[0], { top: 1.85, len: p.len, flare: 0.16, out, folds: 0.018, foldN: 7, gap: [[-0.2, 0.2], [0.3, 0.7]] });
  for (const a of [0, PI]) { f.strap('Gold band', m[1], [[a ? 5.3 : 4.5, a], [3.2, a], [1.95, a]], 0.05, b + 0.012, 14); f.skirt('Gold band', m[1], { top: 1.95, len: p.len - 0.01, flare: 0.162, out: out + 0.0055, folds: 0.018, foldN: 7, gap: [[a / (2 * PI) - 0.022, a / (2 * PI) + 0.022]], K: 96 }); } for (const s of [-1, 1]) f.strap('Gold band', m[1], [[3.7, 0], [4.25, s * 0.42], [4.9, s * 0.72]], 0.04, b + 0.0125, 8);
} });

def({ id: 'mitre', label: 'Bishop mitre', cat: 'Headwear', slot: 'head', hair: 'top', tags: 'medieval bishop priest clergy church', ownColour: true, mats: [['Silk', mat('silk', '#e8e0cc', { rough: 0.7 })], ['Gold', mat('gold')]], params: [P('height', 'Height', 0.14, 0.4, 0.26)], build: (f, p, m) => {
  const H = f.H, el = 0.42, N = f.low ? 16 : 36, rim = (a: number) => f.headP(a, el, 0.012), top = Math.max(f.headP(0, 1.57, 0.02).y, rim(0).y), at = (a: number, v: number, o = 0) => { const q = rim(a), k = Math.abs(Math.cos(a)), y = lerp(q.y, top + p.height * H * (0.12 + 0.88 * smooth(0.12, 1, k)), v), c = f.head().c, bulge = 1 + 0.12 * Math.sin(v * PI) - 0.1 * v; return v3(q.x * lerp(1, 0.55 + 0.45 * k * bulge, v) * (1 + o), y, c.z + (q.z - c.z) * lerp(1, 0.62, v * v) * bulge * (1 + o)); };
  f.dome('Lining', m[0], () => el, 0.01, { ears: false }); f.build('Mitre', m[0], g => g.shell(N, 5, (u, v) => at(u * 2 * PI, v), 0.006 * H, { closedU: true }), 'head', 34); f.build('Gold bands', m[1], g => { g.shell(N, 1, (u, v) => at(u * 2 * PI, v * 0.16 - 0.01, 0.03), 0.004 * H, { closedU: true }); for (const a of [0, PI]) g.shell(2, 4, (u, v) => at(a + (u - 0.5) * 0.3, 0.14 + v * 0.8, 0.035), 0.004 * H); }, 'head', 30);
  f.build('Lappets', m[0], g => { for (const s of [-1, 1]) g.shell(1, 4, (u, v) => { const q = rim(PI + s * 0.3); return v3(q.x + (u - 0.5) * 0.035 * H, q.y - (1 - v) * 0.2 * H, q.z - 0.012 * H - (1 - v) * 0.03 * H); }, 0.004 * H, { w: (_u, v) => [[f.bone('head'), 0.4 + 0.6 * v], [f.bone('spine_03'), 0.6 - 0.6 * v]] }); }, 'head', 30);
} });

def({ id: 'sleevegarters', label: 'Sleeve garters', cat: 'Accessories', slot: 'arm', tags: 'western saloon bartender historical', mats: [['Elastic', mat('silk', '#7a1f2a', { rough: 0.6 })]], build: (f, _p, m) => limbPlate(f, m[0], 'Sleeve garter', 'arm', 0.6, 0.67, (_t, H) => 0.017 * H) });

def({ id: 'alpinehat', label: 'Alpine hat with feather', cat: 'Headwear', slot: 'head', hair: 'top', tags: 'alpine mountain herder hunter bavarian historical', mats: [['Felt', mat('suede', '#3f5236')], ['Cord', mat('linen', '#c8b48a')], ['Feather', mat('linen', '#e2dccb')]], params: [P('brim', 'Brim', 0.02, 0.08, 0.045), P('feather', 'Feather', 0, 0.35, 0.18)], build: (f, p, m) => { hat(f, [m[0], m[1]], p.brim, 0.5, f.low ? 0.15 : 0.105, 0.62, 0.35); if (p.feather > 0.02) feather(f, m[2], f.headP(1.35, 0.62, 0.02), v3(0.18, 1, -0.45), v3(0, 0.1, -0.5), p.feather, 0.03); } });

def({ id: 'lederhosen', label: 'Lederhosen', cat: 'Bottoms', slot: 'bottom', also: ['sash'], tags: 'alpine mountain herder bavarian festival historical', mats: [['Leather', mat('suede', '#6b4a2c')], ['Embroidery', mat('linen', '#c9b26a')], ['Buttons', mat('bone')]], params: [P('len', 'Leg length', 0.35, 1.05, 0.78)], hip: 0.02, build: (f, p, m) => {
  f.shell(`ldh${p.len}`, 'Lederhosen', m[0], [f.below(1.62), f.leg(p.len)], { offset: legOff(f, 0.009, 0.018), smooth: 14, wrinkle: 0.006, hem: 0.006 }); limbPlate(f, m[1], 'Embroidery', 'leg', p.len - 0.07, p.len - 0.04, (_t, H) => 0.031 * H); f.belt('Waistband', m[0], 1.58, 0.045, 0.018);
  const o = Math.max(f.wear.torsoMax, 0.008) + 0.004; braces(f, m[0], 1.58, 0.034, o); f.strap('Chest strap', m[0], [[3.75, 0.66], [3.7, 0], [3.75, -0.66]], 0.06, o + 0.003, 10); f.strap('Embroidery', m[1], [[3.75, 0.4], [3.72, 0], [3.75, -0.4]], 0.024, o + 0.0085, 8);
  f.build('Buttons', m[2], g => { for (const q of [0.6, -0.6]) f.mount(g, 1.62, q, o + 0.012, () => g.at(0, 0, 0, PI / 2, 0, 0, () => g.cyl(0.012, 0.01, 0.006, f.low ? 6 : 10))); }, 'root', 20);
} });

def({ id: 'shoulderwrap', label: 'One-shoulder wrap', cat: 'Tops', slot: 'top', also: ['bottom'], tags: 'savanna africa village herder elder historical desert roman', mats: [['Cloth', mat('linen', '#a8322a')], ['Second colour', mat('linen', '#2a2430')]], params: [P('len', 'Length', 0.25, 0.9, 0.5), P('stripes', 'Stripes', 0, 1, 1)], torso: 0.02, hip: 0.024, build: (f, p, m) => {
  const slant: Field = i => 4.35 + 1.5 * (f.h.base[i * 3] + 0.9) / 1.6 - f.h.base[i * 3 + 1]; /* from under the right arm to over the left shoulder */
  f.shell('owr', 'Wrap', m[0], [f.above(1.55), slant, f.neck(5.8, 0.36), f.armhole(0.34)], { offset: topOff(f, 0.012, { body: 0.008 }), smooth: 22, wrinkle: 0.012, hem: 0.007 }); const n = 24, span = (j: number) => Array.from({ length: n }, (_, i) => [i / n, (i + 1) / n] as [number, number]).filter((_, i) => (p.stripes > 0.5 && i % 4 === 3 ? 1 : 0) === j);
  [m[0], m[1]].forEach((q, j) => { const g = span(j); if (g.length) f.skirt('Wrap skirt', q, { top: 1.8, len: p.len, flare: 0.1, out: 0.018, folds: 0.016, foldN: 8, gap: g.length === n ? undefined : g }); }); f.belt('Tucked edge', m[0], 1.78, 0.05, 0.024);
  f.strap('Shoulder fold', m[1], [[1.9, -1.1], [3.1, -0.55], [4.4, 0.25], [5.3, 0.8], [5.45, 1.6], [4.7, 2.5], [3.3, PI + 0.4], [1.9, PI + 1.0]], 0.075, 0.026, 30);
} });

def({ id: 'beadcollar', label: 'Flat bead collar', cat: 'Accessories', slot: 'jewel', tags: 'savanna africa village elder historical egypt', mats: [['Red', mat('ceramic', '#b5302a')], ['White', mat('ceramic', '#ece4d2')], ['Blue', mat('ceramic', '#2f5a9a')]], params: [P('width', 'Width', 2, 6, 4)], build: (f, p, m) => { const n = Math.round(p.width), H = f.H, o = f.wear.torsoMax + 0.008, K = f.low ? 16 : 34; for (let c = 0; c < 3; c++) f.build('Bead ring', m[c], g => { for (let r = c; r < n; r += 3) { const y = 5.55 - r * 0.13; g.shell(K, 1, (u, v) => { const a = f.anchor(y - (1 - v) * 0.12, u * 2 * PI); return f.P(a).addScaledVector(f.N(a), (o + 0.004) * H); }, 0.008 * H, { closedU: true, w: (u, v) => f.weights(f.anchor(y - (1 - v) * 0.12, u * 2 * PI)) }); } }, 'spine_03', 40); } });

def({ id: 'stripedapron', label: 'Striped butcher apron', cat: 'Accessories', slot: 'apron', tags: 'butcher fishmonger cook shop historical modern medieval', ownColour: true, mats: [['Cloth', mat('canvas', '#2f4668')], ['Stripes', mat('canvas', '#d8d2c2')], ['Strings', mat('canvas', '#2f4668')]], params: [P('len', 'Length', 0.25, 0.8, 0.5)], build: (f, p, m) => {
  const o = Math.max(f.wear.torsoMax, f.wear.hipMax) + 0.008, n = 13, a = 0.19; [m[0], m[1]].forEach((q, j) => f.skirt('Apron', q, { top: 1.8, len: p.len, flare: 0.07, out: o, folds: 0, K: 104, gap: Array.from({ length: n }, (_, i) => [lerp(-a, a, i / n), lerp(-a, a, (i + 1) / n)] as [number, number]).filter((_, i) => i % 2 === j) }));
  const bib = (j: number) => { for (let i = j; i < 7; i += 2) { const x = lerp(-0.42, 0.42, (i + 0.5) / 7); f.strap('Apron bib', m[j], [[1.8, x * 1.25], [3.2, x], [4.35, x * 0.95]], 0.0345, o, 8); } }; bib(0); bib(1);
  for (const s of [-1, 1]) f.strap('Neck string', m[2], [[4.3, s * 0.36], [5.1, s * 0.7], [5.6, s * 1.6], [5.7, s * PI * 0.98]], 0.014, o + 0.002, 16); f.belt('Waist string', m[2], 1.86, 0.016, o + 0.005);
} });

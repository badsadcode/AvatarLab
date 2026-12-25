/** Clothes of people who work with animals: riders, farriers, falconers, cowhands, vets and dog trainers. */
import { v3 } from './geo';
import { mat } from './materials';
import { lerp, smooth } from './rng';
import { P, collar, def, isNeck, legOff, limbPlate, openCoat, standCollar, topOff } from './garments';

const PI = Math.PI, SIDES = [['l', 1], ['r', -1]] as const;

def({ id: 'ridinghelm', label: 'Riding helmet', cat: 'Headwear', slot: 'head', hair: 'top', tags: 'modern rider horse equestrian jockey sport', ownColour: true, mats: [['Velvet', mat('velvet', '#1d2028')], ['Harness', mat('leather', '#2a1d16')], ['Button', mat('brushed')]], params: [P('peak', 'Peak', 0.02, 0.08, 0.045)], build: (f, p, m) => {
  const H = f.H, e = (az: number) => 0.44 - 0.1 * (0.5 - 0.5 * Math.cos(az)), o = f.low ? 0.024 : 0.018; f.dome('Shell', m[0], e, (_a, el) => o + 0.004 * smooth(0.6, 1.4, el), { ears: false, thick: 0.005 });
  f.build('Peak', m[0], g => g.shell(f.low ? 8 : 16, 2, (u, v) => { const az = lerp(-1.0, 1.0, u), q = f.headP(az, 0.45, o, false), d = v3(Math.sin(az) * 0.7, 0, Math.cos(az)); return q.addScaledVector(d, p.peak * v * Math.cos(az * 1.35) * H).add(v3(0, -0.012 * v * H, 0)); }, 0.005 * H), 'head', 40);
  f.build('Button', m[2], g => { const q = f.headP(0, 1.57, o + 0.006, false); g.at(q.x, q.y, q.z, 0, 0, 0, () => g.sphere(0.011 * H, 6, 4, 1, 0.6, 1)); }, 'head', 30);
  f.build('Chin strap', m[1], g => { for (const [, s] of SIDES) { const a = f.headP(s * 1.3, 0.36, 0.012, false), b = f.headP(s * 1.15, -0.25, 0.01, false), c = f.headP(s * 0.55, -0.72, 0.01, false), d = f.headP(0, -0.86, 0.01, false); g.tube([a, b, c, d], () => 0.0065 * H, 4, { flat: 0.4 }); } }, 'head', 40);
} });

def({ id: 'ridingjacket', label: 'Riding jacket', cat: 'Outerwear', slot: 'outer', tags: 'rider horse equestrian hunter noble historical modern formal', ownColour: true, mats: [['Cloth', mat('canvas', '#8a1f26')], ['Collar', mat('velvet', '#1f1c20')], ['Buttons', mat('gold')]], params: [P('open', 'Openness', 0.02, 0.8, 0.12), P('len', 'Tail length', 0.15, 0.5, 0.28)], torso: 0.034, hip: 0.03, build: (f, p, m) => {
  const b = Math.max(0.014, f.wear.torsoMax + 0.004), w = (y: number) => 0.05 + p.open * 0.5 + 0.34 * smooth(4.0, 5.2, y); openCoat(f, `rij${p.open}`, 'Riding jacket', m[0], { hem: 1.55, off: 0.014, collar: [], w, wr: 0.004 }); standCollar(f, m[1], 0.05, 0.014, 0.5);
  f.skirt('Jacket skirts', m[0], { top: 1.85, len: p.len, flare: 0.22, out: Math.max(0.024, b + 0.008, f.wear.hipMax + 0.006), folds: 0.006, foldN: 6, gap: [[0.012 + p.open * 0.07, 0.494], [0.506, 0.988 - p.open * 0.07]], thick: 0.005 });
  for (const [, s] of SIDES) f.strap('Lapel', m[0], [[3.7, s * (w(3.7) + 0.06)], [4.4, s * (w(4.4) + 0.14)], [5.0, s * (w(5.0) + 0.16)]], 0.06, b + 0.009, 10); f.build('Buttons', m[2], g => { for (const y of [2.2, 2.75, 3.3]) f.mount(g, y, 0.1 + p.open * 0.5, b + 0.013, () => g.at(0, 0, 0, PI / 2, 0, 0, () => g.cyl(0.009, 0.007, 0.005, f.low ? 6 : 10))); }, 'root', 20);
} });

def({ id: 'jodhpurs', label: 'Riding breeches', cat: 'Bottoms', slot: 'bottom', tags: 'rider horse equestrian jockey hunter historical modern', ownColour: true, mats: [['Cloth', mat('cotton', '#d8cdb4')], ['Knee patch', mat('suede', '#8a6a48')]], params: [P('flare', 'Thigh flare', 0, 1, 0.35)], hip: 0.012, build: (f, p, m) => {
  const len = Math.min(1.9, f.wear.bootTop + 0.12); const off = (i: number, t: Parameters<ReturnType<typeof legOff>>[1]) => { const l = t.legT[i], side = Math.max(0, Math.min(1, (Math.abs(t.base[i * 3]) - 0.55) / 0.5)); return legOff(f, 0.008, 0.002)(i, t) + 0.045 * p.flare * side * smooth(0.1, 0.4, l) * (1 - smooth(0.6, 0.95, l)); };
  f.shell(`jdp${len}`, 'Riding breeches', m[0], [f.below(1.55), f.leg(len)], { offset: off, min: 0.006, smooth: 4, wrinkle: 0.004, hem: 0.003 });
  const legT = f.h.fields.legT; f.shell(`jdk${len}`, 'Knee patch', m[1], [f.leg(Math.min(len, 1.12)), i => legT[i] - 0.8, i => f.z(i) + 0.1], { offset: (i, t) => off(i, t) + 0.006, min: 0.012, smooth: 4, wrinkle: 0.004, hem: 0.002 }, false);
} });

def({ id: 'falconglove', label: 'Falconer\'s glove', cat: 'Gloves', slot: 'forearms', tags: 'medieval falconer noble hunter bird fantasy', mats: [['Leather', mat('suede', '#8a5a34')], ['Trim', mat('leather', '#4a2c1c')]], params: [P('cuff', 'Cuff', 1.2, 1.6, 1.32)], build: (f, p, m) => {
  const left = (i: number) => (f.h.base[i * 3] > 0 ? 1 : -1), armT = f.h.fields.armT; f.shell('fgl', 'Glove', m[0], [f.armFrom(1.8), left], { offset: i => 0.0075 + 0.004 * smooth(2.1, 1.85, armT[i]), min: 0.005, smooth: 2, wrinkle: 0.002, hem: 0.003 }, false);
  limbPlate(f, m[0], 'Glove cuff', 'arm', p.cuff, 1.9, (t, H) => (0.012 + 0.024 * smooth(1.8, p.cuff, t)) * H, 0, [0, 1], [p.cuff, 1.9], ['l']); limbPlate(f, m[1], 'Glove edge', 'arm', p.cuff, p.cuff + 0.05, (_t, H) => 0.0395 * H, 0, [0, 1], [p.cuff, 1.9], ['l']);
  const r = f.limbRing('l', 'arm', p.cuff + 0.03, 16, 0.04), q = r.c.clone().addScaledVector(r.z, -r.r[8]); f.build('Tassel', m[1], g => { g.tube([q, q.clone().add(v3(0, -0.04, -0.012).multiplyScalar(f.H))], () => 0.0035 * f.H, 4); g.at(q.x, q.y - 0.075 * f.H, q.z - 0.012 * f.H, 0, 0, 0, () => g.cyl(0.013 * f.H, 0.005 * f.H, 0.038 * f.H, 6)); }, 'lowerarm_l', 30);
} });

def({ id: 'chaps', label: 'Leather chaps', cat: 'Bottoms', slot: 'apron', tags: 'western cowboy rider cattle ranch horse', mats: [['Leather', mat('suede', '#6b4326')], ['Belt', mat('leather', '#3a2418')], ['Buckle', mat('brushed')]], params: [P('fringe', 'Fringe', 0, 1, 0.7), P('flare', 'Flare', 0, 1, 0.4)], build: (f, p, m) => {
  const o = Math.max(f.wear.hipMax, 0.012) + 0.007, low = Math.min(1.88, f.wear.bootTop + 0.3), H = f.H, legT = f.h.fields.legT;
  f.shell(`chp${low}`, 'Chaps', m[0], [f.leg(low), i => legT[i] - 0.09, i => (legT[i] > 0.42 ? 1 : f.x(i) - 0.62 + legT[i] * 1.1)], { offset: (_i, t) => o + (0.008 + 0.03 * p.flare) * smooth(0.5, 1.8, t.legT[_i]), smooth: 5, wrinkle: 0.005, hem: 0.004 }, false); f.belt('Chaps belt', m[1], 1.3, 0.05, o + 0.006); f.build('Buckle', m[2], g => f.mount(g, 1.3, 0, o + 0.014, () => g.box(0.055, 0.045, 0.01, 0.004)), 'root', 20);
  for (const [, s] of SIDES) f.build('Thong', m[0], g => f.mount(g, 1.08, s * 1.15, o + 0.004, () => g.box(0.09, 0.13, 0.008, 0.003)), 'root', 20);
  if (p.fringe > 0.05) for (const [s, k] of SIDES) for (const [a, b, bone] of [[0.3, 0.96, 'thigh_'], [1.04, low - 0.06, 'calf_']] as const) f.build('Fringe', m[0], g => { const n = f.low ? 6 : 11; for (let i = 0; i < n; i++) { const t = lerp(a, b, i / (n - 1)), r = f.limbRing(s, 'leg', t, 16, 0), q = r.c.clone().addScaledVector(r.x, k * (r.r[k > 0 ? 4 : 12] + (o + 0.012 + (0.008 + 0.03 * p.flare) * smooth(0.5, 1.8, t)) * H)); g.tube([q, q.clone().add(v3(k * 0.03, -0.012, 0).multiplyScalar(H * p.fringe)), q.clone().add(v3(k * 0.042, -0.055, -0.004).multiplyScalar(H * p.fringe))], u => lerp(0.0085, 0.005, u) * H, 4, { flat: 0.35 }); } }, bone + s, 40);
} });

def({ id: 'farrierapron', label: 'Farrier\'s split apron', cat: 'Accessories', slot: 'apron', tags: 'farrier blacksmith horse medieval western modern worker', mats: [['Leather', mat('suede', '#7a5636')], ['Straps', mat('leather', '#3a2418')], ['Nails', mat('steel')]], params: [P('len', 'Length', 0.35, 0.75, 0.56)], build: (f, p, m) => {
  const o = Math.max(f.wear.torsoMax, f.wear.hipMax) + 0.009; f.skirt('Apron legs', m[0], { top: 1.62, len: p.len, flare: 0.05, out: o, folds: 0.003, gap: [[-0.2, -0.012], [0.012, 0.2]], thick: 0.005 }); f.belt('Apron belt', m[1], 1.62, 0.045, o + 0.006);
  f.build('Pocket', m[1], g => f.mount(g, 1.2, 0.95, o + 0.018, () => g.box(0.085, 0.1, 0.014, 0.004)), 'root', 30); f.build('Nails', m[2], g => f.mount(g, 1.2, 0.95, o + 0.018, () => { for (const x of [-0.024, -0.008, 0.01, 0.026]) g.at(x, 0.045, 0, 0, 0, x * 5, () => g.cyl(0.0025, 0.0035, 0.032, 4)); }), 'root', 30);
} });

def({ id: 'vettunic', label: 'Vet tunic', cat: 'Tops', slot: 'top', tags: 'vet doctor medic animal modern uniform nurse', ownColour: true, mats: [['Cloth', mat('cotton', '#3f8a7c')], ['Trim', mat('cotton', '#e4ece9')]], params: [P('hem', 'Hem', 0.4, 1.4, 0.95), P('loose', 'Looseness', 0, 1, 0.5)], torso: 0.014, hip: 0.016, build: (f, p, m) => {
  const b = 0.005 + p.loose * 0.012, o = b + 0.008; f.shell(`vtn${p.hem}`, 'Vet tunic', m[0], [f.above(p.hem), f.neck(5.55, 0.42, 0.9, 0.36), f.sleeve(0.62)], { offset: topOff(f, 0.0055, { sleeve: 0.016, body: b }), smooth: 12, wrinkle: 0.005, hem: 0.004, trim: (L, t) => (isNeck(L, t) ? collar(0.012, 0.004) : undefined) }); limbPlate(f, m[1], 'Sleeve edge', 'arm', 0.57, 0.62, (_t, H) => 0.024 * H);
  f.strap('Side closing', m[1], [[5.2, 0.62], [4.2, 0.62], [3.0, 0.62], [1.9, 0.62]], 0.009, o + 0.002, 16); f.build('Chest pocket', m[0], g => f.mount(g, 4.05, -0.55, o + 0.004, () => g.box(0.08, 0.085, 0.007, 0.002)), 'spine_02', 30); f.build('Pocket edge', m[1], g => f.mount(g, 4.05, -0.55, o + 0.006, () => g.at(0, 0.036, 0, 0, 0, 0, () => g.box(0.08, 0.009, 0.007, 0.001))), 'spine_02', 30);
} });

def({ id: 'bitesleeve', label: 'Dog trainer\'s bite sleeve', cat: 'Armour', slot: 'forearms', tags: 'dog trainer police military modern', mats: [['Jute', mat('canvas', '#b59a6a')], ['Straps', mat('nylon', '#23262b')]], params: [P('bulk', 'Thickness', 0.5, 1.5, 1)], build: (f, p, m) => {
  const k = 0.034 * p.bulk; limbPlate(f, m[0], 'Sleeve, forearm', 'arm', 1.04, 1.97, (t, H) => (k + 0.008 * Math.sin((t - 1.04) * 3.4)) * H, 0, [0, 1], [1.04, 1.97], ['l']); limbPlate(f, m[0], 'Sleeve, upper arm', 'arm', 0.42, 0.97, (_t, H) => (k * 0.82) * H, 0, [0, 1], [0.42, 0.97], ['l']); for (const t of [1.2, 1.7]) limbPlate(f, m[1], 'Strap', 'arm', t, t + 0.06, (_t, H) => (k + 0.0125) * H, 0, [0, 1], [1.04, 1.97], ['l']); limbPlate(f, m[1], 'Strap', 'arm', 0.62, 0.69, (_t, H) => (k * 0.82 + 0.004) * H, 0, [0, 1], [0.42, 0.97], ['l']);
} });

def({ id: 'sheepskinvest', label: 'Sheepskin vest', cat: 'Outerwear', slot: 'outer', tags: 'shepherd herder medieval mountain village winter fantasy western', mats: [['Suede', mat('suede', '#8a6440')], ['Fleece', mat('fur', '#e2d6bd')]], params: [P('open', 'Openness', 0.05, 1, 0.35)], torso: 0.036, hip: 0.03, build: (f, p, m) => {
  const b = Math.max(0.014, f.wear.torsoMax + 0.005), w = () => 0.08 + p.open * 0.4; f.shell(`shv${p.open}`, 'Sheepskin vest', m[0], [f.above(0.95), f.neck(5.7, 0.3, 0.6, 0.5), f.armhole(0.42), f.open(w)], { offset: b, smooth: 13, hem: 0.01 }, true, true);
  const rim = b + 0.012; for (const [, s] of SIDES) f.strap('Fleece edge', m[1], [[1.05, s * (w() + 0.03)], [2.4, s * (w() + 0.03)], [3.8, s * (w() + 0.03)], [4.9, s * (w() + 0.12)], [5.5, s * 0.95], [5.68, s * 1.7]], 0.045, rim, 22); f.belt('Fleece hem', m[1], 1.0, 0.045, Math.max(rim, f.wear.hipMax + 0.012)); f.build('Fleece collar', m[1], g => { const H = f.H; g.tube(Array.from({ length: 11 }, (_, i) => { const az = lerp(0.95, 2 * PI - 0.95, i / 10), a = f.anchor(5.68 - 0.2 * (Math.cos(az) * 0.5 + 0.5), az); return f.P(a).addScaledVector(f.N(a), (b + 0.012) * H); }), t => (0.02 + 0.005 * Math.sin(t * 40)) * H, 6); }, 'spine_03', 40);
} });

def({ id: 'treatpouch', label: 'Treat pouch and leads', cat: 'Accessories', slot: 'waist', tags: 'dog trainer walker modern animal', mats: [['Pouch', mat('nylon', '#c8502a')], ['Belt', mat('nylon', '#23262b')], ['Lead', mat('nylon', '#2f6fa8')], ['Clips', mat('brushed')]], build: (f, _p, m) => {
  const o = Math.max(f.wear.hipMax, f.wear.torsoMax) + 0.005; f.belt('Belt', m[1], 1.45, 0.035, o); f.build('Pouch', m[0], g => f.mount(g, 1.25, -0.95, o + 0.034, () => { g.box(0.12, 0.13, 0.058, 0.016); g.at(0, 0.055, 0.008, 0.2, 0, 0, () => g.box(0.126, 0.03, 0.064, 0.008)); }), 'root', 20);
  f.build('Lead', m[2], g => f.mount(g, 1.3, 0.95, o + 0.014, () => { for (const [x, l] of [[-0.012, 0.15], [0.014, 0.12]]) g.tube([v3(x, 0.02, 0), v3(x - 0.028, -l * 0.5, 0.006), v3(x, -l, 0), v3(x + 0.028, -l * 0.5, 0.006), v3(x, 0.02, 0)], () => 0.006, 4, { flat: 0.5 }); }), 'root', 20); f.build('Clip', m[3], g => f.mount(g, 1.34, 0.95, o + 0.018, () => g.box(0.018, 0.034, 0.01, 0.002)), 'root', 20);
} });

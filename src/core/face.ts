/** Face kit of the chunky base: interchangeable eyes, noses, ears, brows and mouths, with blend shapes for expressions. */
import { Matrix4, Vector3 } from 'three';
import type { BodyState } from './body';
import type { MatInst, Part, Recipe } from './types';
import { Builder, v3 } from './geo';
import { blockHead } from './block';
import { shadeLow } from './facet';
import { mat, mixHex, shade } from './materials';
import { lerp } from './rng';

export const FACE_KIT = {
  eyes: { square: 'Square', tall: 'Tall', wide: 'Wide', round: 'Round', whites: 'With whites', angry: 'Fierce', almond: 'Slanted', sleepy: 'Sleepy', glow: 'Glowing', big: 'Oversized', slits: 'Slits', none: 'None at all' },
  nose: { box: 'Block', small: 'Small', wide: 'Broad', pointy: 'Pointed', hook: 'Hooked', snout: 'Snout', flat: 'Flat', bulb: 'Bulbous', long: 'Long and drooping', hollow: 'Missing', none: 'None' },
  ears: { block: 'Block', small: 'Small', elf: 'Elven', elflong: 'Long elven', orc: 'Orcish', goblin: 'Huge goblin', torn: 'Torn', none: 'None' },
  brows: { none: 'None', flat: 'Straight', thick: 'Bushy', angry: 'Angry', worried: 'Worried', arched: 'Arched', mono: 'Unibrow', ridge: 'Bone ridge' },
  mouth: { none: 'None', line: 'Neutral', smile: 'Smile', frown: 'Frown', open: 'Open', grin: 'Toothy grin', underbite: 'Underbite', tusks: 'Tusked underbite', stitched: 'Stitched' },
} as const;
export function skinMat(r: Recipe): MatInst {
  const t = { human: 'skin', green: 'skin', smooth: 'skin', rotten: 'rotskin', scales: 'scaleskin', bark: 'barkskin' }[r.skin.type] ?? 'skin';
  return { type: t, color: r.skin.tone, color2: t === 'skin' ? mixHex(shade(r.skin.tone, 0.86), r.skin.accent, 0.22 + 0.2 * r.skin.blush) : r.skin.accent, rough: 0.45 + r.skin.rough * 0.5, wear: r.skin.dirt * 0.8, bump: r.skin.detail * 0.6 };
}
export const headMatrix = (b: BodyState) => { const J = (b.human as any).shape ? headJoint(b.recipe) : v3(), k = b.scale * b.headScale, o = b.bones[b.boneIndex.head].bindPos; return new Matrix4().makeTranslation(o.x, o.y, o.z).multiply(new Matrix4().makeScale(k, k, k)).multiply(new Matrix4().makeTranslation(-J.x, -J.y, -J.z)); };
const headJoint = (_r: Recipe) => v3(0, 6.5, 0.3);
type P2 = [number, number];
/** closed loft through same-sized sections with caps; winding fixes itself */
export function loft(g: Builder, sec: Vector3[][], capA = true, capB = true) {
  const i0 = g.idx.length, n = sec[0].length; let L = 0; const rows = sec.map((s, j) => { if (j) L += s[0].distanceTo(sec[j - 1][0]); let u = 0; return Array.from({ length: n + 1 }, (_, i) => { const id = g.vert(s[i % n], u * 0.1, L * 0.1); u += s[i % n].distanceTo(s[(i + 1) % n]); return id; }); });
  for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < n; i++) g.quad(rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]);
  const cap = (s: Vector3[], rev: boolean) => { const ids = s.map(p => g.vert(p, p.x * 0.1, p.y * 0.1)); for (let i = 1; i + 1 < n; i++) rev ? g.tri(ids[0], ids[i + 1], ids[i]) : g.tri(ids[0], ids[i], ids[i + 1]); };
  if (capA) cap(sec[0], true); if (capB) cap(sec[sec.length - 1], false);
  let vol = 0; const v = (i: number) => v3(g.pos[i * 3], g.pos[i * 3 + 1], g.pos[i * 3 + 2]), c = v(g.idx[i0]); for (let i = i0; i < g.idx.length; i += 3) vol += v(g.idx[i]).sub(c).dot(v(g.idx[i + 1]).sub(c).cross(v(g.idx[i + 2]).sub(c)));
  if (vol < 0) for (let i = i0; i < g.idx.length; i += 3) { const t = g.idx[i + 1]; g.idx[i + 1] = g.idx[i + 2]; g.idx[i + 2] = t; } return g;
}
const rect = (x0: number, x1: number, y0: number, y1: number, z: number, z2 = z) => [v3(x0, y0, z), v3(x1, y0, z), v3(x1, y1, z2), v3(x0, y1, z2)];
/** flat plate with a small chamfer, sitting on the face plane */
function plate(g: Builder, o: P2[], z: (y: number) => number, depth: number, sink = 0.05) { const cx = o.reduce((a, p) => a + p[0], 0) / o.length, cy = o.reduce((a, p) => a + p[1], 0) / o.length; loft(g, [o.map(p => v3(p[0], p[1], z(p[1]) - sink)), o.map(p => v3(p[0], p[1], z(p[1]) + depth * 0.6)), o.map(p => v3(lerp(p[0], cx, 0.1), lerp(p[1], cy, 0.1), z(p[1]) + depth))]); }
const box2 = (cx: number, cy: number, w: number, h: number, tilt = 0): P2[] => [[-w, -h], [w, -h], [w, h], [-w, h]].map(([x, y]) => [cx + x, cy + y + x * tilt]);

/** ear shapes in head space, right-hand side mirrored: [outline points (out, up, back)], thickness */
const EARS: Record<string, { out: [number, number, number][]; t: number; inner?: [number, number, number][] }> = {
  block: { out: [[0, -0.27, 0], [0.17, -0.22, 0.04], [0.2, 0.22, 0.06], [0, 0.3, 0]], t: 0.3 },
  small: { out: [[0, -0.17, 0], [0.12, -0.13, 0.03], [0.14, 0.15, 0.04], [0, 0.2, 0]], t: 0.22 },
  elf: { out: [[0, -0.24, 0], [0.16, -0.18, 0.06], [0.24, 0.12, 0.16], [0.34, 0.72, 0.42], [0, 0.28, 0]], t: 0.2 },
  elflong: { out: [[0, -0.22, 0], [0.24, -0.16, 0.1], [0.62, 0.12, 0.3], [1.15, 0.5, 0.62], [0.4, 0.3, 0.2], [0, 0.26, 0]], t: 0.18 },
  orc: { out: [[0, -0.24, 0], [0.24, -0.16, 0.08], [0.42, 0.08, 0.16], [0.62, 0.46, 0.28], [0.24, 0.34, 0.1], [0, 0.26, 0]], t: 0.24, inner: [[0.06, -0.12, 0.02], [0.24, -0.06, 0.09], [0.44, 0.27, 0.19], [0.1, 0.18, 0.04]] },
  goblin: { out: [[0, -0.3, 0], [0.42, -0.34, 0.1], [0.98, -0.12, 0.26], [1.75, 0.34, 0.55], [1.02, 0.44, 0.3], [0.45, 0.46, 0.1], [0, 0.34, 0]], t: 0.2, inner: [[0.08, -0.18, 0.02], [0.44, -0.2, 0.1], [0.95, -0.02, 0.25], [1.4, 0.25, 0.42], [0.96, 0.32, 0.28], [0.42, 0.32, 0.1], [0.1, 0.22, 0.02]] },
  torn: { out: [[0, -0.24, 0], [0.15, -0.2, 0.04], [0.1, 0.0, 0.03], [0.2, 0.08, 0.05], [0.08, 0.2, 0.02], [0, 0.24, 0]], t: 0.26 },
};
/** corners of the ears that hats have to clear, in bind space */
export function earHull(b: BodyState): Vector3[] { if (b.human.kind !== 'block' || !['block', 'small', 'torn'].includes(b.recipe.face.ears)) return []; const D = blockHead(b.recipe), M = headMatrix(b), out: Vector3[] = []; for (const s of [1, -1]) for (const y of [-0.2, 0.05, 0.26]) for (const z of [-0.1, 0.15]) out.push(v3(s * (D.sideX(D.eyeY) + 0.2), D.eyeY + y, 0.4 + z).applyMatrix4(M)); return out; }

export function faceParts(b: BodyState): Part[] {
  const r = b.recipe, D = blockHead(r), M = headMatrix(b), F = r.face, H = b.boneIndex.head, out: Part[] = [], skin = skinMat(r), X = r.morph, k = (id: string) => X['b_' + id] ?? 0;
  type Mo = Record<string, (p: Vector3) => Vector3>; // expression -> moved point (head space)
  const make = (id: string, name: string, kind: Part['kind'], m: MatInst, fn: (g: Builder) => void, mo?: Mo, bone = H) => {
    const g = new Builder(bone); fn(g); if (!g.idx.length) return; let p = shadeLow(g.toPart(id, name, kind, { kind: 'surface', name, mat: m }, 12), r.mesh.smooth, 12, 50);
    const N = p.position.length, morphs: Part['morphs'] = []; const base = p.position.slice(); if (mo) for (const e in mo) { const d = new Float32Array(N); let any = false; for (let i = 0; i < N; i += 3) { const v = v3(base[i], base[i + 1], base[i + 2]), q = mo[e](v.clone()).sub(v); if (q.lengthSq() > 1e-9) any = true; d[i] = q.x; d[i + 1] = q.y; d[i + 2] = q.z; } if (any) morphs.push({ name: e, position: d }); const w = r.expression[e] || 0; if (w) for (let i = 0; i < N; i++) p.position[i] += d[i] * w; }
    const kk = b.scale * b.headScale; for (let i = 0; i < N; i += 3) { const q = v3(p.position[i], p.position[i + 1], p.position[i + 2]).applyMatrix4(M); p.position[i] = q.x; p.position[i + 1] = q.y; p.position[i + 2] = q.z; } for (const q of morphs) for (let i = 0; i < N; i++) q.position[i] *= kk;
    p = { ...p, morphs: morphs.length ? morphs : undefined }; out.push(p); };
  const z = D.faceZ, eyS = 1 + 0.45 * k('eyeS'), sides = [1, -1];
  // ---- eyes
  const dark = mat('eye', shade(r.eyes.color, 0.28), { color2: shade(r.eyes.color, 0.2) }), eyeShape = (s: number, sc = 1): P2[] => { const q = (a: P2[]) => a.map(([x, y]) => [s * D.eyeX + s * x * eyS * sc, D.eyeY + y * eyS * sc] as P2); switch (F.eyes) { // x grows outwards
    case 'tall': return q([[-0.09, -0.2], [0.09, -0.2], [0.09, 0.2], [-0.09, 0.2]]); case 'wide': return q([[-0.17, -0.09], [0.17, -0.09], [0.17, 0.09], [-0.17, 0.09]]); case 'round': return q(Array.from({ length: 8 }, (_, i) => { const a = (i + 0.5) / 8 * Math.PI * 2; return [Math.cos(a) * 0.16, Math.sin(a) * 0.17] as P2; }));
    case 'angry': return q([[-0.17, -0.1], [0.13, -0.1], [0.16, 0.12], [-0.17, -0.0]]); case 'almond': return q([[-0.2, -0.08], [-0.04, -0.11], [0.15, 0.02], [0.23, 0.16], [0.02, 0.1], [-0.17, 0.0]]); case 'sleepy': return q([[-0.14, -0.1], [0.14, -0.1], [0.14, 0.02], [-0.14, 0.02]]);
    case 'big': return q([[-0.27, -0.16], [-0.12, -0.24], [0.1, -0.12], [0.33, 0.18], [0.28, 0.32], [0.04, 0.22], [-0.2, 0.03]]); case 'slits': return q([[-0.17, -0.035], [0.17, 0.005], [0.17, 0.055], [-0.17, 0.025]]); case 'whites': return q([[-0.17, -0.13], [0.17, -0.13], [0.17, 0.13], [-0.17, 0.13]]); default: return q([[-0.11, -0.13], [0.11, -0.13], [0.11, 0.13], [-0.11, 0.13]]); } };
  const lid = (side: number, f: number, dy = 0) => (p: Vector3) => { if (p.x * side < 0) return p; p.y = D.eyeY + dy + (p.y - D.eyeY) * f; return p; }, both = (f: number) => (p: Vector3) => { p.y = D.eyeY + (p.y - D.eyeY) * f; return p; };
  const em: Mo = { blink_L: lid(1, 0.08, -0.03), blink_R: lid(-1, 0.08, -0.03), eyesWide: both(1.4), squint: both(0.45) };
  if (F.eyes === 'none') { /* nothing looks back */ }
  else if (F.eyes === 'glow') make('eyes', 'Eyes', 'eyes', mat('glow', r.eyes.color, { emissive: 0.5 + 0.35 * r.eyes.glow }), g => sides.forEach(s => plate(g, eyeShape(s), z, 0.035)), em);
  else if (F.eyes === 'whites') { make('eyes', 'Eyes', 'eyes', mat('eye', r.eyes.sclera), g => sides.forEach(s => plate(g, eyeShape(s), z, 0.03)), em); const iris: P2[] = [[-0.085, -0.1], [0.085, -0.1], [0.085, 0.1], [-0.085, 0.1]]; make('iris', 'Irises', 'eyes', mat('eye', r.eyes.color, { emissive: r.eyes.glow }), g => sides.forEach(s => plate(g, iris.map(([x, y]) => [s * D.eyeX + x * eyS, D.eyeY + y * eyS]), z, 0.045)), em); if (r.eyes.pupil !== 'none') { const w = r.eyes.pupil === 'slit' ? 0.02 : 0.042; make('pupil', 'Pupils', 'eyes', mat('eye', '#0c0a09'), g => sides.forEach(s => plate(g, box2(s * D.eyeX, D.eyeY, w * eyS, 0.055 * eyS), z, 0.056)), em); } }
  else make('eyes', 'Eyes', 'eyes', { ...dark, emissive: r.eyes.glow, color: r.eyes.glow > 0.05 ? r.eyes.color : dark.color }, g => sides.forEach(s => plate(g, eyeShape(s), z, 0.03)), em);
  // ---- nose
  const nS = 1 + 0.45 * k('noseS'), nW = 1 + 0.5 * k('noseW'), ny = D.noseY, zn = z(ny); const nose = (g: Builder) => { const S = (w: number, y0: number, y1: number, d0: number, d1: number) => rect(-w * nS * nW, w * nS * nW, ny + y0 * nS, ny + y1 * nS, zn + d0 * nS, zn + d1 * nS);
    switch (F.nose) { case 'none': case 'hollow': return; case 'small': loft(g, [S(0.13, -0.12, 0.12, -0.05, -0.05), S(0.11, -0.1, 0.05, 0.15, 0.07)]); break; case 'wide': loft(g, [S(0.27, -0.18, 0.24, -0.05, -0.05), S(0.25, -0.17, 0.02, 0.22, 0.15), S(0.17, -0.12, -0.04, 0.27, 0.22)]); break; case 'pointy': loft(g, [S(0.17, -0.14, 0.36, -0.05, -0.05), S(0.12, -0.13, 0.05, 0.27, 0.18), S(0.05, -0.17, -0.07, 0.56, 0.5)]); break;
      case 'hook': loft(g, [S(0.17, -0.16, 0.42, -0.05, -0.05), S(0.13, -0.1, 0.22, 0.3, 0.2), S(0.08, -0.3, -0.12, 0.36, 0.42)]); break; case 'snout': loft(g, [S(0.34, -0.26, 0.24, -0.05, -0.05), S(0.29, -0.22, 0.14, 0.3, 0.26), S(0.27, -0.2, 0.11, 0.36, 0.32)]); break; case 'flat': loft(g, [S(0.2, -0.1, 0.1, -0.05, -0.05), S(0.17, -0.08, 0.05, 0.07, 0.05)]); break;
      case 'bulb': loft(g, [S(0.16, 0.0, 0.34, -0.05, -0.05), S(0.17, -0.12, 0.22, 0.2, 0.16), S(0.3, -0.27, 0.13, 0.3, 0.27), S(0.31, -0.29, 0.1, 0.47, 0.43), S(0.2, -0.22, 0.02, 0.58, 0.54)]); break;
      case 'long': loft(g, [S(0.17, -0.06, 0.4, -0.05, -0.05), S(0.15, -0.12, 0.24, 0.3, 0.22), S(0.16, -0.32, 0.02, 0.56, 0.46), S(0.2, -0.55, -0.2, 0.62, 0.62), S(0.12, -0.62, -0.36, 0.56, 0.66)]); break;
      default: loft(g, [S(0.18, -0.16, 0.24, -0.05, -0.05), S(0.17, -0.155, 0.1, 0.2, 0.13), S(0.13, -0.12, 0.03, 0.26, 0.21)]); } };
  make('nose', 'Nose', 'feature', skin, nose, { snarl: p => { p.y += 0.05; return p; } });
  if (F.nose === 'hollow') make('nose', 'Nasal cavity', 'feature', mat('skin', shade(r.skin.accent, 0.35)), g => plate(g, [[-0.14, ny - 0.14], [0.14, ny - 0.14], [0.04, ny + 0.2], [-0.04, ny + 0.2]], z, 0.012)); if (F.nose === 'snout') make('nostrils', 'Nostrils', 'feature', mat('skin', shade(r.skin.accent, 0.4)), g => sides.forEach(s => plate(g, box2(s * 0.12 * nS * nW, ny - 0.05, 0.05 * nS, 0.06 * nS), () => zn + 0.34 * nS, 0.02)));
  // ---- ears
  const E = EARS[F.ears]; if (E) { const eS = 1 + 0.6 * k('earS'), y0 = D.eyeY - 0.02 + 0.3 * k('earY'), x0 = D.sideX(D.eyeY) - 0.08, z0 = 0.5; const pt = (s: number, [o, u, bk]: [number, number, number], dz: number) => v3(s * (x0 + o * eS + (o > 0 ? 0.08 : 0)), y0 + u * eS, z0 - bk * eS + dz);
    make('ears', 'Ears', 'feature', skin, g => sides.forEach(s => { const c = E.out; const taper = (p: [number, number, number]) => 1 - 0.75 * Math.min(1, p[0] / 1.2); loft(g, [c.map(p => pt(s, p, -E.t * 0.5 * taper(p))), c.map(p => pt(s, p, E.t * 0.5 * taper(p)))]); }));
    if (E.inner) make('earinner', 'Inner ears', 'feature', mat('skin', mixHex(r.skin.tone, r.skin.accent, 0.75), { color2: r.skin.accent }), g => sides.forEach(s => { const c = E.inner!, tp = (p: [number, number, number]) => 1 - 0.75 * Math.min(1, p[0] / 1.2); loft(g, [c.map(p => pt(s, p, 0)), c.map(p => pt(s, p, E.t * 0.5 * tp(p) + 0.025))]); })); }
  // ---- brows
  const by = D.eyeY + 0.26 * eyS + 0.14 * k('browY'), bt = r.brows.thickness, bh = 0.055 * bt, bw = 0.21, tilt = { angry: 0.42, worried: -0.4, arched: -0.12 }[F.brows as string] ?? 0; const bm: Mo = { browsUp: p => { p.y += 0.12; return p; }, browsDown: p => { p.y -= 0.09 * (1.5 - Math.abs(p.x) / D.w); return p; }, browsSad: p => { p.y += 0.2 * (0.8 - Math.abs(p.x) / D.w); return p; } };
  if (F.brows === 'ridge') make('brows', 'Brow ridge', 'feature', skin, g => sides.forEach(s => { const w = D.w * 0.9, y = D.eyeY + 0.2, q = (zz: number, y0: number, y1: number, g0 = 0) => [v3(0, y - 0.1 + y0, z(y) + zz), v3(s * w, y + 0.1 + y0 + g0, z(y) + zz - 0.06), v3(s * w, y + 0.24 + y1, z(y) + zz - 0.08), v3(0, y + 0.14 + y1, z(y) + zz)]; loft(g, [q(-0.12, 0, 0.12), q(0.17, 0, 0.02), q(0.21, 0.06, -0.05)]); }), bm);
  else if (F.brows !== 'none') make('brows', 'Eyebrows', 'hair', mat('hairsolid', r.brows.color), g => { if (F.brows === 'mono') { plate(g, box2(0, by, D.eyeX + bw, bh * 1.2), z, 0.06); return; } const h2 = F.brows === 'thick' ? bh * 1.9 : bh; sides.forEach(s => { const o: P2[] = [[-bw, -h2], [bw, -h2], [bw, h2], [-bw, h2]].map(([x, y]) => [s * D.eyeX + s * x, by + y + x * tilt]); plate(g, F.brows === 'arched' ? [o[0], [s * D.eyeX, by - h2 + 0.09], o[1], o[2], [s * D.eyeX, by + h2 + 0.09], o[3]] : o, z, F.brows === 'thick' ? 0.09 : 0.055); }); }, bm);
  // ---- mouth
  const my = D.mouthY, mw = 0.3 * (1 + 0.5 * k('mouthW')), lipC = mixHex(shade(r.skin.tone, 0.45), r.skin.accent, 0.35), J = b.boneIndex.jaw, dy = (p: Vector3, a: number) => { p.y += a * ((Math.abs(p.x) / mw) ** 2 - 0.35); return p; }; const mm: Mo = { smile: p => dy(p, 0.13), frown: p => dy(p, -0.13), mouthOpen: p => { p.y = my + (p.y - my) * 3.4 - 0.06; return p; }, pucker: p => { p.x *= 0.45; p.y = my + (p.y - my) * 1.6; return p; }, stretch: p => { p.x *= 1.35; return p; } };
  const curve = (a: number, h: number): P2[] => { const xs = [-1, -0.5, 0, 0.5, 1], f = (x: number) => my + a * (x * x - 0.35); return [...xs.map(x => [x * mw, f(x) - h] as P2), ...xs.slice().reverse().map(x => [x * mw, f(x) + h] as P2)]; };
  const strip = (g: Builder, o: P2[], d: number) => { const n = o.length / 2; for (let i = 0; i < n - 1; i++) plate(g, [o[i], o[i + 1], o[2 * n - 2 - i], o[2 * n - 1 - i]], z, d); };
  if (F.mouth !== 'none') { const teeth = mat('bone', r.skin.type === 'rotten' ? '#9c8d5a' : '#e4d9bd'); if (['line', 'smile', 'frown', 'stitched'].includes(F.mouth)) make('mouth', 'Mouth', 'mouth', mat('skin', lipC), g => strip(g, curve(F.mouth === 'smile' ? 0.13 : F.mouth === 'frown' ? -0.13 : 0, 0.028), 0.02), mm, J);
    if (F.mouth === 'stitched') make('stitches', 'Stitches', 'mouth', mat('canvas', '#1c1613'), g => { for (let i = -2; i <= 2; i++) plate(g, box2(i * mw * 0.4, my, 0.016, 0.085), z, 0.035); }, mm, J);
    if (F.mouth === 'open' || F.mouth === 'grin') { make('mouth', 'Mouth', 'mouth', mat('skin', shade(lipC, 0.45)), g => plate(g, F.mouth === 'grin' ? [[-mw, my + 0.1], [-mw * 0.6, my - 0.13], [mw * 0.6, my - 0.13], [mw, my + 0.1]] : [[-mw * 0.7, my - 0.14], [mw * 0.7, my - 0.14], [mw * 0.75, my + 0.12], [-mw * 0.75, my + 0.12]], z, 0.02), mm, J); make('teeth', 'Teeth', 'mouth', teeth, g => { const n = 5, w = mw * (F.mouth === 'grin' ? 0.8 : 0.62); for (let i = 0; i < n; i++) plate(g, box2(-w + (2 * w * (i + 0.5)) / n, my + (F.mouth === 'grin' ? 0.02 : 0.075), w / n * 0.88, F.mouth === 'grin' ? 0.075 : 0.045), z, 0.036); }, mm); }
    if (F.mouth === 'underbite' || F.mouth === 'tusks') { make('mouth', 'Mouth', 'mouth', mat('skin', lipC), g => strip(g, curve(-0.05, 0.03), 0.02), undefined, J); make('lip', 'Lower lip', 'feature', skin, g => { const w = mw * 1.5; loft(g, [rect(-w, w, my - 0.3, my - 0.01, z(my) - 0.1), rect(-w * 0.95, w * 0.95, my - 0.24, my - 0.03, z(my) + 0.14, z(my) + 0.17), rect(-w * 0.85, w * 0.85, my - 0.18, my - 0.05, z(my) + 0.18, z(my) + 0.2)]); }, undefined, J);
      if (F.mouth === 'tusks') make('tusks', 'Tusks', 'feature', teeth, g => sides.forEach(s => { const x = s * mw * 1.02, q = (y: number, w: number, zz: number, dx = 0) => rect(x + s * dx - w, x + s * dx + w, 0, 0, 0).map((_, i) => v3(x + s * dx + [-w, w, w, -w][i], y, z(my) + zz + [w, w, -w, -w][i])); loft(g, [q(my - 0.1, 0.075, 0.12), q(my + 0.08, 0.075, 0.15, 0.015), q(my + 0.24, 0.012, 0.17, 0.03)]); }), undefined, J); } }
  return out;
}

/** Body, eyes, mouth and lash parts. */
import { Vector3 } from 'three';
import type { BodyState } from './body';
import { quadNormals } from './body';
import type { Part } from './types';
import type { Human, SubMesh } from './human';
import { shadeLow } from './facet';
import { faceParts, skinMat } from './face';
import { EXPRESSIONS } from './sliders';
import { Builder, v3 } from './geo';

function fromSub(b: BodyState, key: 'body' | 'teeth' | 'tongue' | 'lashes', skip?: (srcs: number[]) => boolean) {
  const h = b.human, { src, uv, quads } = (h.mesh as Record<string, SubMesh>)[key], N = key === 'body' ? b.nrm : quadNormals(b.pos, Uint16Array.from(quads, q => src[q]), h.n);
  const map = new Int32Array(src.length).fill(-1), order: number[] = [], idx: number[] = [];
  const get = (r: number) => { if (map[r] < 0) { map[r] = order.length; order.push(r); } return map[r]; };
  for (let i = 0; i < quads.length; i += 4) { const q = [quads[i], quads[i + 1], quads[i + 2], quads[i + 3]]; if (skip?.(q.map(r => src[r]))) continue; const [a, c, d, e] = q.map(get); idx.push(a, c, d, a, d, e); }
  const n = order.length, position = new Float32Array(n * 3), normal = new Float32Array(n * 3), U = new Float32Array(n * 2), skinIndex = new Uint8Array(n * 4), skinWeight = new Float32Array(n * 4);
  order.forEach((r, i) => { const s = src[r]; for (let c = 0; c < 3; c++) { position[i * 3 + c] = b.pos[s * 3 + c]; normal[i * 3 + c] = N[s * 3 + c]; } U[i * 2] = uv[r * 2]; U[i * 2 + 1] = uv[r * 2 + 1]; for (let c = 0; c < 4; c++) { skinIndex[i * 4 + c] = h.skinIndex[s * 4 + c]; skinWeight[i * 4 + c] = h.skinWeight[s * 4 + c]; } });
  return { position, normal, uv: U, index: new Uint32Array(idx), skinIndex, skinWeight, srcOf: order.map(r => src[r]) };
}
export function bodyParts(b: BodyState, covered: Uint8Array | null, withMorphs: boolean): Part[] {
  const out: Part[] = [], h = b.human as Human, r = b.recipe;
  if (b.human.kind === 'block') { const p = fromSub(b, 'body', covered ? s => s.every(i => covered[i]) : undefined); if (p.index.length) out.push(shadeLow({ id: 'body', name: 'Body', kind: 'body', material: { kind: 'surface', name: 'Skin', mat: skinMat(r) }, ...p }, r.mesh.smooth, 8, 80)); out.push(...faceParts(b)); return out; }
  const body = fromSub(b, 'body', covered ? s => s.every(i => covered[i]) : undefined);
  const morphsFor = (srcOf: number[]) => EXPRESSIONS.map(e => {
    const acc = new Float32Array(h.n * 3), k = b.scale * b.headScale; for (const [t, w] of e.parts) h.apply(acc, t, w);
    const p = new Float32Array(srcOf.length * 3); let any = false; srcOf.forEach((s, i) => { for (let c = 0; c < 3; c++) { const v = acc[s * 3 + c] * k; p[i * 3 + c] = v; if (Math.abs(v) > 1e-5) any = true; } }); return any ? { name: e.id, position: p } : null; }).filter(Boolean) as Part['morphs'];
  if (body.index.length) out.push({ id: 'body', name: 'Body', kind: 'body', material: { kind: 'skin', name: 'Skin' }, morphs: withMorphs ? morphsFor(body.srcOf) : undefined, ...body });
  const t = fromSub(b, 'teeth'), tg = fromSub(b, 'tongue');
  out.push({ id: 'teeth', name: 'Teeth', kind: 'mouth', material: { kind: 'teeth', name: 'Teeth' }, morphs: withMorphs ? morphsFor(t.srcOf) : undefined, ...t }, { id: 'tongue', name: 'Tongue', kind: 'mouth', material: { kind: 'teeth', name: 'Tongue' }, morphs: withMorphs ? morphsFor(tg.srcOf) : undefined, ...tg });
  if (r.style !== 'lowpoly') { const l = fromSub(b, 'lashes'); // map every lash strip onto 0..1
    out.push({ id: 'lashes', name: 'Eyelashes', kind: 'lashes', material: { kind: 'lash', name: 'Eyelashes', doubleSided: true, alpha: true }, morphs: withMorphs ? morphsFor(l.srcOf) : undefined, ...l }); }
  out.push(eyes(b)); return out;
}
/** clean sphere eyes with a corneal bulge, fitted to the morphed sockets */
function eyes(b: BodyState): Part {
  const B = new Builder(), h = b.human, low = b.recipe.style === 'lowpoly', nu = low ? 10 : 24, ang = low ? [0, 0.3, 0.62, 1.1, 1.7, Math.PI] : [0, 0.16, 0.3, 0.42, 0.5, 0.62, 0.8, 1.05, 1.35, 1.75, 2.3, Math.PI];
  for (const [s, a, z] of [['l', 14598, 14669], ['r', 14670, 14741]] as const) {
    const c = new Vector3(); for (let i = a; i <= z; i++) c.add(v3(b.pos[i * 3], b.pos[i * 3 + 1], b.pos[i * 3 + 2])); c.divideScalar(z - a + 1);
    let R = 0; for (let i = a; i <= z; i++) R += c.distanceTo(v3(b.pos[i * 3], b.pos[i * 3 + 1], b.pos[i * 3 + 2])); R /= z - a + 1; B.bone = h.boneIndex['eye_' + s];
    B.grid(nu, ang.length - 1, (u, v) => { const e = ang[Math.round(v * (ang.length - 1))], p = u * Math.PI * 2, r = R * (1 + 0.045 * Math.max(0, 1 - (e / 0.5) ** 2)); return c.clone().add(v3(Math.cos(p) * Math.sin(e) * r, Math.sin(p) * Math.sin(e) * r, Math.cos(e) * r)); },
      { uv: (u, v) => { const e = ang[Math.round(v * (ang.length - 1))] / Math.PI, p = u * Math.PI * 2; return [0.5 + Math.cos(p) * e * 0.5, 0.5 + Math.sin(p) * e * 0.5]; }, flip: true });
  }
  return B.toPart('eyes', 'Eyes', 'eyes', { kind: 'eye', name: 'Eyes' }, 60);
}

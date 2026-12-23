/** Nothing may be inside out: engines hide back faces, so a flipped piece shows its far side and is lit the wrong way round. One file per style, because vitest runs files side by side. */
import { expect, it } from 'vitest';
import { generate } from '../../src/core/archetypes';
import { EQUIPMENT } from '../../src/core/equipment';
import { FACE_KIT } from '../../src/core/face';
import { FEATURES } from '../../src/core/features';
import { BEARD_STYLES, HAIR_STYLES } from '../../src/core/hair';
import type { Part, Recipe, StyleId } from '../../src/core/types';
import { GARMENTS } from '../../src/core/wardrobe';
import { build } from '../util';

/** connected pieces whose enclosed volume is negative. Single sheets drawn from both sides do not count. */
function insideOut(p: Part): number {
  if (p.material.doubleSided) return 0;
  const P = p.position, ids = new Map<string, number>(), id = Array.from({ length: P.length / 3 }, (_, i) => { const k = [0, 1, 2].map(c => Math.round(P[i * 3 + c] * 2e4)).join(); if (!ids.has(k)) ids.set(k, ids.size); return ids.get(k)!; });
  const up = Array.from({ length: ids.size }, (_, i) => i), root = (a: number): number => (up[a] === a ? a : (up[a] = root(up[a])));
  for (let i = 0; i < p.index.length; i += 3) { up[root(id[p.index[i]])] = root(id[p.index[i + 1]]); up[root(id[p.index[i + 1]])] = root(id[p.index[i + 2]]); }
  const pieces = new Map<number, number[]>(); for (let i = 0; i < p.index.length; i += 3) { const r = root(id[p.index[i]]); if (!pieces.has(r)) pieces.set(r, []); pieces.get(r)!.push(i); }
  let bad = 0; for (const tris of pieces.values()) {
    const c = [0, 0, 0]; for (const t of tris) for (let j = 0; j < 3; j++) for (let q = 0; q < 3; q++) c[q] += P[p.index[t + j] * 3 + q] / (tris.length * 3);
    let vol = 0, area = 0; for (const t of tris) { const [a, b, d] = [0, 1, 2].map(j => [0, 1, 2].map(q => P[p.index[t + j] * 3 + q] - c[q])), n = [0, 1, 2].map(q => { const u = (q + 1) % 3, w = (q + 2) % 3; return (b[u] - a[u]) * (d[w] - a[w]) - (b[w] - a[w]) * (d[u] - a[u]); }); area += Math.hypot(...n) / 2; vol += (a[0] * n[0] + a[1] * n[1] + a[2] * n[2]) / 6; }
    if (vol / area ** 1.5 < -0.0005) bad++;
  }
  return bad;
}
const lists: Record<string, [string, (r: Recipe) => void][]> = {
  garments: GARMENTS.map(g => [g.id, r => { r.outfit = [{ uid: 'x', type: g.id, mats: [] }]; }]),
  equipment: EQUIPMENT.map(e => [e.id, r => { r.equipment = [{ uid: 'x', type: e.id, socket: e.socket, mats: [] }]; }]),
  hair: Object.keys(HAIR_STYLES).map(h => [h, r => { r.hair.style = h; }]),
  beards: Object.keys(BEARD_STYLES).map(h => [h, r => { r.beard.style = h; }]),
  features: Object.keys(FEATURES).map(h => [h, r => { r.features = [{ type: h, size: 1, color: '#888888' }]; }]),
  faces: Object.entries(FACE_KIT).flatMap(([k, v]) => Object.keys(v).map((x): [string, (r: Recipe) => void] => [`${k} ${x}`, r => { (r.face as Record<string, string>)[k] = x; }])),
};
export const checkNormals = (style: StyleId) => it.each(Object.keys(lists).filter(k => style === 'chunky' || k !== 'faces'))(`no inside-out ${style} %s`, kind => {
  const found: string[] = []; for (const [name, set] of lists[kind]) { const r = generate('civilian', 11, { style }); r.outfit = []; r.equipment = []; r.features = []; r.beard.style = 'none'; set(r); for (const p of build(r).parts) { const n = insideOut(p); if (n) found.push(`${name}: ${p.name} (${n})`); } }
  expect(found).toEqual([]);
});

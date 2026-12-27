/** Levels of detail for people far away: the number of triangles that was asked for, without holes where a face or a leg used to be. */
import { expect, it } from 'vitest';
import { generate } from '../src/core/archetypes';
import { levels } from '../src/export/exporter';
import { simplifyFar } from '../src/export/far';
import { lodReady, simplify } from '../src/export/lod';
import { mergePrims, type XPrim } from '../src/export/model';
import { build, meshes } from './util';

const whole = (type: string, smooth: boolean) => { const r = generate(type, 11, { style: 'chunky' }); r.mesh.smooth = smooth; const ps = meshes(build(r)).flatMap(m => m.prims); return mergePrims(ps.map(p => ({ ...p, material: ps[0].material })))[0]; };
/** the outline from the front, as how many 3 cm squares the triangles cover */
const outline = (p: XPrim) => { const s = new Set<string>(); for (let i = 0; i < p.index.length; i += 3) { const [a, b, c] = [0, 1, 2].map(k => [p.position[p.index[i + k] * 3], p.position[p.index[i + k] * 3 + 1]]), N = 14; for (let u = 0; u <= N; u++) for (let v = 0; u + v <= N; v++) s.add([0, 1].map(k => Math.floor((a[k] * (N - u - v) + b[k] * u + c[k] * v) / N / 0.03)).join()); } return s; };

it.each([['blacksmith', true], ['farmer', true], ['knight', true], ['merchant', false], ['skeleton', true]] as const)('a %s (smooth: %s) keeps to the budget and to the outline', async (type, smooth) => {
  await lodReady; const p = whole(type, smooth), full = outline(p), at = new Set(Array.from({ length: p.position.length / 3 }, (_, i) => [0, 1, 2].map(k => p.position[i * 3 + k]).join()));
  for (const ratio of [0.4, 0.14]) {
    const q = simplifyFar(p, ratio), o = outline(q); expect(q.index.length / p.index.length, `${ratio}`).toBeLessThan(ratio * 1.1); expect([...full].filter(k => o.has(k)).length / full.size, `outline at ${ratio}`).toBeGreaterThan(ratio > 0.3 ? 0.93 : 0.85);
    const n = q.position.length / 3; expect(Math.max(...q.index)).toBeLessThan(n); for (const a of [q.position, q.normal, q.uv]) expect(a.every(Number.isFinite)).toBe(true);
    for (let i = 0; i < n; i++) { expect(at.has([0, 1, 2].map(k => q.position[i * 3 + k]).join())).toBe(true); expect(q.skinWeight[i * 4] + q.skinWeight[i * 4 + 1] + q.skinWeight[i * 4 + 2] + q.skinWeight[i * 4 + 3]).toBeCloseTo(1, 2); expect(Math.hypot(q.normal[i * 3], q.normal[i * 3 + 1], q.normal[i * 3 + 2])).toBeCloseTo(1, 2); }
  }
});
it('is used unless switched off, and only where the usual way misses the mark', async () => {
  await lodReady; const p = whole('farmer', true), m = [{ name: 'Person', lod: 0, prims: [p] }], usual = simplify(p, 0.14), tris = (x: ReturnType<typeof levels>) => x[0].prims[0].index.length;
  expect(tris(levels(m, 0.14, 1, true, false))).toBe(usual.index.length); expect(usual.index.length).toBeGreaterThan(p.index.length * 0.2); expect(tris(levels(m, 0.14, 1, true))).toBeLessThan(p.index.length * 0.16); expect(levels(m, 1, 0, true, true)[0].prims[0]).toBe(p);
});

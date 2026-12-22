import { expect, it } from 'vitest';
import validator from 'gltf-validator';
import { makeRig } from '../src/core/anim';
import { generate } from '../src/core/archetypes';
import { writeGLB } from '../src/export/glb';
import { skeletonOf } from '../src/export/exporter';
import type { Part, StyleId } from '../src/core/types';
import { bad, build, meshes } from './util';

const wear = (id: string, seed: number, style: StyleId, hat?: string) => { const r = generate(id, seed, { style, female: false }); r.outfit = r.outfit.filter(o => !['beanie', 'cap', 'nasalhelm', 'hood', 'widehat'].includes(o.type)); if (hat) r.outfit.push({ uid: 'hat', type: hat, mats: [] }); r.hair.style = 'longcards'; r.beard.style = 'fullcards'; return r; };
const strands = (c: ReturnType<typeof build>) => c.parts.filter(p => p.material.kind === 'hair' && p.material.alpha && /strands/.test(p.name));
const cases: [string, number, StyleId][] = [['civilian', 3, 'realistic'], ['villager', 4, 'stylized'], ['viking', 2, 'chunky'], ['dwarf', 5, 'realistic']];

it.each(cases)('strand hair on %s %i %s is sound', (id, seed, style) => {
  const r = wear(id, seed, style), c = build(r), S = strands(c); expect(bad(r)).toEqual([]); expect(S.map(p => p.name).sort()).toEqual(['Beard strands', 'Hair strands']);
  for (const p of S) {
    expect(p.material.doubleSided).toBe(true); expect(Math.min(...p.uv)).toBeGreaterThanOrEqual(0); expect(Math.max(...p.uv)).toBeLessThanOrEqual(1); // the strand texture does not repeat
    expect(inward(p)).toBe(0);
  }
  expect(S.reduce((n, p) => n + p.index.length / 3, 0)).toBeLessThan(style === 'chunky' ? 1500 : 7500);
});
/** triangles facing against their own normals: those would be lit from the wrong side */
const inward = (p: Part) => { const P = p.position, N = p.normal; let n = 0; for (let i = 0; i < p.index.length; i += 3) { const [a, b, c] = [0, 1, 2].map(k => p.index[i + k] * 3), u = [0, 1, 2].map(k => P[b + k] - P[a + k]), v = [0, 1, 2].map(k => P[c + k] - P[a + k]); if ((u[1] * v[2] - u[2] * v[1]) * N[a] + (u[2] * v[0] - u[0] * v[2]) * N[a + 1] + (u[0] * v[1] - u[1] * v[0]) * N[a + 2] < 0) n++; } return n; };

it.each(['beanie', 'cap', 'nasalhelm'])('strand hair stays below the crown of a %s', hat => { const c = build(wear('civilian', 3, 'realistic', hat)), top = (p: Part) => { let y = -9; for (let i = 1; i < p.position.length; i += 3) y = Math.max(y, p.position[i]); return y; }, hair = strands(c).find(p => p.name === 'Hair strands')!, hatTop = Math.max(...c.parts.filter(p => p.uid === 'hat').map(top)); expect(top(hair)).toBeLessThan(hatTop - 0.05 * c.body.height); });

it('strand hair keeps its cutout in a valid GLB', async () => {
  const c = build(wear('civilian', 3, 'realistic')), rig = makeRig(c.body, c.parts), M = meshes(c); void rig; c.parts.forEach((p, i) => { if (p.material.alpha && p.material.kind === 'hair') M[i].prims[0].material.alpha = 'MASK'; });
  const glb = writeGLB({ name: 'hair', bones: skeletonOf(c.body, 'godot', true).bones, meshes: M, skinned: true, clips: [] }), r = await validator.validateBytes(glb); expect(r.issues.messages.filter((m: any) => m.severity < 2)).toEqual([]);
  const j = JSON.parse(Buffer.from(glb.buffer, glb.byteOffset + 20, new DataView(glb.buffer, glb.byteOffset).getUint32(12, true)).toString()), cut = j.materials.filter((m: any) => m.alphaMode === 'MASK'); expect(cut.length).toBe(2); for (const m of cut) { expect(m.alphaCutoff).toBeCloseTo(0.42); expect(m.doubleSided).toBe(true); }
});

it('beards sit around the real mouth', () => { const r = generate('civilian', 3, { style: 'realistic', female: false }); r.beard.style = 'moustache'; const c = build(r), mid = (p: Part) => { let y = 0; for (let i = 1; i < p.position.length; i += 3) y += p.position[i]; return y / (p.position.length / 3) / c.body.height; }, d = mid(c.parts.find(p => p.uid === 'beard')!) - mid(c.parts.find(p => p.id === 'teeth')!); expect(d).toBeGreaterThan(-0.004); expect(d).toBeLessThan(0.014); });

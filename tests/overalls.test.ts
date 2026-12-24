/** Overalls go over the shirt: nothing of it may stick out below the waist, and the skin of the legs is not there to poke through. */
import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { generate } from '../src/core/archetypes';
import type { StyleId } from '../src/core/types';
import { buildCharacter } from '../src/core/character';
import { block, build } from './util';

const wear = (type: string) => ({ uid: type, type, mats: [], params: {} }) as any;
const person = (style: StyleId, weight: number, gender: number, top: string | null) => { const r = generate('civilian', 5, { style }); r.macro.weight = weight; r.macro.gender = gender; r.equipment = []; r.outfit = [...(top ? [wear(top)] : []), wear('overalls'), wear('workboots')]; return build(r); };
/** triangles of the skin that move with hips and legs, down to the ankle */
const legSkin = (c: ReturnType<typeof build>) => { const leg = c.body.bones.map(b => /^(pelvis|thigh|calf)/.test(b.name)); let n = 0; for (const p of c.parts) if (p.kind === 'body') for (let i = 0; i < p.index.length; i += 3) { let all = true; for (let k = 0; k < 3; k++) all &&= leg[p.skinIndex[p.index[i + k] * 4]]; n += +all; } return n; };
const CASES: [StyleId, number, number, string][] = [['chunky', 0.75, 1, 'sweater'], ['chunky', 0.95, 1, 'buttonshirt'], ['chunky', 0.1, 1, 'hoodie'], ['chunky', 0.4, 0, 'tshirt'], ['lowpoly', 0.7, 1, 'sweater'], ['realistic', 0.75, 1, 'sweater'], ['stylized', 0.3, 0, 'tshirt']];

it.each(CASES)('%s, weight %s, gender %s: the %s stays inside', (style, weight, gender, top) => {
  const c = person(style, weight, gender, top), shirt = c.parts.filter(p => p.uid === top), pants = c.parts.find(p => p.name === 'Overalls')!, g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(pants.position, 3)); g.setIndex(new BufferAttribute(pants.index, 1));
  const mesh = new Mesh(g, new MeshBasicMaterial({ side: DoubleSide })), ray = new Raycaster(), hip = c.body.bones[c.body.boneIndex.pelvis].bindPos, a = new Vector3(), b = new Vector3(), d = new Vector3(), above = shirt.some(p => { for (let i = 0; i < p.position.length; i += 3) if (p.position[i + 1] > hip.y + 0.25) return true; return false; }), hand = c.body.bones.map(x => /arm|hand|index|middle|ring|pinky|thumb/.test(x.name)); let seen = 0, out = 0;
  for (const p of shirt) for (let i = 0; i < p.index.length; i += 3) { if (hand[p.skinIndex[p.index[i] * 4]]) continue; a.set(0, 0, 0); for (let k = 0; k < 3; k++) a.add(b.fromArray(p.position, p.index[i + k] * 3)); a.divideScalar(3); if (a.y > hip.y + 0.02) continue;
    d.set(a.x - hip.x, 0, a.z - hip.z).normalize(); ray.set(a, d); ray.far = 0.15; seen++; if (!ray.intersectObject(mesh).length) out++; }
  expect(above).toBe(true); expect(out).toBeLessThanOrEqual(seen * 0.01);
});
it.each([['chunky', 0.75], ['chunky', 0.3], ['realistic', 0.5]] as [StyleId, number][])('%s, weight %s: no skin under the legs, but still some behind the bib', (style, weight) => {
  const c = person(style, weight, 1, null), all = legSkin({ ...c, parts: c.parts }), r = generate('civilian', 5, { style }); r.macro.weight = weight; r.macro.gender = 1; r.equipment = []; r.outfit = [wear('loincloth')]; expect(all).toBeLessThan(legSkin(build(r)) * 0.12);
  const chest = c.body.bones.map(b => /^spine/.test(b.name)); expect(c.parts.some(p => p.kind === 'body' && [...p.index].some(v => chest[p.skinIndex[v * 4]] && p.position[v * 3 + 2] > c.body.bones[c.body.boneIndex.spine_02].bindPos.z + 0.05))).toBe(true);
});
it('a shirt exported on its own is whole, tucked in or not', () => {
  const r = generate('civilian', 5, { style: 'chunky' }); r.equipment = []; const low = (types: string[], noCull: boolean) => { r.outfit = types.map(wear); const c = buildCharacter(block, r, { noCull }); return Math.min(...c.parts.filter(p => p.uid === 'sweater').flatMap(p => Array.from({ length: p.position.length / 3 }, (_, i) => p.position[i * 3 + 1]).filter((_, i) => /^(pelvis|spine|thigh)/.test(c.body.bones[p.skinIndex[i * 4]].name)))); };
  expect(low(['sweater', 'overalls'], true)).toBeCloseTo(low(['sweater', 'jeans'], true), 3); expect(low(['sweater', 'overalls'], false)).toBeGreaterThan(low(['sweater', 'jeans'], false) + 0.02);
});

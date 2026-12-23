/** Point and find: every spot on a character leads to a section and sliders that exist in the interface. */
import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { faceRegion, find, type Found } from '../src/app/find';
import { ARCHETYPES, generate } from '../src/core/archetypes';
import { SLIDERS, SLIDER_BY_ID, usable } from '../src/core/sliders';
import type { Part, Recipe } from '../src/core/types';
import { GARMENT } from '../src/core/wardrobe';
import { build } from './util';

const create = readFileSync(new URL('../src/app/panels/Create.tsx', import.meta.url), 'utf8');
/** ask at every n-th triangle corner of a part */
const ask = (r: Recipe, n = 40, only: (p: Part) => boolean = () => true) => { const c = build(r), out: { part: Part; at: { x: number; y: number; z: number }; found: Found | null }[] = []; for (const part of c.parts.filter(only)) for (let i = 0; i < part.position.length / 3; i += n) { const [x, y, z] = part.position.subarray(i * 3, i * 3 + 3); let k = 0; for (let j = 1; j < 4; j++) if (part.skinWeight[i * 4 + j] > part.skinWeight[i * 4 + k]) k = j; const at = { x, y, z }; out.push({ part, at, found: find({ part, at, bone: c.body.bones[part.skinIndex[i * 4 + k]].name }, r, c.body) }); } return { c, out }; };
const bare = (type: string, style: Recipe['style']) => { const r = generate(type, 5, { style }); r.outfit = []; r.equipment = []; r.mesh.cullHidden = false; return r; };

it.each(['chunky', 'lowpoly', 'realistic'] as const)('every part of any %s character leads somewhere that exists', style => {
  for (const a of ARCHETYPES.filter((_, i) => i % 6 === 0)) { const r = generate(a.id, 5, { style }); for (const { part, found } of ask(r, 60).out) { const tag = `${a.id} ${part.id}`; expect(found?.spots.length, tag).toBeGreaterThan(0);
    for (const s of found!.spots) { if (s.uid) { const g = r.outfit.find(x => x.uid === s.uid); if (g) expect([...GARMENT[g.type].mats.map(m => m[0]), 'Shape'], tag).toContain(s.section); continue; }
      const drawn = SLIDERS.some(x => x.sub === s.section && usable(x, style)); expect(drawn || create.includes(`title="${s.section}"`) || create.includes(`: '${s.section}'`), `${tag}: ${s.section}`).toBe(true);
      for (const id of s.ids ?? []) if (SLIDER_BY_ID[id]) { expect(usable(SLIDER_BY_ID[id], style), `${tag} ${id}`).toBe(true); expect(SLIDER_BY_ID[id].sub, id).toBe(s.section); } else expect(create, id).toMatch(id[0] === 's' ? `S('${id.slice(1)}'` : id[0] === 'p' ? `Po('${id.slice(1)}'` : `M('${id.slice(1)}'`); } } }
});
it.each(['chunky', 'realistic'] as const)('names the main regions of a bare %s body', style => {
  for (const type of ['civilian', 'orc', 'goblin']) { const { c, out } = ask(bare(type, style), 3), names = new Set(out.map(o => o.found?.label)); for (const n of ['Chest', 'Back', 'Waist and belly', 'Hips', 'Upper arm', 'Forearm', 'Hand', 'Thigh', 'Lower leg', 'Foot', 'Chin and jaw', 'Forehead', 'Head', 'Eyes', 'Nose', 'Ear']) expect(names, `${type} ${n}`).toContain(n);
    const mean = (n: string) => { const L = out.filter(o => o.found?.label === n); return L.reduce((a, o) => a + o.at.y, 0) / L.length; }, order = ['Foot', 'Lower leg', 'Thigh', 'Hips', 'Waist and belly', 'Chest', 'Chin and jaw', 'Forehead'].map(mean); expect([...order].sort((a, b) => a - b), type).toEqual(order); expect(c.body.height).toBeGreaterThan(0); }
});
it('finds the anatomical eyes and mouth where they are', () => { for (const type of ['civilian', 'elf', 'orc']) { const c = build(bare(type, 'realistic')), e = c.body.bones[c.body.boneIndex.eye_r].bindPos; expect(faceRegion(e, c.body, false)).toBe('eyes'); const t = c.parts.find(p => p.id === 'teeth')!, y = Array.from({ length: t.position.length / 3 }, (_, i) => t.position[i * 3 + 1]); expect(faceRegion({ x: 0, y: (Math.min(...y) + Math.max(...y)) / 2, z: e.z + 0.01 }, c.body, false), type).toBe('mouth'); } });

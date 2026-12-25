import { expect, it } from 'vitest';
import { ARCHETYPES, generate } from '../src/core/archetypes';
import { readFileSync } from 'node:fs';
import { BlockHuman } from '../src/core/block';
import { buildCharacter } from '../src/core/character';
import { Human, computeFields } from '../src/core/human';
import { validate } from '../src/export/validate';
import type { Recipe, StyleId } from '../src/core/types';
import type { XMaterial, XMesh } from '../src/export/model';
const at = (f: string) => new URL('../public/data/' + f, import.meta.url);
export const human = Human.fromBytes(readFileSync(at('human.json'), 'utf8'), new Uint8Array(readFileSync(at('human.bin.gz'))));
export const block = new BlockHuman(human.bones, (s, J) => computeFields(s, J));
export const build = (r: Recipe) => buildCharacter(r.style === 'chunky' ? block : human, r);
/** every problem the export check would report */
export const bad = (r: Recipe) => { const c = build(r); return validate(c.body, c.parts, r, 1e9).filter(i => i.level === 'error' || i.level === 'warn').map(i => i.title + ': ' + i.detail); };
/** meshes with flat materials: textures need a GPU, geometry does not */
export const meshes = (c: ReturnType<typeof build>): XMesh[] => c.parts.map((p, i) => { const material: XMaterial = { name: 'M' + i, color: [0.5, 0.5, 0.5, 1], metal: 0, rough: 0.8, emissive: [0, 0, 0], emissiveStrength: 0, alpha: 'OPAQUE', double: !!p.material.doubleSided }; return { name: `P${i}`, lod: 0, prims: [{ position: p.position, normal: p.normal, uv: p.uv, skinIndex: p.skinIndex, skinWeight: p.skinWeight, index: p.index, material, flat: p.flat }] }; });
/** one file per style keeps the slow builds running side by side */
export const everyArchetype = (style: StyleId, seeds: number[]) => { it.each(ARCHETYPES.map(a => a.id))(style + ' %s builds clean geometry', id => { for (const s of seeds) expect(bad(generate(id, s, { style }))).toEqual([]); }); };

/** The grey pictures that tell games what is skin, cloth, leather or hair. */
import { expect, it } from 'vitest';
import { inflateSync } from 'node:zlib';
import { ARCHETYPES, generate } from '../src/core/archetypes';
import { mat } from '../src/core/materials';
import type { Part } from '../src/core/types';
import { drawKinds, kindOf, KINDS } from '../src/export/kinds';
import { encodeGrey } from '../src/export/png';
import { FEATURES, wholeOf } from '../src/core/features';
import { build } from './util';

const surface = (type: string) => kindOf({ material: { kind: 'surface', name: '', mat: mat(type) } } as Part);

it('games rely on these numbers', () => expect(KINDS).toEqual({ skin: 50, fabric: 100, leather: 150, hair: 200, rest: 250 }));

it('sorts materials into the right kind', () => {
  expect(['skin', 'scaleskin', 'denim', 'nylon', 'leather', 'suede', 'fur', 'hairsolid', 'steel', 'rubber', 'glass', 'eye', 'wood'].map(surface)).toEqual([50, 50, 100, 100, 150, 150, 200, 200, 250, 250, 250, 250, 250]);
});

it('every part of every type gets a kind, and people have skin and clothes', () => {
  const known = new Set(Object.values(KINDS)); for (const a of ARCHETYPES) { const c = build(generate(a.id, 2, { style: 'chunky' })), all = c.parts.map(kindOf); expect(all.every(k => known.has(k)), a.id).toBe(true); if (!FEATURES[wholeOf(c.body.recipe)?.type ?? '']) expect(all.includes(KINDS.skin), a.id).toBe(true); /* bones and boulders have none */ expect(all.some(k => k === KINDS.fabric || k === KINDS.leather || k === KINDS.rest), a.id).toBe(true); }
});

it('draws from the bottom left like UVs, stays inside, and survives as a one-channel PNG', async () => {
  const px = drawKinds(8, [{ x: 0, y: 0, w: 2, h: 3, kind: 50 }, { x: 6, y: 6, w: 9, h: 9, kind: 250 }, { x: -1, y: 4, w: 2, h: 1, kind: 100 }]), at = (x: number, y: number) => px[(7 - y) * 8 + x];
  expect([at(0, 0), at(1, 2), at(2, 0), at(0, 3), at(7, 7), at(5, 7), at(0, 4), at(7, 4)]).toEqual([50, 50, 0, 0, 250, 0, 100, 0]);
  const png = await encodeGrey(px, 8, 8), v = new DataView(png.buffer); expect([v.getUint32(16), v.getUint32(20), png[24], png[25]]).toEqual([8, 8, 8, 0]);
  const raw = inflateSync(png.slice(41, 41 + v.getUint32(33))), back = new Uint8Array(64); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) back[y * 8 + x] = raw[y * 9 + 1 + x] + (y ? back[(y - 1) * 8 + x] : 0); expect([...back]).toEqual([...px]);
});

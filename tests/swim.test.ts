/** Swimming the crawl: the body keeps its line and rolls, it does not swing from side to side. */
import { Vector3, type Quaternion } from 'three';
import { expect, it } from 'vitest';
import { evalClip, makeRig, solve } from '../src/core/anim';
import { generate } from '../src/core/archetypes';
import { CLIP } from '../src/core/clips';
import { build } from './util';

it.each(['civilian', 'goblin', 'dwarf', 'stoneguard'])('a %s swims straight ahead', id => {
  const c = build(generate(id, 11)), R = makeRig(c.body, c.parts), B = c.body.bones, k = CLIP.swim, way: number[] = [], roll: number[] = [];
  for (let i = 0; i < 24; i++) { const f = solve(R, evalClip(k, (i / 24) * k.dur), false), W: Quaternion[] = []; B.forEach((b, j) => { W[j] = b.parent < 0 ? f.rot[j].clone() : W[b.parent].clone().multiply(f.rot[j]); }); const j = c.body.boneIndex.pelvis, q = W[j].multiply(B[j].bindRot.clone().invert()), up = new Vector3(0, 1, 0).applyQuaternion(q); way.push(Math.abs(Math.atan2(up.x, up.z))); roll.push(Math.asin(new Vector3(1, 0, 0).applyQuaternion(q).y)); }
  expect(Math.max(...way) * 57.3).toBeLessThan(3); expect((Math.max(...roll) - Math.min(...roll)) * 57.3).toBeGreaterThan(35);
});

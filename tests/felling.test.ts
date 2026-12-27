/** Felling a tree: the axe comes in level from the character's right and never reaches the trunk before the hit. */
import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { makeRig } from '../src/core/anim';
import { generate } from '../src/core/archetypes';
import { FELL_HIT } from '../src/core/clipkit';
import { CLIP } from '../src/core/clips';
import { propsFor } from '../src/core/props';
import { Stage } from '../src/core/props-kit';
import { build } from './util';

it.each(['lumberjack', 'dwarf', 'goblin', 'brute'])('a %s swings from the side into the trunk', id => {
  const r = generate(id, 3); r.equipment = []; const c = build(r), R = makeRig(c.body, c.parts), S = new Stage(R, CLIP.fell_tree, true), s = S.s, head = (u: number) => new Vector3(0, 0.62, 0.15).multiplyScalar(R.k).applyMatrix4(S.bone('hand_r_socket', u));
  const hit = head(FELL_HIT), before = head(FELL_HIT - 0.05), way = hit.clone().sub(before), tree = new Vector3().setFromMatrixPosition(propsFor(R, CLIP.fell_tree)!.nodes.find(n => n.name === 'Tree')!.at(0, () => null as never)!);
  expect(hit.x).toBeGreaterThan(before.x); expect(Math.abs(way.y)).toBeLessThan(Math.hypot(way.x, way.z) * 0.6); // sideways, not from above
  expect(hit.y / c.body.height).toBeGreaterThan(0.25); expect(hit.y / c.body.height).toBeLessThan(0.6);
  for (let u = 0; u < FELL_HIT - 0.04; u += 0.02) { const h = head(u); expect(Math.hypot(h.x - tree.x, h.z - tree.z), `at ${u.toFixed(2)}`).toBeGreaterThan(0.17 * s); }
});

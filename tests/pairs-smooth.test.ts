/** Animations for two on every kind of character: no joint turns over between two frames. In a file of its own because it takes a while. */
import { expect, it } from 'vitest';
import { bake, makeRig } from '../src/core/anim';
import { ARCHETYPES, generate } from '../src/core/archetypes';
import { duoOf, PAIRS } from '../src/core/pair';
import { build } from './util';

it.each(ARCHETYPES.map(a => a.id))('two of %s move smoothly', id => {
  const c = build(generate(id, 2, { style: 'chunky' })), rig = makeRig(c.body, c.parts), bad: string[] = [];
  for (const p of PAIRS) for (const role of ['a', 'b'] as const) {
    const k = bake(rig, duoOf(p, rig, rig).clip(role), { fps: 30 }), n = k.times.length * 4;
    k.rot.forEach((q, j) => { for (let i = 4; i < n; i += 4) { const turn = (2 * Math.acos(Math.min(1, Math.abs(q[i] * q[i - 4] + q[i + 1] * q[i - 3] + q[i + 2] * q[i - 2] + q[i + 3] * q[i - 1]))) * 180) / Math.PI; if (turn > 78) bad.push(`${p.id}_${role} ${rig.b.bones[j].name} ${turn.toFixed(0)}`); } });
  }
  expect(bad).toEqual([]);
}, 60000);

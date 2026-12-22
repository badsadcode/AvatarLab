import { expect, it } from 'vitest';
import { evalClip, makeRig, solve } from '../src/core/anim';
import { generate } from '../src/core/archetypes';
import { CLIP } from '../src/core/clips';
import type { StyleId } from '../src/core/types';
import { build } from './util';

// The hips once dropped 3 cm (14 on tall bodies) and shot back within a twentieth of a second, because the solver pulled them down to a foot that was about to lift.
// Compares every step of the stride with the one before: a smooth motion changes its speed gradually.
it.each([['samurai', 'chunky'], ['civilian', 'chunky'], ['dwarf', 'chunky'], ['civilian', 'realistic'], ['brute', 'realistic']] as [string, StyleId][])('a running %s (%s) does not jitter', (id, style) => {
  const c = build(generate(id, 3, { style })), rig = makeRig(c.body, c.parts), N = 108, bad: string[] = [], limit: [RegExp, number][] = [[/^upperarm/, 7.5], [/^(thigh|calf|foot)/, 7.5], [/^ball/, 10]];
  for (const k of ['walk', 'jog', 'run', 'sprint', 'run_back', 'soccer_sprint'].map(x => CLIP[x])) {
    const F = Array.from({ length: N }, (_, i) => solve(rig, evalClip(k, (i / N) * k.dur), true));
    F.forEach((f, i) => { const a = F[(i + N - 1) % N], b = F[(i + 1) % N], hip = Math.abs(a.pelvis.y - 2 * f.pelvis.y + b.pelvis.y) * 1000; if (hip > 3.5) bad.push(`${k.id} hips ${hip.toFixed(1)} mm @${(i / N).toFixed(2)}`);
      c.body.bones.forEach((x, j) => { const max = limit.find(l => l[0].test(x.name))?.[1]; if (!max) return; const turn = (a.rot[j].clone().invert().multiply(f.rot[j]).angleTo(f.rot[j].clone().invert().multiply(b.rot[j])) * 180) / Math.PI; if (turn > max) bad.push(`${k.id} ${x.name} ${turn.toFixed(1)}° @${(i / N).toFixed(2)}`); }); });
  }
  expect(bad).toEqual([]);
});

import { describe, expect, it } from 'vitest';
import { Matrix4 } from 'three';
import { makeRig } from '../src/core/anim';
import { generate } from '../src/core/archetypes';
import { CLIP } from '../src/core/clips';
import { pos, Stage } from '../src/core/props-kit';
import { PROP_CLIPS, propsFor } from '../src/core/props';
import { build } from './util';

describe.each(['civilian', 'dwarf', 'goblin', 'brute'])('props for a %s', id => {
  const r = generate(id, 5); r.equipment = []; const rig = (c => makeRig(c.body, c.parts))(build(r));
  it('builds every set from real materials, finite and near the character', () => {
    const wrong: string[] = []; for (const c of PROP_CLIPS()) { const clip = CLIP[c], set = propsFor(rig, clip), S = new Stage(rig, clip, true); if (!set) { wrong.push(c + ' empty'); continue; }
      for (const n of set.nodes) { if (!n.parts.length) wrong.push(`${c} ${n.name} has no shape`); for (const p of n.parts) if (p.position.some(v => !Number.isFinite(v)) || p.normal.some(v => !Number.isFinite(v))) wrong.push(`${c} ${n.name} broken mesh`);
        for (let k = 0; k <= 8; k++) { const u = k / 8, m = n.at(u * clip.dur, b => S.bone(b, u).clone()) as Matrix4 | null; if (!m) continue; if (m.elements.some(e => !Number.isFinite(e))) { wrong.push(`${c} ${n.name} lost at ${u}`); break; } if (pos(m).y < -0.7 || pos(m).length() > 25) { wrong.push(`${c} ${n.name} far away at ${u}: ${pos(m).toArray().map(x => x.toFixed(1))}`); break; } } } }
    expect(wrong).toEqual([]);
  });
});

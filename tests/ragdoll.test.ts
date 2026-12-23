/** The solids for ragdolls and hit tests really cover the body, bend the right way and leave clothes that hang loose alone. */
import { describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from 'three';
import { generate } from '../src/core/archetypes';
import { evalClip, makeRig, solve } from '../src/core/anim';
import { bodyShapes, type Solid } from '../src/core/bodyshapes';
import { buildCharacter } from '../src/core/character';
import { CLIP } from '../src/core/clips';
import type { Recipe, StyleId } from '../src/core/types';
import { RAGDOLL_GD, shapeFile, shapeSheet } from '../src/export/ragdoll';
import { block, human } from './util';

const make = (type: string, style: StyleId = 'chunky', seed = 3): Recipe => ({ ...generate(type, seed, { style }), bindPose: 'T' });
const base = (r: Recipe) => (r.style === 'chunky' ? block : human);
const whole = (r: Recipe) => { const c = buildCharacter(base(r), r, { noCull: true }), skin = c.parts.filter(p => p.kind === 'body'), clothes = c.parts.filter(p => p.kind === 'garment'); return { c, skin, clothes, solids: bodyShapes(c.body, skin, clothes, r) }; };
/** how far a point is outside a solid, in metres */
const outside = (s: Solid, p: Vector3) => { const q = p.clone().sub(new Vector3().fromArray(s.position)).applyQuaternion(new Quaternion().fromArray(s.rotation).invert()); return s.shape === 'box' ? Math.hypot(...[q.x, q.y, q.z].map((v, i) => Math.max(0, Math.abs(v) - s.size[i] / 2))) : Math.max(0, Math.hypot(q.x, Math.max(0, Math.abs(q.y) - (s.size[1] / 2 - s.size[0])), q.z) - s.size[0]); };

describe('ragdoll and hit shapes', () => {
  it.each([['civilian', 'chunky'], ['dwarf', 'chunky'], ['brute', 'chunky'], ['goblin', 'chunky'], ['desertmystic', 'chunky'], ['civilian', 'realistic']] as [string, StyleId][])('%s (%s) is covered by its solids', (type, style) => {
    const { c, skin, solids } = whole(make(type, style)); let far = 0, all = 0; const p = new Vector3();
    const inv = solids.map(s => { const b = c.body.bones[c.body.boneIndex[s.bone]]; return { at: b.bindPos, q: b.bindRot.clone().invert() }; });
    for (const x of skin) for (let i = 0; i < x.position.length; i += 3) { all++; const d = Math.min(...solids.map((s, k) => outside(s, p.fromArray(x.position, i).sub(inv[k].at).applyQuaternion(inv[k].q).clone()))); if (d > 0.04 * c.body.height / 1.75) far++; }
    expect(far / all).toBeLessThan(0.06);
  });

  it('left and right are alike, and the weight adds up', () => {
    const r = make('civilian'), { solids } = whole(r), sheet = shapeSheet(base(r), r, 'godot');
    for (const s of solids) if (s.bone.endsWith('_l')) { const o = solids.find(x => x.bone === s.bone.replace(/_l$/, '_r'))!; s.size.forEach((v, i) => expect(Math.abs(v - o.size[i])).toBeLessThan(0.02)); expect(o.mass).toBe(s.mass); }
    expect(sheet.mass).toBeGreaterThan(55); expect(sheet.mass).toBeLessThan(110); expect(Math.abs(sheet.mass - sheet.solids.reduce((a, s) => a + s.mass, 0))).toBeLessThan(0.1);
    expect(sheet.standing.height).toBeGreaterThan(1.5); expect(sheet.standing.height).toBeLessThan(2);
  });

  it('elbows and knees bend forwards and backwards as in the clips', () => {
    for (const type of ['civilian', 'dwarf']) { const { c, solids } = whole(make(type)), R = makeRig(c.body, c.parts);
      for (const id of ['run', 'walk', 'crouch_idle']) for (const t of [0, 0.2, 0.4]) { const f = solve(R, evalClip(CLIP[id], t), false);
        for (const s of solids) if (s.joint?.type === 'hinge') { const i = c.body.boneIndex[s.bone], b = c.body.bones[i], rest = c.body.bones[b.parent].bindRot.clone().invert().multiply(b.bindRot), q = rest.invert().multiply(f.rot[i]); if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w); const a = 2 * Math.atan2(new Vector3(q.x, q.y, q.z).dot(new Vector3().fromArray(s.joint.axis)), q.w) * 180 / Math.PI; expect(a, `${type} ${id} ${s.bone}`).toBeGreaterThan(-3); expect(a).toBeLessThan(s.joint.max); } } }
  });

  it('a cloak, a robe or a backpack does not make anybody bigger to hit', () => {
    const r = make('civilian'), plain = whole(r).solids, cloak = whole({ ...r, outfit: [...r.outfit, { ...structuredClone(r.outfit[0]), uid: 'cloak', type: 'furcloak' }] }).solids;
    plain.forEach((s, i) => s.size.forEach((v, k) => expect(cloak[i].size[k] - v, s.bone).toBeLessThan(0.055)));
    expect(cloak.find(s => s.bone === 'head')!.size).toEqual(plain.find(s => s.bone === 'head')!.size);
  });

  it('writes the chosen bone names, and neighbours never collide', () => {
    const r = make('civilian'), f = JSON.parse(shapeFile(base(r), r, 'unity')); expect(f.version).toBe(1); expect(f.bones).toBe('unity');
    const names = f.solids.map((s: Solid) => s.bone); expect(names).toContain('LeftUpperArm'); expect(names).toContain('Hips'); expect(new Set(names).size).toBe(names.length);
    const pairs = new Set(f.ignore.map((p: string[]) => [...p].sort().join())); for (const s of f.solids as Solid[]) if (s.parent) { expect(names).toContain(s.parent); expect(pairs.has([s.bone, s.parent].sort().join())).toBe(true); }
    for (const w of ['static func attach', 'static func ray_hit', 'func fall', 'func recover']) expect(RAGDOLL_GD).toContain(w);
  });
});

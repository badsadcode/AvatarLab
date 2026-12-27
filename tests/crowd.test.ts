/** Crowds: everybody different, everybody on a shared skeleton, and the shared clips really fit them. */
import { expect, it } from 'vitest';
import validator from 'gltf-validator';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { bake, type Baked } from '../src/core/anim';
import { ARCHETYPES, generate } from '../src/core/archetypes';
import { CLIP } from '../src/core/clips';
import { DEFAULT_CROWD, MAX_CROWD, buildOn, frameOf, framesOf, people, soleLift, type CrowdSetup } from '../src/core/crowd';
import { Rng } from '../src/core/rng';
import { frameRig, sharedBones } from '../src/export/crowd';
import { skeletonOf } from '../src/export/exporter';
import { writeFBX } from '../src/export/fbx';
import { writeGLB } from '../src/export/glb';
import type { XBone, XScene } from '../src/export/model';
import { block, human, meshes } from './util';

const setup = (p: Partial<CrowdSetup> = {}): CrowdSetup => ({ ...DEFAULT_CROWD, seed: 7, rows: [{ type: 'civilian', count: 20 }, { type: 'police', count: 6 }, { type: 'dwarf', count: 3 }], ...p });
const json = (b: Uint8Array) => JSON.parse(new TextDecoder().decode(b.subarray(20, 20 + new DataView(b.buffer, b.byteOffset).getUint32(12, true))));

it('the same setup gives the same people, another seed gives others', () => {
  expect(people(setup())).toEqual(people(setup())); expect(people(setup({ seed: 8 }))[0].recipe).not.toEqual(people(setup())[0].recipe);
});
it('shuffling takes the same number of draws on every engine', () => {
  const R = new Rng(77); expect(R.shuffle(['a', 'b', 'c', 'd', 'e', 'f']).join('')).toBe('dcbfae'); expect(R.next()).toBeCloseTo(0.9092292326968163, 12);
});
it('nobody is a copy of somebody else', () => {
  const l = people(setup({ rows: [{ type: 'civilian', count: 60 }] })), look = l.map(p => JSON.stringify([p.recipe.outfit.map(g => [g.type, g.mats[0]?.color]), p.recipe.hair.style, p.recipe.hair.color, p.recipe.skin.tone]));
  expect(new Set(look).size).toBe(60); expect(new Set(l.map(p => p.recipe.name)).size).toBe(60);
});
it('changing one person or one line leaves the others alone', () => {
  const a = people(setup()), b = people(setup({ swaps: { 'civilian-3': 1 } })), c = people(setup({ rows: [{ type: 'civilian', count: 20 }, { type: 'dwarf', count: 5 }] }));
  expect(b[3].recipe).not.toEqual(a[3].recipe); b.forEach((p, i) => i !== 3 && expect(p).toEqual(a[i])); for (const p of a.filter(x => !x.key.startsWith('police'))) expect(c.find(x => x.key === p.key)).toEqual(p);
});
it('women, men, hands and sizes follow the setup', () => {
  const sex = (w: CrowdSetup['women']) => people(setup({ women: w, rows: [{ type: 'civilian', count: 10 }] })).filter(p => p.recipe.macro.gender < 0.5).length;
  expect([sex('only'), sex('none'), sex('half')]).toEqual([10, 0, 5]); expect(people(setup({ gear: false })).flatMap(p => p.recipe.equipment).some(e => /^(hand|shield)/.test(e.socket))).toBe(false);
  expect(people(setup({ sizes: false })).every(p => p.scale === 1)).toBe(true); const s = people(setup()).map(p => p.scale); expect(Math.min(...s)).toBeGreaterThan(0.85); expect(Math.max(...s)).toBeLessThan(1.15); expect(new Set(s).size).toBeGreaterThan(5);
  expect(people(setup({ rows: [{ type: 'civilian', count: 9999 }] })).length).toBe(MAX_CROWD);
});
it('every type has a frame, everyday people share theirs', () => {
  for (const A of ARCHETYPES) for (const f of [true, false]) expect(frameOf(A.id, f, 'chunky').recipe.macro.height).toBeGreaterThan(60);
  for (const t of ['civilian', 'police', 'firefighter', 'nurse', 'soldier', 'knight']) expect(frameOf(t, false, 'chunky').id).toBe('people_m'); for (const t of ['dwarf', 'goblin', 'orc', 'brute']) expect(frameOf(t, false, 'chunky').id).toBe(t + '_m');
});
it.each(['chunky', 'realistic'] as const)('%s: joints land where the shared skeleton has them', style => {
  const l = people(setup({ style, rows: [{ type: 'civilian', count: 8 }, { type: 'police', count: 3 }, { type: 'dwarf', count: 2 }] })), h = style === 'chunky' ? block : human, frames = new Map(framesOf(l).map(F => [F.id, frameRig(h, F, 'T').built.body]));
  for (const p of l) { const F = frames.get(p.frame)!, b = buildOn(h, { ...p.recipe, bindPose: 'T' }, F).body; expect(Math.abs(b.legLen / F.legLen - 1)).toBeLessThan(0.01);
    b.bones.forEach((x, i) => { expect(x.name).toBe(F.bones[i].name); if (!x.socket && !/^(eye|jaw)/.test(x.name)) expect(x.bindPos.distanceTo(F.bones[i].bindPos), `${p.recipe.name} ${x.name}`).toBeLessThan(0.06); }); }
}, 120000);
it('a person and the library of their frame are valid and speak of the same nodes', async () => {
  const l = people(setup({ rows: [{ type: 'civilian', count: 3 }] }));
  for (const p of l) {
    const { built, rig } = frameRig(block, framesOf(l).find(f => f.id === p.frame)!, 'T'), frame = skeletonOf(built.body, 'godot', true).bones, c = buildOn(block, { ...p.recipe, bindPose: 'T' }, built.body);
    const one: XScene = { name: 'P', bones: sharedBones(skeletonOf(c.body, 'godot', true).bones, frame), meshes: meshes(c), skinned: true, clips: [], figure: { scale: p.scale, lift: 0.01 } }, lib: XScene = { name: 'L', bones: frame, meshes: [], skinned: true, clips: [bake(rig, CLIP.walk, { fps: 30, inPlace: true, speed: 1 })], figure: { scale: 1, lift: 0 } };
    for (const s of [one, lib]) { const r = await validator.validateBytes(writeGLB(s)); expect(r.issues.messages.filter((m: any) => m.severity < 2)).toEqual([]); }
    const A = json(writeGLB(one)), B = json(writeGLB(lib)), top = (g: any) => g.nodes.find((n: any) => n.name === 'Figure'); expect(top(A).scale[0]).toBeCloseTo(p.scale, 5); expect(top(B).scale[0]).toBe(1);
    const at = (g: any) => new Map<string, any>(g.nodes.map((n: any) => [n.name, n])), a = at(A), b = at(B); for (const n of frame) { expect(a.has(n.name)).toBe(true); if (!/_socket$|Eye$|^Jaw$/.test(n.name)) expect(a.get(n.name).translation).toEqual(b.get(n.name).translation); }
    expect(Buffer.from(writeFBX(one, { fps: 30, texturePath: 'Textures' })).toString('latin1')).toContain('Figure');
  }
}, 60000);
/** lowest point of the skin in every frame of a clip, moved the way a game would move the exported file */
function soles(c: ReturnType<typeof buildOn>, bones: XBone[], k: Baked): number[] {
  const out: number[] = [], inv = bones.map(b => new Matrix4().fromArray(b.world).invert()), one = new Vector3(1, 1, 1), v = new Vector3(), q = new Vector3();
  for (let f = 0; f < k.count; f += 3) {
    const W: Matrix4[] = []; bones.forEach((b, i) => { const src = i === 0 ? k.root : i === 1 ? k.pelvis : null, t = src ? new Vector3().fromArray(src, f * 3) : new Vector3(...(b.t as [number, number, number])), m = new Matrix4().compose(t, new Quaternion().fromArray(k.rot[i], f * 4), one); W.push(b.parent < 0 ? m : W[b.parent].clone().multiply(m)); });
    const S = W.map((m, i) => m.clone().multiply(inv[i])); let low = 9; for (const p of c.parts) for (let i = 0; i < p.position.length / 3; i++) { let y = 0; v.fromArray(p.position, i * 3); for (let a = 0; a < 4; a++) { const w = p.skinWeight[i * 4 + a]; if (w) y += w * q.copy(v).applyMatrix4(S[p.skinIndex[i * 4 + a]]).y; } low = Math.min(low, y); } out.push(low);
  } return out;
}
it('shared clips keep the soles of everybody on the floor', () => {
  const l = people(setup({ gear: false, rows: [{ type: 'civilian', count: 8 }, { type: 'firefighter', count: 2 }, { type: 'dwarf', count: 2 }] })), frames = new Map(framesOf(l).map(F => [F.id, frameRig(block, F, 'T')])), off: string[] = [];
  for (const p of l) { const F = frames.get(p.frame)!, c = buildOn(block, { ...p.recipe, bindPose: 'T' }, F.built.body), bones = sharedBones(skeletonOf(c.body, 'godot', true).bones, skeletonOf(F.built.body, 'godot', true).bones);
    for (const id of ['idle', 'talk', 'walk']) { const y = soles(c, bones, bake(F.rig, CLIP[id], { fps: 15, inPlace: true, speed: 1 })).map(v => v + soleLift(c.body, F.built.body)), lo = Math.min(...y), hi = Math.max(...y); if (lo < -0.013 || hi > 0.013) off.push(`${p.recipe.name} ${id} ${lo.toFixed(3)}..${hi.toFixed(3)}`); } }
  expect(off).toEqual([]);
}, 60000);
it('both sides of a seam round their weights the same way', () => {
  const P = new Float32Array([0, 1, 0, 0.1, 1, 0, 0, 1.1, 0, 0, 1, 0]), mk = (a: number, b: number) => [a, b, 0, 0], b = frameRig(block, frameOf('civilian', true, 'chunky'), 'T').built.body, m = { name: 'M', color: [1, 1, 1, 1], metal: 0, rough: 1, emissive: [0, 0, 0] } as any;
  const g = writeGLB({ name: 'S', bones: skeletonOf(b, 'godot', true).bones, skinned: true, clips: [], meshes: [{ name: 'M', lod: 0, prims: [{ position: P, normal: new Float32Array(12).fill(0).map((_, i) => (i % 3 === 2 ? 1 : 0)), uv: new Float32Array(8), skinIndex: new Uint8Array([...mk(45, 49), ...mk(45, 49), ...mk(45, 49), ...mk(49, 45)]), skinWeight: new Float32Array([...mk(0.5, 0.5), ...mk(0.5, 0.5), ...mk(0.5, 0.5), ...mk(0.5, 0.5)]), index: new Uint32Array([0, 1, 2, 3, 1, 2]), material: m }] }] } as any);
  const j = json(g), A = j.meshes[0].primitives[0].attributes, bin = 28 + new DataView(g.buffer, g.byteOffset).getUint32(12, true), rd = (i: number, v: number) => { const a = j.accessors[i], o = bin + (j.bufferViews[a.bufferView].byteOffset ?? 0) + (a.byteOffset ?? 0) + v * 4; return [...g.subarray(o, o + 4)]; };
  const w = (v: number) => Object.fromEntries(rd(A.JOINTS_0, v).map((x, k) => [x, rd(A.WEIGHTS_0, v)[k]]).filter(x => x[1])); expect(w(3)).toEqual(w(0));
});
it('finished characters join as they are, on the shared skeletons', () => {
  const smith = generate('blacksmith', 4), tall = generate('civilian', 9), was = JSON.stringify([smith, tall]); smith.name = 'Borys'; smith.mesh.smooth = true; tall.prop.armLen = 0.9; const list = [smith, tall], before = JSON.stringify(list); expect(was).not.toBe('');
  const l = people(setup({ rows: [], list })), a = l[0].recipe; expect(l.map(p => p.key)).toEqual(['list-0', 'list-1']); expect(JSON.stringify(list)).toBe(before); // the originals stay untouched
  expect([a.name, a.outfit, a.skin, a.hair, a.equipment, a.mesh.smooth]).toEqual(['Borys', smith.outfit, smith.skin, smith.hair, smith.equipment, true]); expect(l[1].recipe.prop.armLen).toBeUndefined(); expect(l[0].recipe.macro.height * l[0].scale).toBeCloseTo(smith.macro.height, 0);
  expect(new Set(framesOf(l).map(f => f.id)).size).toBe(framesOf(l).length); expect(people(setup({ list })).slice(0, 29)).toEqual(people(setup())); // nobody else changes
  expect(people(setup({ rows: [], list, gear: false })).flatMap(p => p.recipe.equipment).some(e => /^(hand|shield)/.test(e.socket))).toBe(false);
  expect(people(setup({ rows: [{ type: 'civilian', count: 99 }], list })).length).toBe(MAX_CROWD); expect(() => people(setup({ list: [{ ...smith, archetype: 'nobody' }] }))).toThrow(/nobody/);
});

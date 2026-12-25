import { expect, it } from 'vitest';
import validator from 'gltf-validator';
import { bake, makeRig } from '../src/core/anim';
import { generate } from '../src/core/archetypes';
import { CLIP } from '../src/core/clips';
import { writeFBX } from '../src/export/fbx';
import { writeGLB } from '../src/export/glb';
import { propsFor } from '../src/core/props';
import { propMeshes, skeletonOf } from '../src/export/exporter';
import { lodReady, simplify } from '../src/export/lod';
import { mergePrims, type XPrim } from '../src/export/model';
import { NAMINGS, boneName, type BoneNaming } from '../src/export/names';
import type { XScene } from '../src/export/model';
import { build, meshes } from './util';
const scene = (id: string, n: BoneNaming): XScene => { const c = build(generate(id, 2)), rig = makeRig(c.body, c.parts); return { name: id, bones: skeletonOf(c.body, n, true).bones, meshes: meshes(c), skinned: true, clips: ['walk', 'sword_slash'].map(k => bake(rig, CLIP[k])) }; };
it.each(['knight', 'goblin', 'trooper'])('%s exports as valid glTF', async id => { const r = await validator.validateBytes(writeGLB(scene(id, 'godot'))); expect(r.issues.messages.filter((m: any) => m.severity < 2)).toEqual([]); expect(r.info.animationCount).toBe(2); });
it('FBX has a binary header and every animation stack', () => { const b = writeFBX(scene('orc', 'unity'), { fps: 30, texturePath: 'Textures' }), s = Buffer.from(b).toString('latin1'); expect(s.startsWith('Kaydara FBX Binary')).toBe(true); expect(s).toContain('Hips'); expect(s.split('AnimStack').length).toBeGreaterThan(2); });
it('levels of detail keep blades, axe heads and gun stocks', async () => {
  await lodReady; const reach = (ps: XPrim[]) => { const lo = [9, 9, 9], hi = [-9, -9, -9]; for (const p of ps) for (const v of p.index) for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], p.position[v * 3 + c]); hi[c] = Math.max(hi[c], p.position[v * 3 + c]); } return hi.map((h, c) => h - lo[c]); };
  for (const style of ['chunky', 'realistic'] as const) for (const type of ['scythe', 'halberd', 'pitchfork', 'axe', 'greataxe', 'hatchet', 'pickaxe', 'rifle', 'shotgun', 'crossbow']) { const r = generate('civilian', 3, { style }); r.outfit = []; r.equipment = [{ uid: 'e', type, socket: 'hand_r_socket', mats: [] }] as any; const c = build(r), ms = meshes({ ...c, parts: c.parts.filter(p => p.uid === 'e') }), one = ms[0].prims[0].material, full = mergePrims(ms.map(m => ({ ...m.prims[0], material: one })));
    for (const ratio of [0.5, 0.25]) { const small = full.map(p => simplify(p, ratio)), a = reach(full), b = reach(small); expect(small[0].index.length, `${style} ${type}`).toBeLessThan(full[0].index.length); for (let k = 0; k < 3; k++) expect(b[k], `${style} ${type} ${ratio} ${'xyz'[k]}`).toBeGreaterThan(a[k] * 0.7 - 0.02); } }
});
it('levels of detail shrink and keep valid skinning', async () => { await lodReady; const m = scene('civilian', 'unreal').meshes[0].prims[0], l = simplify(m, 0.4); expect(l.index.length).toBeLessThan(m.index.length * 0.6); const n = l.position.length / 3; for (const i of l.index) expect(i).toBeLessThan(n); for (let v = 0; v < n; v++) expect(l.skinWeight[v * 4] + l.skinWeight[v * 4 + 1] + l.skinWeight[v * 4 + 2] + l.skinWeight[v * 4 + 3]).toBeCloseTo(1, 2); });
it('bone names are unique in every convention', () => { const b = build(generate('civilian', 1)).body.bones; for (const n of Object.keys(NAMINGS) as BoneNaming[]) expect(new Set(b.map(x => boneName(x.name, n))).size).toBe(b.length); });
it.each(['open_door', 'soccer_shot', 'window_smash', 'climb_ladder', 'ride_trot'])('the props of %s export as valid, moving glTF', async id => {
  const rig = (c => makeRig(c.body, c.parts))(build(generate('civilian', 1))), clip = CLIP[id], nodes = propsFor(rig, clip)!.nodes, material = { name: 'M', color: [0.5, 0.5, 0.5, 1] as [number, number, number, number], metal: 0, rough: 0.8, emissive: [0, 0, 0] as [number, number, number], emissiveStrength: 0, alpha: 'OPAQUE' as const, double: false };
  const prims = nodes.flatMap(n => n.parts).map(p => ({ position: p.position, normal: p.normal, uv: p.uv, skinIndex: p.skinIndex, skinWeight: p.skinWeight, index: p.index, material })), sc = (format: 'glb' | 'fbx'): XScene => ({ name: id, bones: [], skinned: false, clips: [], meshes: propMeshes(rig, clip, nodes, prims, { format, fps: 30, speed: 1 }) });
  const r = await validator.validateBytes(writeGLB(sc('glb'))); expect(r.issues.messages.filter((m: any) => m.severity < 2)).toEqual([]); expect(r.info.animationCount).toBe(1); const still = sc('fbx'); expect(still.meshes.every(m => !m.move && m.prims.every(p => p.position.every(Number.isFinite)))).toBe(true); expect(writeFBX(still).length).toBeGreaterThan(1000); });

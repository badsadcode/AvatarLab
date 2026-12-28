import { expect, it } from 'vitest';
import validator from 'gltf-validator';
import { Quaternion } from 'three';
import { makeRig } from '../src/core/anim';
import { ARCHETYPES, generate } from '../src/core/archetypes';
import { buildCharacter } from '../src/core/character';
import { gripClip, grips, weaponScale } from '../src/core/grips';
import type { Part, StyleId } from '../src/core/types';
import { DEFAULT_EXPORT, exportCharacter, skeletonOf, type ExportOptions } from '../src/export/exporter';
import { CLIP } from '../src/core/clips';
import { armParts, headlessParts } from '../src/export/firstperson';
import { writeFBX } from '../src/export/fbx';
import { writeGLB } from '../src/export/glb';
import { block, build, human, meshes } from './util';

const STYLES: StyleId[] = ['chunky', 'realistic', 'stylized', 'lowpoly'], FINGER = /^(index|middle|ring|pinky|thumb)_0[123]_[lr]$/;
const tris = (ps: Part[]) => ps.reduce((a, p) => a + p.index.length / 3, 0);
/** the bone that moves a triangle most */
const owners = (ps: Part[], names: string[]) => { const s = new Set<string>(); for (const p of ps) for (let i = 0; i < p.index.length; i += 3) { const w = new Map<number, number>(); for (let c = 0; c < 3; c++) for (let k = 0; k < 4; k++) { const v = p.index[i + c] * 4 + k; w.set(p.skinIndex[v], (w.get(p.skinIndex[v]) ?? 0) + p.skinWeight[v]); } s.add(names[[...w].sort((a, b) => b[1] - a[1])[0][0]]); } return [...s]; };

it.each(STYLES)('grips on a %s body move one hand and really close it', style => {
  const b = build(generate('soldier', 3, { style })).body, list = grips(b); expect(new Set(list.map(g => g.id)).size).toBe(list.length); expect(weaponScale(b)).toBeGreaterThan(0.7);
  for (const g of list) { const names = [...g.fingers.keys()].map(i => b.bones[i].name); expect(names).toHaveLength(15); expect(names.every(n => FINGER.test(n) && n.endsWith('_' + g.hand))).toBe(true); expect(g.position.length()).toBeLessThan(0.12);
    const bend = (n: string) => { const i = b.boneIndex[`${n}_${g.hand}`], up = b.bones[b.bones[i].parent], rest = up.bindRot.clone().invert().multiply(b.bones[i].bindRot); return (new Quaternion().copy(g.fingers.get(i)!).angleTo(rest) * 180) / Math.PI; }, curl = (f: string) => bend(f + '_01') + bend(f + '_02') + bend(f + '_03');
    if (/^grip_(gun|handle|foregrip)/.test(g.id)) expect(curl('middle') + curl('ring'), g.id).toBeGreaterThan(150); if (g.id === 'grip_gun_safe') expect(curl('index')).toBeLessThan(30); }
  const at = (id: string) => list.find(g => g.id === id)!.fingers.get(b.boneIndex.index_02_r)!; expect(at('grip_gun').angleTo(at('grip_gun_fire'))).toBeGreaterThan(0.1); });

it('grip clips are valid and touch nothing but fingers, in GLB and FBX', async () => {
  const c = build(generate('police', 2)), list = grips(c.body).map(g => gripClip(c.body, g)), bones = skeletonOf(c.body, 'unreal', true).bones, scene = { name: 'P', bones, meshes: meshes(c), skinned: true, clips: list }, glb = writeGLB(scene), r = await validator.validateBytes(glb);
  expect(r.issues.messages.filter((m: any) => m.severity < 2)).toEqual([]); expect(r.info.animationCount).toBe(list.length);
  const j = JSON.parse(new TextDecoder().decode(glb.slice(20, 20 + new DataView(glb.buffer).getUint32(12, true)))); for (const a of j.animations) { expect(a.channels).toHaveLength(15); for (const ch of a.channels) { expect(ch.target.path).toBe('rotation'); expect(j.nodes[ch.target.node].name).toMatch(FINGER); } }
  expect(writeFBX(scene).length).toBeGreaterThan(1000); });

it('the finer chunky hands keep the skeleton and stay sound', () => { const r = generate('soldier', 3), a = buildCharacter(block, r), b = buildCharacter(block.fine, r); expect(block.fine).toBe(block.fine);
  b.body.bones.forEach((x, i) => { expect(x.name).toBe(a.body.bones[i].name); expect(x.bindPos.distanceTo(a.body.bones[i].bindPos)).toBeLessThan(0.004); }); expect(() => makeRig(b.body, b.parts)).not.toThrow();
  const near = tris(armParts(b.body, b.parts, r)), far = tris(armParts(a.body, a.parts, r)); expect(near).toBeGreaterThan(far * 1.4); expect(near).toBeLessThan(9000);
  // cloth cut for one body must never be reused on the other
  for (const p of b.parts) { let long = 0; for (let i = 0; i < p.index.length; i += 3) for (let k = 0; k < 3; k++) { const v = p.index[i + k] * 3, w = p.index[i + ((k + 1) % 3)] * 3; long = Math.max(long, Math.hypot(p.position[v] - p.position[w], p.position[v + 1] - p.position[w + 1], p.position[v + 2] - p.position[w + 2])); } expect(long, p.name).toBeLessThan(0.45); } });

it.each([['soldier', 'chunky'], ['monk', 'chunky'], ['nurse', 'chunky'], ['survivor', 'realistic'], ['zonewanderer', 'chunky']] as [string, StyleId][])('%s (%s) loses the head and nothing else', (id, style) => {
  const r = generate(id, 3, { style }), h = style === 'chunky' ? block : human, c = buildCharacter(h, r), names = c.body.bones.map(b => b.name), bare = buildCharacter(h, r, { noCull: true }).parts, { body, arms } = headlessParts(c.body, c.parts, r, bare), seen = owners([...body, ...arms], names);
  expect(seen.filter(n => /^(head|jaw|eye|face)/.test(n))).toEqual([]); for (const n of ['foot_l', 'foot_r', 'thigh_l', 'upperarm_r']) expect(seen).toContain(n); expect(body.some(p => p.id === 'neck-lid')).toBe(true); expect([...body, ...arms].some(p => p.uid === 'hair' || p.uid === 'beard')).toBe(false);
  const only = owners(armParts(c.body, c.parts, r), names); expect(only).toContain('hand_l'); expect(only.filter(n => /^(pelvis|spine|thigh|calf|foot|ball|neck|head|jaw)/.test(n))).toEqual([]);
  for (const p of [...body, ...arms]) for (const v of p.index) if (v * 3 >= p.position.length) throw new Error(p.name); });

it('no character leaves loose cloth on the first-person arms', () => { const odd: string[] = [];
  for (const a of ARCHETYPES) { const r = generate(a.id, 7, { style: 'chunky' }), c = buildCharacter(block.fine, r), names = c.body.bones.map(b => b.name), arms = armParts(c.body, c.parts, r); if (!c.body.limbless && !owners(arms, names).includes('hand_r')) odd.push(a.id + ' has no hand');
    for (const p of arms) if (/poncho|mantle|jerkin|cloak|cape/i.test(p.name)) odd.push(`${a.id} ${p.name}`); }
  expect(odd).toEqual([]); }, 180000);

it('keeps the grips of each hand in a file of their own for Godot, which would fill them up with the rest pose of every other bone', async () => {
  const r = generate('police', 2), run = async (p: Partial<ExportOptions>) => { const { files } = await exportCharacter(null as any, block, r, { ...DEFAULT_EXPORT, name: 'P', character: false, animations: 'library', clips: ['idle'], ...p }, [CLIP.idle]), json = (f: string) => { const b = files.find(x => x.path === f)!.bytes; return JSON.parse(new TextDecoder().decode(f.endsWith('.json') ? b : b.subarray(20, 20 + new DataView(b.buffer, b.byteOffset).getUint32(12, true)))); }; return { names: files.map(f => f.path), json }; };
  const g = await run({ engine: 'godot' }), clips = (f: string) => g.json(f).animations.map((a: any) => a.name); expect(g.names).toEqual(expect.arrayContaining(['P_Grips.json', 'P_Grips_R.glb', 'P_Grips_L.glb'])); expect(clips('P_Animations.glb')).toEqual(['idle']);
  for (const [f, hand] of [['P_Grips_R.glb', 'right'], ['P_Grips_L.glb', 'left']]) { const listed = g.json('P_Grips.json').grips.filter((x: any) => x.file === f); expect(listed.map((x: any) => x.clip)).toEqual(clips(f)); expect(listed.every((x: any) => x.hand === hand)).toBe(true); const j = g.json(f), moved = new Set<string>(j.animations.flatMap((a: any) => a.channels.map((c: any) => j.nodes[c.target.node].name))); expect(moved.size).toBe(15); for (const n of moved) expect(n).toMatch(hand === 'right' ? /^Right/ : /^Left/); }
  const u = await run({ engine: 'custom' }); expect(u.names.some(n => /_Grips_[RL]/.test(n))).toBe(false); expect(u.json('P_Animations.glb').animations).toHaveLength(9); expect(u.json('P_Grips.json').grips[0].file).toBeUndefined();
});
it('no finger of a grip equals its rest pose exactly, because Godot drops such tracks', () => { for (const id of ['police', 'dwarf']) { const b = build(generate(id, 2)).body, rest = (i: number) => b.bones[b.bones[i].parent].bindRot.clone().invert().multiply(b.bones[i].bindRot); for (const g of grips(b)) { const c = gripClip(b, g); for (const i of c.only!) { const q = new Quaternion().fromArray(c.rot[i]), a = q.angleTo(rest(i)); expect(a, g.id + ' ' + b.bones[i].name).toBeGreaterThan(5e-4); expect(q.angleTo(g.fingers.get(i)!)).toBeLessThan(0.002); } } } });
it('a hand on a handle stays below the crossguard', () => { for (const id of ['police', 'soldier', 'brute']) { const b = buildCharacter(block.fine, generate(id, 3)).body, g = grips(b).filter(x => x.id.startsWith('grip_handle')); expect(g).toHaveLength(2); for (const x of g) { expect(x.position.y).toBeLessThanOrEqual(0); expect(x.position.y).toBeGreaterThanOrEqual(-0.05); } } });

/** Turns a recipe into files. Pure orchestration: build -> textures -> primitives -> LODs -> writers. */
import { Matrix3, Matrix4, Quaternion, Vector3 } from 'three';
import type { AnyHuman } from '../core/base';
import type { BodyState } from '../core/body';
import { bake, makeRig, type Baked, type Clip, type Rig } from '../core/anim';
import { CLIP } from '../core/clips';
import { gripClip, grips, weaponScale, type Grip } from '../core/grips';
import { propsFor } from '../core/props';
import { Stage, type PropNode } from '../core/props-kit';
import { buildCharacter } from '../core/character';
import { EQUIP, buildEquipment } from '../core/equipment';
import { shadeLow } from '../core/facet';
import { Fit } from '../core/fit';
import { FEATURES } from '../core/features';
import { GARMENT } from '../core/wardrobe';
import type { Part, Recipe } from '../core/types';
import { TextureExporter, unfold, type Dressed, type TextureMode } from '../view/atlas';
import type { Viewport } from '../view/viewport';
import { writeFBX } from './fbx';
import { writeGLB } from './glb';
import { armParts, headlessParts } from './firstperson';
import { RAGDOLL_GD, shapeFile } from './ragdoll';
import { compact, lodReady, simplify } from './lod';
import { simplifyFar } from './far';
import { MATERIALS } from '../core/materials';
import { painted } from '../core/paint';
import { imagesOf, kindsOf, mergePrims, type XBone, type XMesh, type XPrim, type XScene } from './model';
import { boneName, safe, type BoneNaming } from './names';

export interface ExportOptions {
  name: string; format: 'glb' | 'fbx'; engine: string;
  character: boolean; parts: boolean; props: boolean; /** chairs, doors, balls… that go with the chosen clips */ stage?: boolean; skeleton: boolean; animations: 'none' | 'embedded' | 'library' | 'files'; looseTextures: boolean; recipe: boolean;
  /** hand poses for weapons the game adds itself, as clips that move only the fingers */ grips: boolean; /** grey pictures that tell skin, cloth, leather and hair apart; not for tiled textures */ masks: boolean; /** solids for ragdolls and hit tests */ shapes: boolean; /** first person: arms on their own */ fpArms: boolean; /** first person: the body without its head */ fpBody: boolean;
  textures: TextureMode; /** atlas only: no two surfaces share texture space, for painting by hand */ uniqueUv: boolean; textureSize: number; mergeMeshes: boolean; splitBody: boolean;
  lods: number[];                       // triangle ratios of the extra levels, e.g. [0.5, 0.25]
  /** keep to those ratios even where that patches the texture together, for people far away. Off: the texture stays whole, but smooth low-poly bodies get holes and stay heavy */ strictLods: boolean;
  lodFiles: boolean;                    // separate files instead of _LODn meshes in one file
  bones: BoneNaming; sockets: boolean; bindPose: 'A' | 'T'; expressions: boolean; normalY: 'gl' | 'dx';
  only?: string[];                      // limit parts and props to these items
  clips: string[]; fps: number; rootMotion: boolean; speed: number;
}
export interface OutFile { path: string; bytes: Uint8Array }
export const DEFAULT_EXPORT: ExportOptions = { name: '', format: 'glb', engine: 'godot', character: true, parts: false, props: false, stage: false, skeleton: false, animations: 'embedded', looseTextures: false, recipe: false, grips: true, shapes: false, masks: false, fpArms: false, fpBody: false, textures: 'atlas', uniqueUv: false, textureSize: 2048, mergeMeshes: true, splitBody: false, strictLods: true, lods: [], lodFiles: false, bones: 'godot', sockets: true, bindPose: 'T', expressions: false, normalY: 'gl', clips: ['idle', 'walk', 'run', 'jump'], fps: 30, rootMotion: false, speed: 1 };
export const ENGINES: Record<string, { label: string; hint: string; set: Partial<ExportOptions> }> = {
  godot: { label: 'Godot 4', hint: 'GLB with humanoid profile names. Drop it into the project folder.', set: { format: 'glb', bones: 'godot', normalY: 'gl', bindPose: 'T' } },
  unity: { label: 'Unity', hint: 'FBX in T-pose. Set Rig to Humanoid in the import settings; LODs are named for automatic LOD groups.', set: { format: 'fbx', bones: 'unity', normalY: 'gl', bindPose: 'T', looseTextures: true } },
  unreal: { label: 'Unreal Engine 5', hint: 'FBX with mannequin bone names, A-pose and DirectX normal maps.', set: { format: 'fbx', bones: 'unreal', normalY: 'dx', bindPose: 'A', looseTextures: true } },
  custom: { label: 'Blender / custom', hint: 'Standard glTF 2.0 binary. Pick your own settings below.', set: { format: 'glb', bones: 'unreal', normalY: 'gl' } },
};

/** readable, unique mesh names per logical item */
export function groups(parts: Part[], r: Recipe): { uid: string; name: string; parts: Part[] }[] {
  const out = new Map<string, { uid: string; name: string; parts: Part[] }>(), used = new Set<string>();
  for (const p of parts) { const uid = p.kind === 'body' ? 'body' : p.uid ?? 'face'; let g = out.get(uid);
    if (!g) { const ga = r.outfit.find(x => x.uid === uid), eq = r.equipment.find(x => x.uid === uid); const label = uid === 'body' ? 'Body' : uid === 'face' ? 'Face' : uid === 'hair' ? 'Hair' : uid === 'beard' ? 'Beard' : ga ? GARMENT[ga.type].label : uid === 'auto-under' ? 'Briefs' : uid === 'auto-bra' ? 'Bra' : eq ? (eq.asset ? r.assets[eq.asset]?.name : EQUIP[eq.type]?.label) ?? 'Item' : uid.startsWith('feature-') ? FEATURES[uid.slice(8)]?.label ?? uid.slice(8) : p.name; let name = safe(label), k = 2; while (used.has(name)) name = `${safe(label)}_${k++}`; used.add(name); out.set(uid, (g = { uid, name, parts: [] })); }
    g.parts.push(p); }
  return [...out.values()];
}
export const prim = (p: Part, t: Dressed): XPrim => { const x: XPrim = { position: p.position, normal: p.normal, uv: t.uv, skinIndex: p.skinIndex, skinWeight: p.skinWeight, index: p.index, morphs: p.morphs, flat: p.flat, material: t.mat }; return t.back ? withBack(x) : x; };
/** the same surface seen from behind, added to the mesh */
function withBack(p: XPrim): XPrim {
  const n = p.position.length / 3, twice = <T extends Float32Array | Uint8Array>(a: T): T => { const o = new (a.constructor as new (l: number) => T)(a.length * 2); o.set(a); o.set(a, a.length); return o; }, normal = twice(p.normal), index = new Uint32Array(p.index.length * 2); for (let i = n * 3; i < normal.length; i++) normal[i] = -normal[i];
  index.set(p.index); for (let i = 0; i < p.index.length; i += 3) index.set([p.index[i] + n, p.index[i + 2] + n, p.index[i + 1] + n], p.index.length + i); return { ...p, position: twice(p.position), normal, uv: twice(p.uv), skinIndex: twice(p.skinIndex), skinWeight: twice(p.skinWeight), index, morphs: p.morphs?.map(m => ({ name: m.name, position: twice(m.position) })) };
}
const HELD = /^(hand|shield)/;
/** One mesh for the person and one for each thing in the hands, so a game can still hide the sword. A face with expressions stays apart too: they would store every vertex of the whole mesh 13 times over */
function gather(gs: { uid: string; name: string }[], prims: Map<string, XPrim[]>, r: Recipe, name: string): XMesh[] {
  const held = new Set(r.equipment.filter(e => HELD.test(e.socket)).map(e => e.uid)), rest = gs.filter(g => !held.has(g.uid)).flatMap(g => prims.get(g.uid)!), face = rest.filter(p => p.morphs?.length), body = rest.filter(p => !p.morphs?.length);
  return [{ name, lod: 0, prims: mergePrims(body) }, ...(face.length ? [{ name: 'Face', lod: 0, prims: mergePrims(face) }] : []), ...gs.filter(g => held.has(g.uid)).map(g => ({ name: 'Held_' + g.name, lod: 0, prims: mergePrims(prims.get(g.uid)!) }))].filter(m => m.prims.length);
}
/** what the engine draws one by one: every material of every mesh */
export function drawCalls(parts: Part[], r: Recipe, merge: boolean): number { const held = new Set(r.equipment.filter(e => HELD.test(e.socket)).map(e => e.uid)), face = (p: Part) => !!p.morphs?.length; return new Set(parts.map(p => { const u = p.kind === 'body' ? 'body' : p.uid ?? 'face', D = MATERIALS[p.material.mat?.type ?? '']?.alpha; return (merge ? (held.has(u) ? u : face(p) ? 'face' : '') : u) + (D ? '|glass' : p.material.alpha || p.material.kind === 'lash' ? '|cut' : ''); })).size; }

export function skeletonOf(b: BodyState, naming: BoneNaming, sockets: boolean): { bones: XBone[]; map: Int32Array } {
  const map = new Int32Array(b.bones.length).fill(-1), bones: XBone[] = [];
  b.bones.forEach((x, i) => { if (x.socket && !sockets) { map[i] = map[x.parent]; return; } map[i] = bones.length; const pr = x.parent < 0 ? null : b.bones[x.parent], t = x.parent < 0 ? x.bindPos : x.offset, r = pr ? pr.bindRot.clone().invert().multiply(x.bindRot).normalize() : x.bindRot;
    bones.push({ name: boneName(x.name, naming), parent: x.parent < 0 ? -1 : map[x.parent], t: [t.x, t.y, t.z], r: [r.x, r.y, r.z, r.w], world: new Float32Array(new Matrix4().compose(x.bindPos, x.bindRot, new Vector3(1, 1, 1)).elements) }); });
  return { bones, map };
}
const REGION: [RegExp, string][] = [[/^(neck|head|jaw|eye)/, 'Head'], [/^(hand|index|middle|ring|pinky|thumb)\w*_l/, 'Hand_L'], [/^(hand|index|middle|ring|pinky|thumb)\w*_r/, 'Hand_R'], [/^(upperarm|lowerarm)_l/, 'Arm_L'], [/^(upperarm|lowerarm)_r/, 'Arm_R'], [/^(thigh|calf)_l/, 'Leg_L'], [/^(thigh|calf)_r/, 'Leg_R'], [/^(foot|ball)_l/, 'Foot_L'], [/^(foot|ball)_r/, 'Foot_R']];
/** cut the body into head, torso, arms, hands, legs and feet */
function splitBody(p: XPrim, b: BodyState): [string, XPrim][] {
  const reg = b.bones.map(x => REGION.find(([re]) => re.test(x.name))?.[1] ?? 'Torso'), by = new Map<string, number[]>();
  for (let i = 0; i < p.index.length; i += 3) { const s = new Map<string, number>(); for (let k = 0; k < 3; k++) { const v = p.index[i + k]; for (let j = 0; j < 4; j++) { const w = p.skinWeight[v * 4 + j]; if (w) s.set(reg[p.skinIndex[v * 4 + j]], (s.get(reg[p.skinIndex[v * 4 + j]]) ?? 0) + w); } } const r = [...s].sort((a, c) => c[1] - a[1])[0][0], l = by.get(r); if (l) l.push(p.index[i], p.index[i + 1], p.index[i + 2]); else by.set(r, [p.index[i], p.index[i + 1], p.index[i + 2]]); }
  return [...by].map(([r, idx]) => [r, compact(p, new Uint32Array(idx))]);
}
export const remap = (p: XPrim, map: Int32Array): XPrim => ({ ...p, skinIndex: p.skinIndex.map(i => Math.max(0, map[i])) as Uint8Array });

/** the props of one clip as separate meshes, with a key per frame. FBX gets them where they are first seen */
export function propMeshes(R: Rig, clip: Clip, nodes: PropNode[], prims: XPrim[], o: Pick<ExportOptions, 'format' | 'fps' | 'speed'>): XMesh[] {
  const count = Math.max(2, Math.round(clip.dur * o.fps) + 1), times = Float32Array.from({ length: count }, (_, k) => (k / (count - 1)) * (clip.dur / o.speed)), S = new Stage(R, clip, true), used = new Map<string, number>(); let at = 0;
      return nodes.map(node => { const k = used.get(node.name) ?? 0; used.set(node.name, k + 1); const move = { times, t: new Float32Array(count * 3), r: new Float32Array(count * 4), s: new Float32Array(count * 3) }, p = new Vector3(), q = new Quaternion(), z = new Vector3(), last = new Quaternion(); let seen: Matrix4 | null = null; const mats = Array.from(times, (_, f) => { const v = f / (count - 1), m = node.at(v * clip.dur, b => S.bone(b, v).clone()); seen ??= m; return m; });
        mats.forEach((m, f) => { (m ?? mats.slice(0, f).reverse().find(Boolean) ?? seen ?? new Matrix4()).decompose(p, q, z); if (!m) z.setScalar(0); if (f && q.dot(last) < 0) q.set(-q.x, -q.y, -q.z, -q.w); last.copy(q); p.toArray(move.t, f * 3); q.toArray(move.r, f * 4); z.toArray(move.s, f * 3); });
        const ps = mergePrims(node.parts.map(() => prims[at++])); if (o.format === 'fbx') { const m = seen ?? new Matrix4(), nm = new Matrix3().getNormalMatrix(m); for (const x of ps) { x.position = x.position.slice(); x.normal = x.normal.slice(); for (let j = 0; j < x.position.length; j += 3) { p.fromArray(x.position, j).applyMatrix4(m).toArray(x.position, j); p.fromArray(x.normal, j).applyMatrix3(nm).normalize().toArray(x.normal, j); } } }
        return { name: safe(node.name) + (k ? '_' + (k + 1) : ''), lod: 0, prims: ps, ...(o.format === 'glb' ? { move } : {}) }; });
}

/** what a game needs besides the clips: where the second hand goes on the weapon */
export function gripSheet(list: Grip[], scale: number, o: Pick<ExportOptions, 'bones' | 'sockets'>, file?: (hand: Grip['hand']) => string) {
  const round = (v: number[]) => v.map(x => +x.toFixed(4));
  return JSON.stringify({ about: 'Weapon axes: origin in the middle of the grip, +Y up, +Z towards the target, metres. Parent the weapon to hand_r_socket, moved by minus the position of the right-hand grip, and give it weaponScale. For the left hand, bring hand_l_socket to: place of the marker + position (metres), with this rotation (quaternion x y z w), both along the axes of the weapon.', weaponScale: +scale.toFixed(4), bones: o.bones, sockets: o.sockets,
    grips: list.map(g => ({ clip: g.id, label: g.label, use: g.hint, hand: g.hand === 'r' ? 'right' : 'left', ...(file ? { file: file(g.hand) } : {}), point: g.point, position: round(g.position.toArray()), rotation: round(g.rotation.toArray()) })) }, null, 1);
}

/**
 * Grips in a file for each hand. Godot gives every clip of a file a track for every bone that any of them moves, at rest where the clip itself has none.
 * Next to a walk, a grip would hold the whole body in its rest pose; next to the grips of the other hand it would open that hand.
 */
export const gripFiles = (list: Grip[], clips: Baked[], base: string): [string, Baked[]][] => HANDS.map((h): [string, Baked[]] => [gripFile(base, h), clips.filter((_, i) => list[i].hand === h)]).filter(x => x[1].length);
const HANDS = ['r', 'l'] as const;
export const gripFile = (base: string, hand: Grip['hand']) => `${base}_${hand.toUpperCase()}`;

/** the same meshes with fewer triangles. `strict`: where the careful way ends up with clearly more than was asked for, only the shape counts (far.ts) */
export const levels = (m: XMesh[], ratio: number, lod: number, suffix: boolean, strict = true): XMesh[] => m.map(x => ({ name: suffix ? `${x.name}_LOD${lod}` : x.name, lod, prims: x.prims.map(p => { const q = simplify(p, ratio); return strict && q.index.length > p.index.length * ratio * 1.1 ? simplifyFar(p, ratio) : q; }) }));
export type Progress = (label: string, done: number) => void;
export const breathe = () => new Promise<void>(r => setTimeout(r, 0));

export async function exportCharacter(vp: Viewport, h: AnyHuman, recipe: Recipe, o: ExportOptions, clips: Clip[], progress: Progress = () => {}): Promise<{ files: OutFile[]; scene: XScene }> {
  await lodReady; progress('Building geometry', 0.02); await breathe();
  const r = structuredClone(recipe); r.bindPose = o.bindPose; const name = safe(o.name || r.name), files: OutFile[] = [], write = (s: XScene) => (o.format === 'glb' ? writeGLB(s) : writeFBX(s, { fps: o.fps, texturePath: 'Textures' })), emit = (path: string, s: XScene) => { files.push({ path: `${path}.${o.format}`, bytes: write(s) }); for (const k of kindsOf(s)) { const at = `Masks/${k.name}.png`; if (!files.some(f => f.path === at)) files.push({ path: at, bytes: k.png }); } };
  const coat = painted(r) && o.textures !== 'palette', apartUv = o.uniqueUv || coat, asAtlas = o.textures === 'atlas' || coat, cut = (ps: Part[]) => (asAtlas && apartUv ? ps.map(unfold) : ps), built = buildCharacter(h, r, { morphs: o.expressions }), whole = { ...built, parts: cut(built.parts) }, { bones, map } = skeletonOf(whole.body, o.bones, o.sockets), tx = () => new TextureExporter(vp, r, o.textureSize, o.normalY === 'dx' && o.format === 'fbx', undefined, o.masks);
  const dress = async (t: TextureExporter, parts: Part[], base: string, side: number, coated = coat) => { if (o.textures === 'palette') return t.palette(parts, base); if (asAtlas) return (await t.atlas(parts, base, side, apartUv, coated ? whole.body : undefined)).out; /* paint needs a place of its own for every spot */ const out = []; for (const p of parts) out.push(await t.tiled(p)); return out; };

  // ---- clips
  const baked: Baked[] = [], rig = clips.length && o.animations !== 'none' ? makeRig(whole.body, whole.parts) : null;
  if (rig) for (let i = 0; i < clips.length; i++) { if (i % 6 === 0) { progress('Baking animation: ' + clips[i].label, 0.05 + (0.15 * i) / clips.length); await breathe(); } const k = bake(rig, clips[i], { fps: o.fps, inPlace: !o.rootMotion, speed: o.speed }); baked.push({ ...k, rot: k.rot.filter((_, b) => o.sockets || !whole.body.bones[b].socket) }); }

  // ---- poses for weapons the game puts into the hands
  const held = o.grips && o.animations !== 'none' ? grips(whole.body) : [], holds = held.map(g => { const k = gripClip(whole.body, g); return { ...k, rot: k.rot.filter((_, b) => o.sockets || !whole.body.bones[b].socket) }; }); const apart = o.engine === 'godot'; if (!apart) baked.push(...holds);
  if (held.length) files.push({ path: `${name}_Grips.json`, bytes: new TextEncoder().encode(gripSheet(held, weaponScale(whole.body), o, apart ? s => `${gripFile(name + '_Grips', s)}.${o.format}` : undefined)) });
  if (apart) for (const [n, clips] of gripFiles(held, holds, name + '_Grips')) emit(n, { name: n, bones, meshes: [], skinned: true, clips });

  // ---- complete character
  const scene: XScene = { name, bones, meshes: [], clips: o.animations === 'embedded' ? baked : [], skinned: true };
  if (o.character || o.looseTextures) { progress('Baking textures', 0.22); await breathe(); const t = tx(), uvs = await dress(t, whole.parts, name, o.textureSize), byPart = new Map(whole.parts.map((p, i) => [p, remap(prim(p, uvs[i]), map)])); let meshes: XMesh[] = [];
  for (const g of groups(whole.parts, r)) { const ps = g.parts.map(p => byPart.get(p)!); if (g.uid === 'body' && o.splitBody) ps.forEach(p => splitBody(p, { ...whole.body, bones: whole.body.bones.filter(b => o.sockets || !b.socket) }).forEach(([rn, q]) => meshes.push({ name: 'Body_' + rn, lod: 0, prims: [q] }))); else meshes.push({ name: g.name, lod: 0, prims: mergePrims(ps) }); }
  if (o.mergeMeshes && !o.splitBody) { const gs = groups(whole.parts, r); meshes = gather(gs, new Map(gs.map(g => [g.uid, g.parts.map(p => byPart.get(p)!)])), r, name); }
  scene.meshes = meshes;
  if (o.character) { progress('Writing character', 0.45); await breathe(); const many = o.lods.length > 0;
    if (many && !o.lodFiles) { scene.meshes = [...levels(meshes, 1, 0, true), ...o.lods.flatMap((q, i) => levels(meshes, q, i + 1, true, o.strictLods))]; emit(name, scene); }
    else { emit(name, scene); for (let i = 0; many && i < o.lods.length; i++) { progress(`Simplifying LOD ${i + 1}`, 0.5 + i * 0.04); await breathe(); emit(`${name}_LOD${i + 1}`, { ...scene, meshes: levels(meshes, o.lods[i], i + 1, false, o.strictLods), clips: [] }); } } }
  if (o.looseTextures) for (const im of imagesOf(scene)) files.push({ path: `Textures/${im.name}.png`, bytes: im.png }); }

  // ---- first person: arms alone, and the body as seen by its own eyes. The chunky arms are rebuilt with finer hands
  if (o.fpArms || o.fpBody) { const file = async (suffix: string, sets: [string, Part[]][], side: number) => { const ps = sets.flatMap(x => x[1]), u = await dress(tx(), ps, name + suffix, side), at = new Map(ps.map((p, i) => [p, remap(prim(p, u[i]), map)]));
      const m: XMesh[] = o.mergeMeshes ? sets.map(([n, l]) => ({ name: n, lod: 0, prims: mergePrims(l.map(p => at.get(p)!)) })) : sets.flatMap(([n, l]) => groups(l, r).map(g => ({ name: `${n}_${g.name}`, lod: 0, prims: mergePrims(g.parts.map(p => at.get(p)!)) })));
      emit(name + suffix, { name: name + suffix, bones, skinned: true, clips: o.animations === 'embedded' ? baked : [], meshes: m.filter(x => x.prims.length) }); };
    if (o.fpArms) { progress('Writing first-person arms', 0.56); await breathe(); const near = h.kind === 'block' ? buildCharacter(h.fine, r) : built; await file('_FP_Arms', [['Arms', cut(armParts(near.body, near.parts, r))]], o.textureSize); }
    if (o.fpBody) { progress('Writing first-person body', 0.58); await breathe(); const { body, arms } = headlessParts(built.body, built.parts, r, buildCharacter(h, r, { noCull: true }).parts); await file('_FP_Body', [['Body', cut(body)], ['Arms', cut(arms)]], o.textureSize); } }

  // ---- modular parts: uncovered body, one file per item, all on the same skeleton
  if (o.parts) { const full = buildCharacter(h, r, { morphs: o.expressions, noCull: true }), gs = groups(cut(full.parts), r).filter(g => !o.only || o.only.includes(g.uid)); for (let i = 0; i < gs.length; i++) { const g = gs[i]; progress('Writing part: ' + g.name.replace(/_/g, ' '), 0.6 + (0.2 * i) / gs.length); await breathe(); const u = await dress(tx(), g.parts, `${name}_${g.name}`, g.uid === 'body' ? o.textureSize : Math.min(1024, o.textureSize)), ps = mergePrims(g.parts.map((p, k) => remap(prim(p, u[k]), map))); const m: XMesh[] = g.uid === 'body' && o.splitBody ? ps.flatMap(p => splitBody(p, whole.body).map(([rn, q]) => ({ name: 'Body_' + rn, lod: 0, prims: [q] }))) : [{ name: g.name, lod: 0, prims: ps }]; emit(`Parts/${name}_${g.name}`, { name: g.name, bones, skinned: true, clips: [], meshes: o.lods.length ? [...levels(m, 1, 0, true), ...o.lods.flatMap((q, j) => levels(m, q, j + 1, true))] : m }); } }

  // ---- props: static, origin at the grip, ready to parent to a socket
  if (o.props) { const flat = r.style === 'chunky' || r.style === 'lowpoly', done = new Set<string>(); for (const e of r.equipment) { const d = EQUIP[e.type]; if (e.hidden || (!d && !e.asset) || (o.only && !o.only.includes(e.uid))) continue; let ps: Part[], bone = whole.body.bones[whole.body.boneIndex[e.socket]];
      if (e.asset) { if (r.assets[e.asset]?.mode !== 'rigid') continue; ps = whole.parts.filter(p => p.uid === e.uid); } else { const f = new Fit(whole.body, { skirts: [], bootTop: 9, gloveTop: 9, torsoCap: 9, torsoMax: 0, hipMax: 0 }); f.uid = e.uid; bone = whole.body.bones[whole.body.boneIndex[d.socket]]; buildEquipment(f, { ...e, socket: d.socket, offset: undefined, rot: undefined }); ps = flat ? f.parts.map(p => shadeLow(p, r.mesh.smooth, 16, 55)) : f.parts; ps = cut(ps); }
      let n = safe(d?.label ?? r.assets[e.asset!].name); while (done.has(n)) n += '_2'; done.add(n); const inv = new Matrix4().compose(bone.bindPos, bone.bindRot, new Vector3(1, 1, 1)).invert(), q = new Quaternion().setFromRotationMatrix(inv), v = new Vector3();
      const u = await dress(tx(), ps, n, Math.min(1024, o.textureSize)), prims = mergePrims(ps.map((p, k) => { const x = prim(p, u[k]); x.position = x.position.slice(); x.normal = x.normal.slice(); for (let i = 0; i < x.position.length; i += 3) { v.fromArray(x.position, i).applyMatrix4(inv).toArray(x.position, i); v.fromArray(x.normal, i).applyQuaternion(q).toArray(x.normal, i); } return x; })); const m = [{ name: n, lod: 0, prims }]; progress('Writing prop: ' + n, 0.84); await breathe(); emit(`Props/${n}`, { name: n, bones: [], skinned: false, clips: [], meshes: o.lods.length ? [...levels(m, 1, 0, true), ...o.lods.flatMap((k, j) => levels(m, k, j + 1, true))] : m }); } }
  // ---- what the clips play with: one file per clip, origin where the character's root is, so both can be dropped at the same spot
  if (o.stage) { const R = rig ?? makeRig(whole.body, whole.parts); for (let i = 0; i < o.clips.length; i++) { const raw = clips.find(c => c.id === o.clips[i]) ?? CLIP[o.clips[i]], clip = raw?.forBody?.(R) ?? raw, set = clip && propsFor(R, clip); if (!set) continue; progress('Writing props: ' + clip.label, 0.86 + (0.08 * i) / o.clips.length); await breathe();
      const parts = cut(set.nodes.flatMap(n => n.parts)), n = `${name}_${clip.id}_Props`, u = await dress(tx(), parts, n, Math.min(1024, o.textureSize), false), meshes = propMeshes(R, clip, set.nodes, parts.map((p, k) => prim(p, u[k])), o);
      emit(`Props/${n}`, { name: clip.id, bones: [], skinned: false, clips: [], meshes }); } }
  const bare = { name: name + '_Skeleton', bones, meshes: [], skinned: true };
  if (o.skeleton) emit(name + '_Skeleton', { ...bare, clips: [] });
  if (o.animations === 'library') emit(name + '_Animations', { ...bare, name: name + '_Animations', clips: baked });
  if (o.animations === 'files') for (let i = 0; i < baked.length; i++) { if (i % 8 === 0) { progress('Writing animations', 0.88 + (0.1 * i) / baked.length); await breathe(); } emit(`Animations/${name}_${baked[i].clip.id}`, { ...bare, name: baked[i].clip.id, clips: [baked[i]] }); }
  if (o.shapes) { progress('Measuring the body', 0.98); await breathe(); const enc = new TextEncoder(); files.push({ path: `${name}_Shapes.json`, bytes: enc.encode(shapeFile(h, r, o.bones)) }); if (o.engine === 'godot') files.push({ path: 'avatar_ragdoll.gd', bytes: enc.encode(RAGDOLL_GD) }); }
  if (o.recipe) files.push({ path: `${name}.avatar.json`, bytes: new TextEncoder().encode(JSON.stringify(recipe)) });
  progress('Done', 1); return { files, scene };
}

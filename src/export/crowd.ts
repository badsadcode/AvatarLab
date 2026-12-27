/** Writes a crowd: one small file per person, one animation library per shared skeleton, and a list of who is who. What makes them fit together is explained in core/crowd.ts. */
import type { AnyHuman } from '../core/base';
import { duoFor, otherId, pairFacts, pairOf, PAIRS_ABOUT } from '../core/pair';
import { bake, makeRig, type Baked, type Clip, type Rig } from '../core/anim';
import { buildCharacter, type Built } from '../core/character';
import { buildOn, framesOf, people, soleLift, type CrowdSetup, type Frame, type Person } from '../core/crowd';
import { ARCHETYPE } from '../core/archetypes';
import { gripClip, grips, weaponScale } from '../core/grips';
import type { Part, Recipe } from '../core/types';
import { painted } from '../core/paint';
import { TextureExporter, unfold, type Dressed } from '../view/atlas';
import type { Viewport } from '../view/viewport';
import { breathe, gripFile, gripFiles, gripSheet, groups, levels, prim, remap, skeletonOf, type ExportOptions, type OutFile, type Progress } from './exporter';
import { RAGDOLL_GD, SHAPES_ABOUT, shapeSheet } from './ragdoll';
import { writeFBX } from './fbx';
import { writeGLB } from './glb';
import { lodReady } from './lod';
import { imagesOf, kindsOf, mergePrims, tris, type XBone, type XMesh, type XPrim, type XScene } from './model';
import { safe } from './names';

export type CrowdOptions = Pick<ExportOptions, 'format' | 'bones' | 'sockets' | 'bindPose' | 'normalY' | 'fps' | 'rootMotion' | 'speed' | 'grips' | 'shapes' | 'masks' | 'expressions' | 'looseTextures' | 'textureSize' | 'lods'> & Partial<Pick<ExportOptions, 'strictLods'>> & { /** adds the example script */ godot: boolean; /** palette: everybody shares one tiny texture. atlas: each their own */ textures: 'palette' | 'atlas' };
const enc = (s: string) => new TextEncoder().encode(s), HELD = /^(hand|shield)/;

/** The shared joints, holding this person's flesh. Attachment points, eyes, jaw, tails and tentacles sit where this body has them; no clip ever moves those from their place */
export function sharedBones(own: XBone[], frame: XBone[]): XBone[] { const at = new Map(frame.map(b => [b.name, b])); return own.map(b => { const f = at.get(b.name); return !f || /_socket$|^(eye|jaw)|Eye$|^Jaw$|\d_\d\d$|^tail_/.test(b.name) ? b : { ...b, t: f.t, r: f.r }; }); }

/** plain body of a frame, with arms that swing clear of its widest member */
export function frameRig(h: AnyHuman, F: Frame, bindPose: 'A' | 'T'): { built: Built; rig: Rig } { const built = buildCharacter(h, { ...F.recipe, bindPose }); return { built, rig: makeRig(built.body, built.parts) }; }
const widen = (R: Rig, m: Rig) => { if (m.armClear <= R.armClear) return; R.armClear = m.armClear; R.girth = m.girth; R.stout = m.stout; };

export async function exportCrowd(vp: Viewport, h: AnyHuman, setup: CrowdSetup, o: CrowdOptions, clips: Clip[], progress: Progress = () => {}): Promise<OutFile[]> {
  await lodReady; const list = people(setup), name = safe(setup.name || 'Crowd'), files: OutFile[] = [], write = (path: string, s: XScene) => files.push({ path: `${path}.${o.format}`, bytes: o.format === 'glb' ? writeGLB(s) : writeFBX(s, { fps: o.fps, texturePath: 'Textures' }) });
  const frames = new Map(framesOf(list).map(F => { const x = frameRig(h, F, o.bindPose); return [F.id, { F, ...x, ...skeletonOf(x.built.body, o.bones, o.sockets) }]; }));
  const build = (p: Person): { r: Recipe; c: Built } => { const r = { ...p.recipe, bindPose: o.bindPose }; return { r, c: buildOn(h, r, frames.get(p.frame)!.built.body, { morphs: o.expressions }) }; };
  const loose = new Map<string, Uint8Array>(), masks = new Map<string, Uint8Array>(), dx = o.normalY === 'dx' && o.format === 'fbx', facts: object[] = [], digits = String(list.length).length;

  // ---- people. With a shared palette everybody has to be known before the first file can be written
  const save = (p: Person, r: Recipe, c: Built, parts: Part[], looks: Dressed[], i: number) => {
    const { bones, map } = skeletonOf(c.body, o.bones, o.sockets), at = new Map(parts.map((q, k) => [q, { ...remap(prim(q, looks[k]), map), ...(o.expressions ? {} : { morphs: undefined }) }])), held = new Set(r.equipment.filter(e => HELD.test(e.socket)).map(e => e.uid));
    // one mesh for the person, and one for each thing in the hands so the game can hide it. Expressions store every vertex of their mesh 13 times over, so the face gets its own small one
    const gs = groups(parts, r), get = (l: typeof gs) => mergePrims(l.flatMap(g => g.parts.map(q => at.get(q)!))), rest = gs.filter(g => !held.has(g.uid)).flatMap(g => g.parts.map(q => at.get(q)!)), face = rest.filter(q => q.morphs), hands = gs.filter(g => held.has(g.uid)), base: XMesh[] = [{ name: 'Person', lod: 0, prims: mergePrims(rest.filter(q => !q.morphs)) }, ...(face.length ? [{ name: 'Face', lod: 0, prims: mergePrims(face) }] : []), ...hands.map(g => ({ name: 'Held_' + g.name, lod: 0, prims: get([g]) }))];
    const id = `${String(i + 1).padStart(digits, '0')}_${safe(r.name)}`, scene: XScene = { name: id, bones: sharedBones(bones, frames.get(p.frame)!.bones), skinned: true, clips: [], figure: { scale: p.scale, lift: +(soleLift(c.body, frames.get(p.frame)!.built.body) * p.scale).toFixed(4) }, meshes: o.lods.length ? [...levels(base, 1, 0, true), ...o.lods.flatMap((q, k) => levels(base, q, k + 1, true, o.strictLods))] : base };
    write(id, scene); if (o.looseTextures || o.textures === 'palette') for (const im of imagesOf(scene)) loose.set(im.name, im.png); for (const k of kindsOf(scene)) masks.set(k.name, k.png);
    facts.push({ file: `${id}.${o.format}`, name: r.name, type: r.archetype, typeLabel: ARCHETYPE[r.archetype].label, sex: r.macro.gender < 0.5 ? 'female' : 'male', frame: p.frame, scale: p.scale, height: +(c.body.height * p.scale).toFixed(3), triangles: Math.round(base.reduce((a, m) => a + tris(m), 0)), held: hands.map(g => 'Held_' + g.name), ...(o.shapes ? { shapes: shapeSheet(h, { ...r, macro: { ...r.macro, height: c.body.height * 100 } }, o.bones, p.scale) } : {}) }); };
  if (o.textures === 'palette') {
    const all: { p: Person; r: Recipe; c: Built }[] = [], owner = new Map<Part, Recipe>(); for (let i = 0; i < list.length; i++) { progress(`Building ${list[i].recipe.name}`, (0.45 * i) / list.length); await breathe(); const b = build(list[i]); all.push({ p: list[i], ...b }); b.c.parts.forEach(q => owner.set(q, b.r)); widen(frames.get(list[i].frame)!.rig, makeRig(b.c.body, b.c.parts)); }
    const parts = all.flatMap(x => x.c.parts); if (parts.length) { const looks = await new TextureExporter(vp, all[0].r, o.textureSize, dx, h, o.masks).palette(parts, name + '_Colours', q => owner.get(q)!); for (const l of looks) for (const im of [l.mat.map, l.mat.orm, l.mat.emissiveMap]) if (im && o.format === 'glb') im.uri = `Textures/${im.name}.png`; let k = 0; for (let i = 0; i < all.length; i++) { progress(`Writing ${all[i].r.name}`, 0.45 + (0.3 * i) / all.length); await breathe(); const n = all[i].c.parts.length; save(all[i].p, all[i].r, all[i].c, all[i].c.parts, looks.slice(k, k + n), i); k += n; } }
  } else for (let i = 0; i < list.length; i++) { const p = list[i]; progress(`Building ${p.recipe.name}`, (0.75 * i) / list.length); await breathe(); const { r, c } = build(p); widen(frames.get(p.frame)!.rig, makeRig(c.body, c.parts)); const coat = painted(r), parts = coat ? c.parts.map(unfold) : c.parts, looks = (await new TextureExporter(vp, r, o.textureSize, dx, h, o.masks).atlas(parts, `${String(i + 1).padStart(digits, '0')}_${safe(r.name)}`, o.textureSize, coat, coat ? c.body : undefined)).out; save(p, r, c, parts, looks, i); }

  // ---- one library per skeleton
  const couples = clips.filter(c => pairOf(c.id)?.role === 'a'), sheets: object[] = []; let done = 0, total = frames.size * Math.max(1, clips.length);
  for (const [id, { F, built, rig, bones }] of frames) {
    const trim = (k: Baked): Baked => ({ ...k, rot: k.rot.filter((_, b) => o.sockets || !built.body.bones[b].socket) }), baked: Baked[] = [], file = `Animations_${id}`; for (const c of clips) { if (done++ % 6 === 0) { progress(`Animations for ${F.label.toLowerCase()}: ${c.label}`, 0.76 + (0.22 * done) / total); await breathe(); } baked.push(trim(bake(rig, c, { fps: o.fps, inPlace: !o.rootMotion, speed: o.speed }))); }
    const hold = o.grips ? grips(built.body) : [], holds = hold.map(g => trim(gripClip(built.body, g))), gripsAt = `Grips_${id}`; if (!o.godot) baked.push(...holds); else for (const [n, l] of gripFiles(hold, holds, gripsAt)) write(n, { name: n, bones, meshes: [], skinned: true, clips: l, figure: { scale: 1, lift: 0 } }); if (hold.length) files.push({ path: `Grips_${id}.json`, bytes: enc(gripSheet(hold, weaponScale(built.body), o, o.godot ? s => `${gripFile(gripsAt, s)}.${o.format}` : undefined)) });
    write(file, { name: file, bones, meshes: [], skinned: true, clips: baked, figure: { scale: 1, lift: 0 } });
    sheets.push({ id, label: F.label, animations: `${file}.${o.format}`, ...(hold.length ? { grips: `Grips_${id}.json` } : {}), ...(couples.length ? { pairs: couples.map(c => pairFacts(duoFor(c.id, rig, rig)!, { who: 'anybody', clip: c.id }, { who: 'anybody', clip: otherId(c.id) }, o.speed)) } : {}) });
  }
  for (const [n, png] of loose) files.push({ path: `Textures/${n}.png`, bytes: png });
  for (const [n, png] of masks) files.push({ path: `Masks/${n}.png`, bytes: png });
  files.push({ path: `${name}.crowd.json`, bytes: enc(JSON.stringify({ about: 'Everybody with the same frame has the same skeleton and can play the animation file of that frame. Heights are already in the files, as the scale of the node "Figure" above the skeleton. Meshes called Held_... are in the hands and can be hidden. The setup recreates this crowd in AvatarLab.', app: 'AvatarLab', version: 1, ...(couples.length ? { pairs: PAIRS_ABOUT + ' In a crowd each frame has its own numbers, for two people of that frame.' } : {}), ...(o.shapes ? { shapes: { about: SHAPES_ABOUT, version: 1, bones: o.bones } } : {}), setup, frames: sheets, clips: clips.map(c => ({ id: c.id, label: c.label, loop: !!c.loop })), people: facts }, null, 1)) });
  if (o.shapes && o.godot) files.push({ path: 'avatar_ragdoll.gd', bytes: enc(RAGDOLL_GD) });
  progress('Done', 1); return files;
}

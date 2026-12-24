/** Cultists and creatures: everything worn moves with the body, tentacles have bones that bend the right way, and replaced limbs are really gone. */
import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { evalClip, makeRig } from '../src/core/anim';
import { ARCHETYPES, generate } from '../src/core/archetypes';
import { CLIP, CLIPS } from '../src/core/clips';
import { frameOf } from '../src/core/crowd';
import { EQUIP } from '../src/core/equipment';
import { FEATURES } from '../src/core/features';
import { propsFor } from '../src/core/props';
import { Stage } from '../src/core/props-kit';
import { GARMENT } from '../src/core/wardrobe';
import { build } from './util';

const TYPES = ARCHETYPES.filter(a => a.cat === 'Eldritch'), NEW = CLIPS.filter(c => c.cat === 'Rituals' || c.cat === 'Eldritch');
const withFeature = (type: string, who = 'civilian') => { const r = generate(who, 3, { style: 'chunky' }); r.outfit = []; r.equipment = []; r.features = [{ type, size: 1, color: '#6a8a7a' }]; const c = build(r); return { c, R: makeRig(c.body, c.parts) }; };

describe('eldritch pack', () => {
  it('only names clothes, items, materials and sliders that exist', () => {
    const bad: string[] = []; for (const A of TYPES) { for (const [list, D] of [[A.wear, GARMENT], [A.wearF, GARMENT], [A.equip, EQUIP]] as [string[] | undefined, Record<string, any>][]) for (const e of list ?? []) for (const o of e.split('@')[0].split('|')) { const [id, ...m] = o.split(':'); if (!D[id]) { bad.push(`${A.id} ${id}`); continue; } for (const q of m.join(':').split(',').filter(x => x.includes('='))) { const k = q.split('=')[0]; if (!D[id].mats.some((x: any) => x[0] === k) && !D[id].params?.some((x: any) => x.id === k)) bad.push(`${A.id} ${id} ${k}`); } }
      for (const e of A.features ?? []) for (const o of e.split('@')[0].split('|')) if (!FEATURES[o.split(':')[0]]) bad.push(`${A.id} ${o}`); } expect(bad).toEqual([]); expect(TYPES.length).toBeGreaterThan(15);
  });
  it('ties everything these types wear to the body', () => {
    for (const A of TYPES) for (const seed of [3, 8]) { const c = build(generate(A.id, seed, { style: 'chunky' })), root = c.body.boneIndex.root; for (const p of c.parts) { let loose = 0; for (let i = 0; i < p.skinWeight.length; i++) { expect(Number.isFinite(p.skinWeight[i])).toBe(true); if (p.skinIndex[i] === root && p.skinWeight[i] > 0.01) loose++; } expect(loose, `${A.id} ${seed}: ${p.name}`).toBe(0); for (let i = 0; i < p.position.length; i++) if (!Number.isFinite(p.position[i])) throw new Error(`${A.id}: ${p.name}`); } }
  });
  it('opens the beard of tentacles to the front and never into the neck', () => {
    const { R } = withFeature('tentaclebeard'), clip = CLIP.tentacle_flare, S = new Stage(R, clip, true), tips = R.b.bones.map(b => b.name).filter(n => /^face_beard_\d+_04$/.test(n)); expect(tips.length).toBe(9); const rest = new Stage(R, CLIP.idle, true);
    const out = (s: Stage, n: string) => { const d = s.p(n, 0.5).sub(s.p('head', 0.5)); expect(d.z, n).toBeGreaterThan(0); return Math.hypot(d.x, d.z); }; const mean = (s: Stage) => tips.reduce((a, n) => a + out(s, n), 0) / tips.length; expect(mean(S)).toBeGreaterThan(mean(rest));
  });
  it('reaches forward with tentacles that grab', () => { const { R } = withFeature('backtentacles'), a = new Stage(R, CLIP.eld_idle, true), b = new Stage(R, CLIP.tentacle_grab, true); for (const n of ['back_tentacle_l1_06', 'back_tentacle_r2_06']) expect(b.p(n, 0.4).z, n).toBeGreaterThan(a.p(n, 0.4).z + 0.2); });
  it('takes away the limb a tentacle or a claw replaces', () => {
    for (const [type, side] of [['tentaclearm', 'l'], ['clawarm', 'r']]) { const { c } = withFeature(type), hand = new Set(c.body.bones.flatMap((b, i) => (new RegExp(`^(index|middle|ring|pinky)_.*_${side}$`).test(b.name) ? [i] : []))); expect(hand.size).toBeGreaterThan(3); for (const p of c.parts) if (p.kind === 'body') for (let i = 0; i < p.skinWeight.length; i++) if (hand.has(p.skinIndex[i])) expect(p.skinWeight[i], type).toBeLessThan(0.5); }
  });
  it('closes the loop of the slow wave', () => { for (const c of CLIPS.filter(c => c.loop)) { const turns = evalClip(c, c.dur - 1e-6).tc - evalClip(c, 0).tc; expect(Math.abs(turns - Math.round(turns)), c.id).toBeLessThan(0.001); } });
  it('gives a crowd skeleton all the bones its members bring along', () => {
    for (const A of ARCHETYPES.filter(a => (a.features ?? []).some(f => /tentacle|^tail|clawarm|stalks|lure/.test(f)))) { const names = new Set(build(frameOf(A.id, false, 'chunky').recipe).body.bones.map(b => b.name)); for (const seed of [1, 2]) for (const b of build(generate(A.id, seed, { style: 'chunky', female: false })).body.bones) expect(names.has(b.name), `${A.id} ${b.name}`).toBe(true); }
  });
  it('sets every scene for thin, tall and huge bodies', () => {
    for (const who of ['cultist', 'starspawn', 'facelesswatcher']) { const c = build(generate(who, 3, { style: 'chunky' })), R = makeRig(c.body, c.parts); for (const clip of NEW) { const set = propsFor(R, clip); if (!set) continue; const S = new Stage(R, clip, true); for (const n of set.nodes) for (const u of [0, 0.3, 0.55, 0.8]) { const m = n.at(u * clip.dur, b => S.bone(b, u)); if (m) expect(m.elements.every(Number.isFinite), `${who} ${clip.id} ${n.name}`).toBe(true); }
      if (clip.loop) for (const n of set.nodes) { const a = n.at(0, b => S.bone(b, 0)), b = n.at(clip.dur, q => S.bone(q, 0)); if (a && b && !/Star in/.test(n.name)) expect(new Vector3().setFromMatrixPosition(a).distanceTo(new Vector3().setFromMatrixPosition(b)), `${clip.id} ${n.name}`).toBeLessThan(0.01); } } }
  });
});

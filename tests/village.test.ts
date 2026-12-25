/** Village trades: clothes and tools exist and move with the body, scenes fit every build, and the table for BadVillages names real animations at the right distance. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { makeRig, type Clip, type Rig } from '../src/core/anim';
import { ARCHETYPE, ARCHETYPES, generate } from '../src/core/archetypes';
import { CLIP, CLIPS, OPEN_HANDED } from '../src/core/clips';
import { EQUIP } from '../src/core/equipment';
import { propsFor } from '../src/core/props';
import { Stage } from '../src/core/props-kit';
import { GARMENT } from '../src/core/wardrobe';
import { build } from './util';

const TYPES = ARCHETYPES.filter(a => a.cat === 'Village trades'), NEW = CLIPS.filter(c => c.cat === 'Village trades');
const rig = (who: string) => { const c = build(generate(who, 3, { style: 'chunky' })); return makeRig(c.body, c.parts); };
/** where a piece of a scene begins ahead of the feet, at the start of the clip */
const near = (R: Rig, clip: Clip, piece: string) => { const set = propsFor(R, clip)!, S = new Stage(R, clip, true), v = new Vector3(); let z = Infinity; for (const n of set.nodes) if (n.name === piece) { const m = n.at(0, b => S.bone(b, 0)); if (m) for (const p of n.parts) for (let i = 0; i < p.position.length; i += 3) z = Math.min(z, v.set(p.position[i], p.position[i + 1], p.position[i + 2]).applyMatrix4(m).z); } return z; };

describe('smithy', () => {
  it('keeps the free hand away from the hammer', () => {
    const R = rig('blacksmith'), light = new Stage(R, CLIP.hammer, true), hard = new Stage(R, CLIP.hammer_heavy, true), blow = (S: Stage) => new Vector3(0, 0.26, 0.05).multiplyScalar(R.k).applyMatrix4(S.bone('hand_r_socket', 0));
    expect(light.hand('l', 0).distanceTo(blow(light))).toBeGreaterThan(0.4); /* that far away tongs hold the iron */ expect(propsFor(R, CLIP.hammer)!.nodes.some(n => /tongs/i.test(n.name))).toBe(true);
    expect(hard.hand('l', 0).z, 'thrown back at the blow').toBeLessThan(0); expect(hard.hand('l', 0.7).z, 'out in front while the hammer is up').toBeGreaterThan(0.4); expect(hard.hand('r', 0.7).y).toBeGreaterThan(hard.p('upperarm_r', 0.7).y);
  });
});
describe('village trades', () => {
  it('only names clothes, items, materials and sliders that exist', () => {
    const bad: string[] = []; for (const A of TYPES) for (const [list, D] of [[A.wear, GARMENT], [A.wearF, GARMENT], [A.equip, EQUIP]] as [string[] | undefined, Record<string, any>][]) for (const e of list ?? []) for (const o of e.split('@')[0].split('|')) { const [id, ...m] = o.split(':'); if (!D[id]) { bad.push(`${A.id} ${id}`); continue; } for (const q of m.join(':').split(',').filter(x => x.includes('='))) { const k = q.split('=')[0]; if (!D[id].mats.some((x: any) => x[0] === k) && !D[id].params?.some((x: any) => x.id === k)) bad.push(`${A.id} ${id} ${k}`); } }
    expect(bad).toEqual([]); expect(TYPES.length).toBeGreaterThan(15);
  });
  it('ties everything these types wear to the body', () => {
    for (const A of TYPES) for (const [seed, female] of [[3, false], [8, true]] as [number, boolean][]) { const c = build(generate(A.id, seed, { style: 'chunky', female })), root = c.body.boneIndex.root; for (const p of c.parts) { let loose = 0; for (let i = 0; i < p.skinWeight.length; i++) { expect(Number.isFinite(p.skinWeight[i])).toBe(true); if (p.skinIndex[i] === root && p.skinWeight[i] > 0.01) loose++; } expect(loose, `${A.id} ${seed}: ${p.name}`).toBe(0); for (let i = 0; i < p.position.length; i++) if (!Number.isFinite(p.position[i])) throw new Error(`${A.id}: ${p.name}`); } }
  });
  it('sets every scene for thin, tall and huge bodies, and closes the loops', () => {
    for (const who of ['ricefarmer', 'blacksmith', 'starspawn', 'dwarf']) { const R = rig(who); for (const clip of NEW) { const set = propsFor(R, clip); if (!set) { expect(OPEN_HANDED.has(clip.id), clip.id).toBe(true); continue; } const S = new Stage(R, clip, true); for (const n of set.nodes) for (const u of [0, 0.3, 0.55, 0.8]) { const m = n.at(u * clip.dur, b => S.bone(b, u)); if (m) { expect(m.elements.every(Number.isFinite), `${who} ${clip.id} ${n.name}`).toBe(true); expect(Math.abs(m.determinant()), `${who} ${clip.id} ${n.name}`).toBeGreaterThan(0); } }
      if (clip.loop) for (const n of set.nodes) { const a = n.at(0, b => S.bone(b, 0)), b = n.at(clip.dur, q => S.bone(q, 0)); if (a && b) expect(new Vector3().setFromMatrixPosition(a).distanceTo(new Vector3().setFromMatrixPosition(b)), `${clip.id} ${n.name}`).toBeLessThan(0.01); } } }
  }, 120000);
  it('keeps the table for BadVillages true', () => {
    const { objects, same, anywhere } = JSON.parse(readFileSync('docs/village-jobs.json', 'utf8')), page = readFileSync('docs/village-jobs.md', 'utf8'), r = generate('civilian', 3, { style: 'chunky' }); r.outfit = []; r.equipment = []; r.macro.height = 175; const c = build(r), R = makeRig(c.body, c.parts), jobs = [...Object.values<any>(objects).flatMap(o => o.jobs), ...anywhere];
    for (const j of jobs) { expect(CLIP[j.clip], j.clip).toBeTruthy(); expect(page).toContain(`\`${j.clip}\``); for (const w of j.who) expect(ARCHETYPE[w], w).toBeTruthy(); if (j.near !== undefined) expect(Math.abs(near(R, CLIP[j.clip], j.piece) - j.near), `${j.clip} ${j.piece}`).toBeLessThan(0.05); }
    for (const k of Object.keys(objects)) expect(page).toContain(`\`${k}\``); for (const v of Object.values<string>(same)) expect(objects[v]).toBeTruthy(); const used = new Set(jobs.map(j => j.clip)); expect(NEW.filter(c => !used.has(c.id)).map(c => c.id)).toEqual([]);
  });
});

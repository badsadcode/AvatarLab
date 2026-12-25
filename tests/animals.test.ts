/** People with animals: clothes and tools exist and move with the body, scenes fit every build, hands reach the animals, and the table for BadWildlife names real animations and the right places. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { evalClip, makeRig, solve, type Clip, type Rig } from '../src/core/anim';
import { ARCHETYPE, ARCHETYPES, generate } from '../src/core/archetypes';
import { CLIP, CLIPS, OPEN_HANDED } from '../src/core/clips';
import { EQUIP } from '../src/core/equipment';
import { propsFor } from '../src/core/props';
import { Stage } from '../src/core/props-kit';
import { GARMENT } from '../src/core/wardrobe';
import { build } from './util';

/** free hands or nothing to stand at: the character may carry something */
const BARE = new Set<string>([]);
const TYPES = ARCHETYPES.filter(a => a.cat === 'Animal keepers'), NEW = CLIPS.filter(c => c.cat === 'Animals');
const rig = (who: string) => { const c = build(generate(who, 3, { style: 'chunky' })); return makeRig(c.body, c.parts); };
/** where an animal stands at the start of the clip: x, z and its turn in degrees */
const place = (R: Rig, clip: Clip, piece: string) => { const S = new Stage(R, clip, true); for (const n of propsFor(R, clip)!.nodes) if (n.name === piece) { const m = n.at(0, b => S.bone(b, 0)); if (m) { const f = new Vector3(0, 0, 1).transformDirection(m); return [m.elements[12], m.elements[14], Math.atan2(f.x, f.z) * 180 / Math.PI]; } } return [NaN, NaN, NaN]; };

describe('people with animals', () => {
  it('only names clothes, items, materials and sliders that exist', () => {
    const bad: string[] = []; for (const A of TYPES) for (const [list, D] of [[A.wear, GARMENT], [A.wearF, GARMENT], [A.equip, EQUIP]] as [string[] | undefined, Record<string, any>][]) for (const e of list ?? []) for (const o of e.split('@')[0].split('|')) { const [id, ...m] = o.split(':'); if (!D[id]) { bad.push(`${A.id} ${id}`); continue; } for (const q of m.join(':').split(',').filter(x => x.includes('='))) { const k = q.split('=')[0]; if (!D[id].mats.some((x: any) => x[0] === k) && !D[id].params?.some((x: any) => x.id === k)) bad.push(`${A.id} ${id} ${k}`); } }
    expect(bad).toEqual([]); expect(TYPES.length).toBe(15);
  });
  it('ties everything these types wear to the body', () => {
    for (const A of TYPES) for (const [seed, female] of [[3, false], [8, true]] as [number, boolean][]) { const c = build(generate(A.id, seed, { style: 'chunky', female })), root = c.body.boneIndex.root; for (const p of c.parts) { let loose = 0; for (let i = 0; i < p.skinWeight.length; i++) { expect(Number.isFinite(p.skinWeight[i])).toBe(true); if (p.skinIndex[i] === root && p.skinWeight[i] > 0.01) loose++; } expect(loose, `${A.id} ${seed}: ${p.name}`).toBe(0); for (let i = 0; i < p.position.length; i++) if (!Number.isFinite(p.position[i])) throw new Error(`${A.id}: ${p.name}`); } }
  });
  it('sets every scene for thin, tall and huge bodies, and closes the loops', () => {
    for (const who of ['ricefarmer', 'blacksmith', 'starspawn', 'dwarf']) { const R = rig(who); for (const clip of NEW) { const set = propsFor(R, clip); if (!set) { expect(OPEN_HANDED.has(clip.id) || BARE.has(clip.id), clip.id).toBe(true); continue; } const S = new Stage(R, clip, true); for (const n of set.nodes) for (const u of [0, 0.3, 0.55, 0.8]) { const m = n.at(u * clip.dur, b => S.bone(b, u)); if (m) { expect(m.elements.every(Number.isFinite), `${who} ${clip.id} ${n.name}`).toBe(true); expect(Math.abs(m.determinant()), `${who} ${clip.id} ${n.name}`).toBeGreaterThan(0); } }
      if (clip.loop) { const at = (n: typeof set.nodes[number], t: number) => { const m = n.at(t, b => S.bone(b, 0)); return m && new Vector3().setFromMatrixPosition(m); }; // clods drift backwards and take their neighbours' places, so any piece of that name will do
        for (const n of set.nodes) { const b = at(n, clip.dur + 1e-6), was = set.nodes.filter(q => q === n || (n.name === 'Clod' && q.name === 'Clod')).map(q => at(q, 0)).filter(q => !!q); if (b && was.length) expect(Math.min(...was.map(a => a!.distanceTo(b))), `${clip.id} ${n.name}`).toBeLessThan(0.01); } } } }
  }, 120000);
  it('turns no wrist inside out', () => {
    for (const [who, seed] of [['farmer', 8], ['cowhand', 8], ['huntsman', 3], ['dwarf', 8]] as const) { const c = build(generate(who, seed)), R = makeRig(c.body, c.parts); for (const clip of NEW) { const n = Math.ceil(clip.dur * 60); let last = solve(R, evalClip(clip, 0), true); for (let i = 1; i <= n; i++) { const f = solve(R, evalClip(clip, i / n * clip.dur), true); f.rot.forEach((q, j) => { const a = q.angleTo(last.rot[j]) * 180 / Math.PI; if (a > 75) throw new Error(`${who} ${clip.id} ${c.body.bones[j].name} ${a.toFixed(0)}`); }); last = f; } } }
  }, 120000);
  it('keeps the table for BadWildlife true', () => {
    const jobs = Object.values<any>(JSON.parse(readFileSync('docs/animal-jobs.json', 'utf8')).groups).flat(), page = readFileSync('docs/animal-jobs.md', 'utf8'), r = generate('civilian', 3, { style: 'chunky' }); r.outfit = []; r.equipment = []; r.macro.height = 175; const c = build(r), R = makeRig(c.body, c.parts);
    for (const j of jobs) { expect(CLIP[j.clip], j.clip).toBeTruthy(); expect(page).toContain(`\`${j.clip}\``); for (const w of j.who) expect(ARCHETYPE[w], w).toBeTruthy(); if (j.piece) { const [x, z, turn] = place(R, CLIP[j.clip], j.piece); expect(Math.hypot(x - j.x, z - j.z), `${j.clip} ${j.piece}`).toBeLessThan(0.05); expect(Math.abs(((turn - j.turn + 540) % 360) - 180), `${j.clip} ${j.piece}`).toBeLessThan(3); } }
    expect(jobs.map(j => j.clip).sort()).toEqual(NEW.map(c => c.id).sort());
  });
  it('keeps the falcon on the fist and the lamb in the arms', () => {
    for (const who of ['ricefarmer', 'dwarf', 'falconer']) { const R = rig(who); for (const [id, piece, hand, far] of [['falcon_idle', 'Falcon', 'l', 0.3], ['falcon_walk', 'Falcon', 'l', 0.3], ['lamb_walk', 'Lamb', 'l', 0.6], ['cat_carry', 'Cat', 'l', 0.45]] as const) { const clip = CLIP[id], S = new Stage(R, clip, true), n = propsFor(R, clip)!.nodes.find(q => q.name === piece)!; for (const u of [0, 0.25, 0.5, 0.75]) expect(new Vector3().setFromMatrixPosition(n.at(u * clip.dur, b => S.bone(b, u))!).distanceTo(S.hand(hand, u)) / S.s, `${who} ${id}`).toBeLessThan(far); } }
  });
});

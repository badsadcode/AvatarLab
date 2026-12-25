/** Ship crews: clothes and tools exist and move with the body, scenes fit every build, and the table for BadShipyard names real animations at the right distance. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { makeRig, type Clip, type Rig } from '../src/core/anim';
import { ARCHETYPE, ARCHETYPES, generate } from '../src/core/archetypes';
import { CLIP, CLIPS, OPEN_HANDED } from '../src/core/clips';
import { aimed, DECKGUN, GUNNERS, MATCH, runIn, SHOT } from '../src/core/clips-guns';
import { PORTGUN, PUSH } from '../src/core/clips-portguns';
import { foothold, SHROUD_LEAN, SHROUD_STEP, SHROUD_Z } from '../src/core/clips-ship';
import { EQUIP } from '../src/core/equipment';
import { propsFor } from '../src/core/props';
import { Stage } from '../src/core/props-kit';
import { GARMENT } from '../src/core/wardrobe';
import { build } from './util';

/** the clips of clips-ship.ts: they share their category with older boat clips */
const SHIP = new Set([...(readFileSync('src/core/clips-ship.ts', 'utf8') + '\n' + readFileSync('src/core/clips-guns.ts', 'utf8') + '\n' + readFileSync('src/core/clips-portguns.ts', 'utf8')).matchAll(/^(?:loop|act|undo|goWith|twin)\('([a-z_]+)'/gm)].map(m => m[1]));
/** free hands, nothing to stand at: the character may carry something */
const BARE = new Set(['ship_orders', 'deck_idle', 'deck_walk']);
const TYPES = ARCHETYPES.filter(a => a.cat === 'Ship crew'), NEW = CLIPS.filter(c => SHIP.has(c.id));
const rig = (who: string) => { const c = build(generate(who, 3, { style: 'chunky' })); return makeRig(c.body, c.parts); };
/** where a piece of a scene begins ahead of the feet, at the start of the clip */
const near = (R: Rig, clip: Clip, piece: string) => { const set = propsFor(R, clip)!, S = new Stage(R, clip, true), v = new Vector3(); let z = Infinity; for (const n of set.nodes) if (n.name === piece) { const m = n.at(0, b => S.bone(b, 0)); if (m) for (const p of n.parts) for (let i = 0; i < p.position.length; i += 3) z = Math.min(z, v.set(p.position[i], p.position[i + 1], p.position[i + 2]).applyMatrix4(m).z); } return z; };

describe('ship crews', () => {
  it('only names clothes, items, materials and sliders that exist', () => {
    const bad: string[] = []; for (const A of TYPES) for (const [list, D] of [[A.wear, GARMENT], [A.wearF, GARMENT], [A.equip, EQUIP]] as [string[] | undefined, Record<string, any>][]) for (const e of list ?? []) for (const o of e.split('@')[0].split('|')) { const [id, ...m] = o.split(':'); if (!D[id]) { bad.push(`${A.id} ${id}`); continue; } for (const q of m.join(':').split(',').filter(x => x.includes('='))) { const k = q.split('=')[0]; if (!D[id].mats.some((x: any) => x[0] === k) && !D[id].params?.some((x: any) => x.id === k)) bad.push(`${A.id} ${id} ${k}`); } }
    expect(bad).toEqual([]); expect(TYPES.length).toBe(15);
  });
  it('ties everything these types wear to the body', () => {
    for (const A of TYPES) for (const [seed, female] of [[3, false], [8, true]] as [number, boolean][]) { const c = build(generate(A.id, seed, { style: 'chunky', female })), root = c.body.boneIndex.root; for (const p of c.parts) { let loose = 0; for (let i = 0; i < p.skinWeight.length; i++) { expect(Number.isFinite(p.skinWeight[i])).toBe(true); if (p.skinIndex[i] === root && p.skinWeight[i] > 0.01) loose++; } expect(loose, `${A.id} ${seed}: ${p.name}`).toBe(0); for (let i = 0; i < p.position.length; i++) if (!Number.isFinite(p.position[i])) throw new Error(`${A.id}: ${p.name}`); } }
  });
  it('sets every scene for thin, tall and huge bodies, and closes the loops', () => {
    for (const who of ['ricefarmer', 'blacksmith', 'starspawn', 'dwarf']) { const R = rig(who); for (const clip of NEW) { const set = propsFor(R, clip); if (!set) { expect(OPEN_HANDED.has(clip.id) || BARE.has(clip.id), clip.id).toBe(true); continue; } const S = new Stage(R, clip, true); for (const n of set.nodes) for (const u of [0, 0.3, 0.55, 0.8]) { const m = n.at(u * clip.dur, b => S.bone(b, u)); if (m) { expect(m.elements.every(Number.isFinite), `${who} ${clip.id} ${n.name}`).toBe(true); expect(Math.abs(m.determinant()), `${who} ${clip.id} ${n.name}`).toBeGreaterThan(0); } }
      if (clip.loop) for (const n of set.nodes) { const a = n.at(0, b => S.bone(b, 0)), b = n.at(clip.dur, q => S.bone(q, 0)); if (a && b) expect(new Vector3().setFromMatrixPosition(a).distanceTo(new Vector3().setFromMatrixPosition(b)), `${clip.id} ${n.name}`).toBeLessThan(0.01); } } }
  }, 120000);
  it('keeps the table for BadShipyard true', () => {
    const { stations: objects, same, anywhere } = JSON.parse(readFileSync('docs/ship-jobs.json', 'utf8')), page = readFileSync('docs/ship-jobs.md', 'utf8'), r = generate('civilian', 3, { style: 'chunky' }); r.outfit = []; r.equipment = []; r.macro.height = 175; const c = build(r), R = makeRig(c.body, c.parts), jobs = [...Object.values<any>(objects).flatMap(o => o.jobs), ...anywhere];
    for (const j of jobs) { expect(CLIP[j.clip], j.clip).toBeTruthy(); expect(page).toContain(`\`${j.clip}\``); for (const w of j.who) expect(ARCHETYPE[w], w).toBeTruthy(); if (j.near !== undefined) expect(Math.abs(near(R, CLIP[j.clip], j.piece) - j.near), `${j.clip} ${j.piece}`).toBeLessThan(0.05); }
    for (const k of Object.keys(objects)) expect(page).toContain(`\`${k}\``); for (const v of Object.values<string>(same)) expect(objects[v]).toBeTruthy(); const used = new Set(jobs.map(j => j.clip)); expect(NEW.filter(c => !used.has(c.id)).map(c => c.id)).toEqual([]);
  });
  it('climbs the 0.42 m steps of a shroud without slipping', () => {
    for (const [who, seed, style] of [['deckhand', 3, 'chunky'], ['deckhand', 8, 'chunky'], ['navysailor', 5, 'realistic'], ['starspawn', 3, 'chunky'], ['dwarf', 3, 'chunky']] as const) for (const id of ['climb_shrouds', 'climb_shrouds_down']) {
      const c = build(generate(who, seed, { style })), R = makeRig(c.body, c.parts), clip = CLIP[id].forBody!(R), S = new Stage(R, clip, true), g = Math.abs(clip.rise!) * clip.dur / 2, step = g * S.L, T = clip.dur * S.L; if (who !== 'dwarf') expect(step).toBeCloseTo(SHROUD_STEP, 5);
      for (const [bone, phase, slack] of [['hand_l_socket', 0.5, 0.03], ['hand_r_socket', 0, 0.03], ['ball_l', 0, 0.08], ['ball_r', 0.5, 0.08]] as const) for (let i = 0; i <= 20; i++) {
        const u = i / 20, h = ((clip.rise! > 0 ? u : 1 - u) + phase) % 1; if (h > 0.56) continue; const p = S.p(bone, u), y = p.y + clip.rise! * u * T, off = (y - foothold(g) * S.L) / step;
        expect(Math.abs(off - Math.round(off)) * step, `${who} ${id} ${bone} @${u}`).toBeLessThan(slack); expect(Math.abs(p.z + clip.speed! * u * T - SHROUD_Z * S.L - SHROUD_LEAN * y), `${who} ${id} ${bone} @${u}`).toBeLessThan(0.05); } }
  });
  it('serves a gun of one size with hands of every size', () => {
    const G = DECKGUN, at = (id: string, x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(GUNNERS[id].clone().invert()), us = (a: number, b: number) => Array.from({ length: 7 }, (_, i) => a + ((b - a) * i) / 6);
    for (const [who, seed, style] of [['gunner', 3, 'chunky'], ['gunner', 5, 'realistic'], ['deckhand', 8, 'chunky'], ['brute', 3, 'chunky']] as const) {
      const c = build(generate(who, seed, { style })), R = makeRig(c.body, c.parts), play = (id: string) => new Stage(R, CLIP[id].forBody!(R), true), far = (a: Vector3, b: Vector3, most: number, what: string) => expect(a.distanceTo(b), `${who} ${style} ${what}`).toBeLessThan(most);
      const fire = play('cannon_fire'); for (const u of [0.45, 0.46, SHOT]) far(new Vector3(0, ...MATCH).multiplyScalar(R.k).applyMatrix4(fire.bone('hand_r_socket', u)), at('cannon_fire', 0, G.axis + G.thick, G.trunnion + G.vent), 0.02, `match @${u}`);
      const ram = play('cannon_ram'); for (const u of us(0, 1)) { const h = ram.hand('r', u), d = new Vector3(0, 1, 0).transformDirection(ram.bone('hand_r_socket', u)); expect(Math.hypot(h.x, h.y - G.axis), `${who} pole @${u}`).toBeLessThan(0.02); expect(d.z, `${who} pole @${u}`).toBeGreaterThan(0.999); }
      const run = play('cannon_run_out'); for (const u of us(0.15, 0.8)) for (const [s, x] of [['l', 0.14], ['r', -0.14]] as const) far(run.hand(s, u), at('cannon_run_out', x, G.axis + 0.02, G.trunnion + G.breech + 0.02 - G.recoil * runIn(u)), 0.05, `breech ${s} @${u}`);
      const aim = play('cannon_aim'); for (const u of us(0, 1)) { const a = (aimed(u) * Math.PI) / 180, z = -0.22 - G.trunnion; far(aim.hand('r', u), at('cannon_aim', 0.03, G.axis + 0.135 + z * Math.sin(a), -0.22), 0.03, `aiming @${u}`); }
    }
  });
  it('serves a gun on wheels from beside it, without going through the ship', () => {
    const G = PORTGUN, at = (id: string, x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(GUNNERS[id].clone().invert());
    for (const [who, seed, style] of [['gunner', 3, 'chunky'], ['gunner', 5, 'realistic'], ['deckhand', 8, 'chunky']] as const) {
      const c = build(generate(who, seed, { style })), R = makeRig(c.body, c.parts), play = (id: string) => new Stage(R, CLIP[id].forBody!(R), true), name = `${who} ${style}`;
      const fire = play('portgun_fire'); expect(new Vector3(0, ...MATCH).multiplyScalar(R.k).applyMatrix4(fire.bone('hand_r_socket', SHOT)).distanceTo(at('portgun_fire', 0, G.axis + G.thick, G.vent)), `${name} match`).toBeLessThan(0.02);
      const ram = play('portgun_ram'), run = play('portgun_run_out'); expect(run.clip.speed! * R.b.legLen).toBeCloseTo(PUSH, 5);
      for (let i = 0; i <= 12; i++) {
        const u = i / 12, h = ram.hand('r', u).applyMatrix4(GUNNERS.portgun_ram), pole = new Vector3(0, 1, 0).transformDirection(ram.bone('hand_r_socket', u)).transformDirection(GUNNERS.portgun_ram); expect(Math.hypot(h.x, h.y - G.axis), `${name} pole @${u}`).toBeLessThan(0.04); expect(pole.z, `${name} pole @${u}`).toBeLessThan(-0.999); expect(h.z, `${name} pole @${u}`).toBeGreaterThan(G.muzzle - G.recoil);
        for (const s of ['l', 'r'] as const) expect(run.hand(s, u).distanceTo(at('portgun_run_out', s === 'l' ? 0.15 : -0.15, G.axis + 0.05, G.breech + 0.03)), `${name} breech ${s} @${u}`).toBeLessThan(0.03);
        for (const id of ['portgun_load', 'portgun_ram']) for (const q of play(id).skin(u)) { const p = q.clone().applyMatrix4(GUNNERS[id]); if (!(Math.abs(p.x) < G.wide && p.y > G.sill && p.y < G.head)) expect(p.z - G.side, `${name} ${id} in the hull @${u}`).toBeLessThan(0.08); }
      }
    }
  }, 60000);
  it('holds the wheel where the wheel is', () => {
    for (const who of ['ricefarmer', 'dwarf', 'starspawn']) { const R = rig(who); for (const id of ['helm_turn_l', 'helm_turn_r', 'helm_steer', 'helm_storm']) { const clip = CLIP[id], S = new Stage(R, clip, true), hub = new Vector3().setFromMatrixPosition(propsFor(R, clip)!.nodes.find(n => n.name === 'Wheel')!.at(0, b => S.bone(b, 0))!), r = (h: 'l' | 'r', u: number) => { const p = S.hand(h, u); return Math.hypot(p.x - hub.x, p.y - hub.y); }, held = id.endsWith('_l') ? [0.03, 0.2, 0.4, 0.55].map(u => r('l', u)) : id.endsWith('_r') ? [0.03, 0.2, 0.4, 0.55].map(u => r('r', u)) : [0, 0.25, 0.5, 0.75].flatMap(u => [r('l', u), r('r', u)]); expect((Math.max(...held) - Math.min(...held)) / S.s, `${who} ${id}`).toBeLessThan(0.07); } }
  });
});

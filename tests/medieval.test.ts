/** The medieval pack: tools reach the ground, arrows sit on the string, and long guns stay out of the forearm. */
import { describe, expect, it } from 'vitest';
import { Matrix4, Vector3 } from 'three';
import { makeRig } from '../src/core/anim';
import { generate } from '../src/core/archetypes';
import { CLIP } from '../src/core/clips';
import { EQUIP } from '../src/core/equipment';
import { Builder } from '../src/core/geo';
import { gearFor, givesWay, propsFor } from '../src/core/props';
import { Stage } from '../src/core/props-kit';
import { build } from './util';

const rigOf = (id: string, gear: string[] = []) => { const r = generate(id, 3, { style: 'chunky' }); r.equipment = gear.map((g, i) => { const [type, socket] = g.split('@'); return { uid: 'g' + i, type, socket, mats: [] }; }) as any; const c = build(r); return { c, R: makeRig(c.body, c.parts) }; };
const points = (type: string) => { const out: Vector3[] = []; EQUIP[type].build((_i, fn) => { const g = new Builder(0, true); fn(g); for (let i = 0; i < g.pos.length; i += 3) out.push(new Vector3(g.pos[i], g.pos[i + 1], g.pos[i + 2])); }, true); return out; };

describe('medieval pack', () => {
  it('brings long tools down to the ground on every build of body', () => {
    for (const who of ['civilian', 'dwarf', 'goblin', 'brute']) { const { R } = rigOf(who); for (const id of ['scythe_mow', 'hoe_field', 'rake_hay', 'pitch_hay', 'thresh', 'dig', 'sweep']) { const S = new Stage(R, CLIP[id], true), pts = points(gearFor(CLIP[id])!); let low = 9; for (let i = 0; i < 20; i++) { const m = S.bone('hand_r_socket', i / 20); for (const p of pts) low = Math.min(low, p.clone().multiplyScalar(R.k).applyMatrix4(m).y); } expect(low, `${who} ${id}`).toBeLessThan(0.14); expect(low, `${who} ${id}`).toBeGreaterThan(-0.08); } }
  });
  it('mows with the blade flat above the ground, pointing to the left', () => {
    for (const who of ['civilian', 'dwarf', 'brute']) { const { R } = rigOf(who), S = new Stage(R, CLIP.scythe_mow, true), pts = points('scythe'), end = Math.max(...pts.map(p => p.x)), blade = pts.filter(p => p.x > 0.05), tip = blade.find(p => p.x === end)!;
      for (const u of [0, 0.25, 0.5, 0.75]) { const m = S.bone('hand_r_socket', u), at = blade.map(p => p.clone().multiplyScalar(R.k).applyMatrix4(m)), ys = at.map(p => p.y); expect(Math.max(...ys) - Math.min(...ys), `${who} @${u}`).toBeLessThan(0.13); expect(Math.min(...ys), `${who} @${u}`).toBeGreaterThan(-0.05); expect(new Vector3(1, 0, 0).transformDirection(m).x, `${who} @${u}`).toBeGreaterThan(0.6); expect(tip.x).toBeGreaterThan(0.6); } }
  });
  it('lays the arrow through the bow hand while drawn and lets it fly afterwards', () => {
    const { R } = rigOf('longbowman', ['bow@hand_l_socket']), clip = CLIP.bow_shoot, set = propsFor(R, clip)!, S = new Stage(R, clip, true), arrow = set.nodes.find(n => /arrow/i.test(n.name))!; expect(arrow).toBeTruthy(); expect(set.strung).toBe(true); expect(givesWay(set, 'hand_l_socket', 'bow', 'Bow: String')).toBe(true); expect(givesWay(set, 'hand_l_socket', 'bow', 'Bow: Limbs')).toBe(false);
    const at = (u: number) => arrow.at(u * clip.dur, n => S.bone(n, u)) as Matrix4, m = at(0.6), o = new Vector3().setFromMatrixPosition(m), d = new Vector3(0, 1, 0).transformDirection(m), hand = new Vector3().setFromMatrixPosition(S.bone('hand_l_socket', 0.6)).sub(o);
    expect(d.z).toBeGreaterThan(0.95); expect(hand.addScaledVector(d, -hand.dot(d)).length()).toBeLessThan(0.08); expect(new Vector3().setFromMatrixPosition(at(0.8)).distanceTo(o)).toBeGreaterThan(2);
  });
  it('holds the neck of the lute from below, strings to the front', () => {
    for (const who of ['bard', 'dwarf', 'brute']) { const { R } = rigOf(who); for (const id of ['lute_play', 'lute_lively', 'lute_sit', 'lute_walk']) { const S = new Stage(R, CLIP[id], true), lute = propsFor(R, CLIP[id])!.nodes.find(n => n.name === 'Lute')!;
      for (let i = 0; i < 10; i++) { const u = i / 10, m = lute.at(u * CLIP[id].dur, n => S.bone(n, u)) as Matrix4, h = S.bone('hand_l_socket', u), at = new Vector3().setFromMatrixPosition(h).applyMatrix4(m.clone().invert()), palm = new Vector3(-1, 0, 0).transformDirection(h), name = `${who} ${id} @${u}`;
        expect(Math.hypot(at.x, at.z), name).toBeLessThan(0.02); expect(palm.y, name).toBeGreaterThan(0.5); expect(palm.z, name).toBeLessThan(0); expect(new Vector3(0, 0, -1).transformDirection(m).z, name).toBeGreaterThan(0.5); expect(new Vector3(0, 1, 0).transformDirection(m).angleTo(new Vector3(0, 1, 0).transformDirection(h)), name).toBeLessThan(0.6); } } }
  });
  it('puts the lute on the back away while it is played', () => { const { R } = rigOf('bard', ['guitar@back_socket']); const set = propsFor(R, CLIP.lute_play)!; expect(givesWay(set, 'back_socket', 'guitar', 'x')).toBe(true); expect(givesWay(propsFor(R, CLIP.flute_play)!, 'back_socket', 'guitar', 'x')).toBe(false); });
  it('keeps the rifle out of the forearm', () => {
    const { c, R } = rigOf('civilian', ['rifle@hand_r_socket']); for (const id of ['rifle_aim', 'rifle_fire', 'rifle_kneel', 'rifle_idle']) { const S = new Stage(R, CLIP[id], true), I = c.body.boneIndex, M = S.bone('hand_r_socket', 0.1), P = (n: string) => new Vector3().setFromMatrixPosition(S.bone(n, 0.1)), e = P('lowerarm_r'), ax = P('hand_r').sub(e), L = ax.length(); ax.divideScalar(L);
      const rad = new Array(10).fill(0), skin = S.bone('lowerarm_r', 0.1).clone().multiply(new Matrix4().compose(c.body.bones[I.lowerarm_r].bindPos, c.body.bones[I.lowerarm_r].bindRot, new Vector3(1, 1, 1)).invert()), walk = (q: Vector3, f: (i: number, d: number) => void) => { q.sub(e); const t = q.dot(ax) / L; if (t > 0 && t < 0.93) f(Math.floor(t * 10), q.addScaledVector(ax, -t * L).length()); };
      for (const p of c.parts) if (p.kind === 'body') for (let v = 0; v < p.position.length / 3; v++) for (let j = 0; j < 4; j++) if (p.skinWeight[v * 4 + j] > 0.5 && p.skinIndex[v * 4 + j] === I.lowerarm_r) walk(new Vector3().fromArray(p.position, v * 3).applyMatrix4(skin), (i, d) => { rad[i] = Math.max(rad[i], d); });
      let deep = 0; for (const q of points('rifle')) walk(q.multiplyScalar(R.k).applyMatrix4(M), (i, d) => { deep = Math.max(deep, rad[i] - d); }); expect(deep, id).toBeLessThan(0.05); }
  });
});

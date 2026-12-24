/** Animations for two people: whatever their builds, hands meet, bodies stay apart, and the sheet says where to stand. */
import { describe, expect, it } from 'vitest';
import { Matrix4, Vector3 } from 'three';
import { bake, evalClip, joints, makeRig, solve, type Rig } from '../src/core/anim';
import { generate } from '../src/core/archetypes';
import { CLIP } from '../src/core/clips';
import { duoOf, mateSpot, otherId, pairOf, PAIRS, type Duo, type Spot } from '../src/core/pair';
import { propsFor } from '../src/core/props';
import { Stage } from '../src/core/props-kit';
import { pairExport } from '../src/app/partner';
import { build } from './util';

const figure = (id: string, seed: number, style: any = 'chunky') => { const recipe = generate(id, seed, { style }); recipe.equipment = []; const built = build(recipe); return { recipe, built, rig: makeRig(built.body, built.parts) }; };
const F = { man: figure('civilian', 5), woman: figure('civilian', 9), dwarf: figure('dwarf', 3), brute: figure('brute', 3), goblin: figure('goblin', 3), real: figure('civilian', 5, 'realistic'), smooth: figure('civilian', 9, 'stylized') };
type Who = keyof typeof F; const R = (w: Who) => F[w].rig, def = (id: string) => PAIRS.find(p => p.id === id)!;
const place = (s: Spot) => new Matrix4().makeRotationY((s.yaw * Math.PI) / 180).setPosition(s.x, 0, s.z);
/** a joint of one of the two in the space of A, off the clip as it is exported */
const at = (d: Duo, r: 'a' | 'b', u: number, j: string, still = true) => { const c = d.clip(r), rig: Rig = r === 'a' ? d.A : d.B, p = joints(rig, solve(rig, evalClip(c, u * c.dur), still), [j])[0].clone(); return r === 'a' ? p : p.applyMatrix4(place(d.spot)); };
const COUPLES: [Who, Who][] = [['man', 'woman'], ['man', 'dwarf'], ['dwarf', 'man'], ['brute', 'goblin'], ['goblin', 'brute'], ['real', 'smooth'], ['man', 'real']];

describe('animations for two', () => {
  it('has both halves of all six, of one length', () => { expect(PAIRS.map(p => p.id)).toHaveLength(6); for (const p of PAIRS) { const [a, b] = [CLIP[p.id + '_a'], CLIP[p.id + '_b']]; expect(a.dur).toBe(b.dur); expect(a.loop).toBe(b.loop); expect(a.cat).toBe('Two people'); expect(pairOf(otherId(a.id))).toEqual({ def: p, role: 'b' }); } expect(pairOf('walk')).toBeNull(); });
  for (const [a, b] of COUPLES) it(`${a} and ${b}: right hands meet in the handshake and when helping up`, () => {
    for (const [id, us] of [['pair_handshake', [0.35, 0.45, 0.6]], ['pair_helpup', [0.24, 0.45, 0.62]]] as const) { const d = duoOf(def(id), R(a), R(b)); expect(d.miss(), id).toBeLessThan(0.01); for (const u of us) for (const still of [true, false]) { const gap = at(d, 'a', u, 'hand_r_socket', still).distanceTo(at(d, 'b', u, 'hand_r_socket', still)); expect(gap, `${id} ${u}`).toBeLessThan(0.075 * Math.max(d.A.b.height, d.B.b.height)); } }
  });
  it('says so when two people cannot reach each other, and otherwise does', () => { for (const p of PAIRS) expect(duoOf(p, R('man'), R('woman')).miss(), p.id).toBeLessThan(0.015); expect(duoOf(def('pair_arrest'), R('goblin'), R('brute')).miss()).toBeGreaterThan(0.05); });
  it('never breaks a wrist to get there', () => { for (const [a, b] of COUPLES) for (const p of PAIRS) { const d = duoOf(p, R(a), R(b)); if (d.miss() > 0.015) continue; for (const r of ['a', 'b'] as const) { const g = r === 'a' ? d.A : d.B, c = d.clip(r), I = g.b.boneIndex, B = g.b.bones; for (let u = 0; u <= 1; u += 0.04) { const f = solve(g, evalClip(c, u * c.dur), true); for (const s of ['l', 'r']) { const rest = B[I['lowerarm_' + s]].bindRot.clone().invert().multiply(B[I['hand_' + s]].bindRot); expect((rest.angleTo(f.rot[I['hand_' + s]]) * 180) / Math.PI, `${p.id}_${r} ${a}+${b} ${s} ${u.toFixed(2)}`).toBeLessThan(125); } } } } });
  it('keeps heads and hips apart', () => { for (const [a, b] of COUPLES) for (const p of PAIRS) { const d = duoOf(p, R(a), R(b)); for (let u = 0; u <= 1; u += 0.1) for (const j of ['pelvis', 'head']) expect(at(d, 'a', u, j).distanceTo(at(d, 'b', u, j)), `${p.id} ${a}+${b} ${u.toFixed(1)} ${j}`).toBeGreaterThan(0.09); } });
  it('fits what is exported without anybody asking, and nothing snaps', () => { for (const p of PAIRS) for (const r of ['a', 'b'] as const) for (const [c, rig] of [[CLIP[`${p.id}_${r}`], R('man')], [duoOf(p, R('brute'), R('goblin')).clip(r), r === 'a' ? R('brute') : R('goblin')], [duoOf(p, R('man'), R('dwarf')).clip(r), r === 'a' ? R('man') : R('dwarf')]] as const) { const k = bake(rig, c, { fps: 30 }), n = k.times.length; for (const q of k.rot) for (let i = 4; i < n * 4; i += 4) { expect(Number.isFinite(q[i])).toBe(true); const dot = Math.abs(q[i] * q[i - 4] + q[i + 1] * q[i - 3] + q[i + 2] * q[i - 2] + q[i + 3] * q[i - 1]); expect((2 * Math.acos(Math.min(1, dot)) * 180) / Math.PI, c.id).toBeLessThan(75); } } });
  it('drags at one pace', () => { const d = duoOf(def('pair_drag'), R('brute'), R('goblin')), v = (r: 'a' | 'b') => d.clip(r).speed! * (r === 'a' ? d.A : d.B).b.legLen; expect(v('a')).toBeCloseTo(v('b'), 6); expect(v('a')).toBeGreaterThan(0.1); });
  it('sees the partner in the same place from both sides', () => { for (const p of PAIRS) { const d = duoOf(p, R('man'), R('goblin')), m = place(mateSpot(d, 'a')).multiply(place(mateSpot(d, 'b'))); expect(new Vector3(0, 0, 0).applyMatrix4(m).length()).toBeLessThan(1e-6); } });
  it('passes the bottle on without a jump, whoever brings it', () => { const d = duoOf(def('pair_give'), R('man'), R('woman')), get = (r: 'a' | 'b', t: number) => { const c = d.clip(r), rig = r === 'a' ? d.A : d.B, S = new Stage(rig, c, true), n = propsFor(rig, c, true)!.nodes[0], m = n.at(t, b => S.bone(b, t / c.dur).clone())!; const p = new Vector3().setFromMatrixPosition(m); return r === 'a' ? p : p.applyMatrix4(place(d.spot)); }, t = d.def.event!.at * d.dur; expect(get('a', t - 1e-4).distanceTo(get('a', t + 1e-4))).toBeLessThan(0.005); for (const x of [0.4, t - 0.3, t + 0.3, 2.7]) expect(get('a', x).distanceTo(get('b', x)), `${x}`).toBeLessThan(0.005); });
  it('puts the cuffs on the wrists once they are closed', () => { const d = duoOf(def('pair_arrest'), R('man'), R('woman')), c = d.clip('b'), S = new Stage(d.B, c, true), n = propsFor(d.B, c, true)!.nodes.filter(x => x.name === 'Handcuff'), sock = (t: number) => (b: string) => S.bone(b, t / c.dur).clone(); expect(n).toHaveLength(2); expect(n[0].at(0.5, sock(0.5))).toBeNull(); const end = n.map(x => new Vector3().setFromMatrixPosition(x.at(c.dur, sock(c.dur))!)); expect(end[0].distanceTo(new Vector3().setFromMatrixPosition(S.bone('hand_l', 1)))).toBeLessThan(0.05); expect(end[0].distanceTo(end[1])).toBeLessThan(0.3); });
  it('exports both halves with a sheet that matches', () => {
    const x = pairExport(['pair_handshake_a', 'pair_drag_b'], F.man, F.woman, 1), s = JSON.parse(x.sheet!); expect(x.own).toHaveLength(2); expect(x.theirs).toHaveLength(2); expect(new Set([...x.own, ...x.theirs].map(c => c.id)).size).toBe(4);
    expect(s.pairs[0].a.clip).toBe(x.own[0].id); expect(s.pairs[0].b.clip).toBe(x.theirs[0].id); expect(s.pairs[1].b.clip).toBe(x.own[1].id); expect(s.pairs[1].both_move.metres_per_second).toBeGreaterThan(0); expect(s.pairs[0].b_stands.ahead).toBeCloseTo(duoOf(def('pair_handshake'), F.man.rig, F.woman.rig).spot.z, 3);
    const twin = pairExport(['pair_hug_a', 'pair_hug_b'], F.man, null, 1); expect(twin.own.map(c => c.id)).toEqual(['pair_hug_a', 'pair_hug_b']); expect(twin.theirs).toHaveLength(0); expect(JSON.parse(twin.sheet!).pairs).toHaveLength(1);
    const half = pairExport(['pair_give_a'], F.man, F.woman, 2), g = JSON.parse(half.sheet!).pairs[0]; expect(g.seconds).toBeCloseTo(1.5); expect(g.moment.second).toBeCloseTo(0.81); expect(g.item_in_right_hand_of_b.rotation_xyzw).toHaveLength(4); expect(pairExport(['walk'], F.man, null, 1).sheet).toBeNull();
  });
});

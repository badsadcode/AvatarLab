/** Own animations: changes laid over a clip stay small, smooth and where they were made, on every body. */
import { afterAll, describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from 'three';
import { bake, evalClip, joints, makeRig, solve, type Clip, type Frame, type Pose, type Rig } from '../src/core/anim';
import { generate } from '../src/core/archetypes';
import { CLIP, CLIPS } from '../src/core/clips';
import { turn, turned } from '../src/core/limb';
import { propsFor } from '../src/core/props';
import { channels, clipOf, enlist, flipped, forget, HANDLES, idFor, sound, type Handle, type Layer, type Own } from '../src/core/tweak';
import { merge } from '../src/app/mine';
import { build } from './util';

const rig = (id: string, style: 'chunky' | 'realistic' = 'chunky') => { const c = build(generate(id, 3, { style })); return makeRig(c.body, c.parts); };
const own = (from: string, d: Pose, at: number | null = null, reach = 0.2): Own => ({ id: 'mine_test', name: 'Mine', from, layers: [{ id: 'a', at, reach, d }] });
const made = (c: Clip, R: Rig) => c.forBody?.(R) ?? c, pose = (R: Rig, c: Clip, u: number) => solve(R, evalClip(made(c, R), u * c.dur), true), at = (R: Rig, f: Frame, n: string) => joints(R, f, [n])[0];
const furthest = (a: Frame, b: Frame) => Math.max(...a.rot.map((q, i) => (q.angleTo(b.rot[i]) * 180) / Math.PI));
const SOME = ['idle', 'walk', 'run', 'wave', 'scythe_mow', 'lute_play', 'hammer', 'sit_chair', 'jab_l', 'climb_shrouds', 'cannon_load', 'rifle_aim', 'swim', 'crawl', 'meditate'].filter(i => CLIP[i]);
afterAll(() => forget('mine_test'));

describe('own animations of a project', () => {
  const o = (id: string, y: number, key?: string): Own => ({ ...own('idle', { '+hand_l.y': y }), id, name: id, key });
  it('uses what the library has already', () => { const { all, now } = merge([o('mine', 0.1)], [o('mine', 0.1)]); expect(all).toHaveLength(1); expect(now).toEqual({ mine: 'mine' }); });
  it('puts another one of the same name next to it', () => { const { all, now } = merge([o('mine', 0.1, 'k')], [o('mine', 0.2, 'k')]); expect(all.map(x => x.id)).toEqual(['mine', 'mine_2']); expect(all[0].layers[0].d['+hand_l.y']).toBe(0.1); expect(all[1].key).toBeUndefined(); expect(now).toEqual({ mine: 'mine_2' }); });
  it('never takes the name of an original', () => expect(merge([], [o('walk', 0.1)]).now.walk).toBe('walk_2'));
});
describe('tweaks', () => {
  it('changes nothing as long as nothing is changed', () => { const R = rig('civilian'); for (const id of SOME) for (const u of [0, 0.3, 0.7]) { const a = pose(R, CLIP[id], u), b = pose(R, clipOf(own(id, { '+hand_l.x': 0, '+foot_r.y': 0 }))!, u); expect(furthest(a, b), id).toBeLessThan(1e-3); expect(a.pelvis.distanceTo(b.pelvis), id).toBeLessThan(1e-6); } });
  it('comes in smoothly: a tiny change moves the body a tiny bit', () => {
    for (const who of ['civilian', 'dwarf', 'brute']) { const R = rig(who); for (const id of SOME) for (const [h, k, v] of [['hand_l', 'x', 0.002], ['hand_r', 'y', 0.002], ['foot_l', 'y', 0.002], ['hips', 'y', -0.002], ['elbow_l', 'a', 0.2], ['knee_r', 'a', 0.2]] as const) for (const u of [0.1, 0.45, 0.8]) expect(furthest(pose(R, CLIP[id], u), pose(R, clipOf(own(id, { [`+${h}.${k}`]: v }))!, u)), `${who} ${id} ${h} @${u}`).toBeLessThan(9); }
  });
  it('does not make limbs jerk in motion, not even by turning the torso', () => {
    for (const who of ['civilian', 'brute']) { const R = rig(who), F = 40, run = (c: Clip) => { const k = made(c, R), l = Array.from({ length: F + 1 }, (_, i) => solve(R, evalClip(k, (i / F) * k.dur * 0.999), true)); return l.slice(1).map((f, i) => f.rot.map((q, j) => (q.angleTo(l[i].rot[j]) * 180) / Math.PI)); };
      for (const id of [...SOME, 'rock_climb_up', 'scoot_hop', 'uppercut', 'tiller_sit', 'ledge_grab', 'sword_combo'].filter(i => CLIP[i])) { const a = run(CLIP[id]), b = run(clipOf(own(id, { '+chest.ry': 8, '+hips.rx': 4, '+hips.y': -0.04, '+hand_l.y': 0.05, '+hand_r.rx': 12, '+elbow_r.a': -12, '+knee_l.a': 10 }))!); b.forEach((r, i) => r.forEach((v, j) => expect(v - Math.max(a[i][j], a[i - 1]?.[j] ?? 0, a[i + 1]?.[j] ?? 0), `${who} ${id} ${R.b.bones[j].name} @${i}`).toBeLessThan(26))); } }
  });
  it('leaves hands that rest on something where they are when the chest turns, and takes the others along', () => {
    const R = rig('civilian');
    const gap = (id: string) => at(R, pose(R, CLIP[id], 0), 'hand_l').distanceTo(at(R, pose(R, clipOf(own(id, { '+chest.ry': 10 }))!, 0), 'hand_l')); for (const id of ['drive_car', 'bike_idle', 'moto_idle', 'cannon_aim']) expect(gap(id), id).toBeLessThan(0.01); expect(gap('idle')).toBeGreaterThan(0.02);
  });
  it('moves both hands with a two-handed tool', () => { const R = rig('peasant'), a = pose(R, CLIP.scythe_mow, 0.4), b = pose(R, clipOf(own('scythe_mow', { '+hand_r.y': 0.06 }))!, 0.4), r = at(R, b, 'hand_r').sub(at(R, a, 'hand_r')), l = at(R, b, 'hand_l').sub(at(R, a, 'hand_l')); expect(r.length()).toBeGreaterThan(0.02); expect(l.distanceTo(r)).toBeLessThan(0.02); });
  it('puts a hand where it was dragged and leaves the rest alone', () => {
    for (const who of ['civilian', 'dwarf', 'brute']) { const R = rig(who), La = R.arm[0] + R.arm[1]; for (const id of ['idle', 'walk', 'hammer']) { const a = pose(R, CLIP[id], 0.3), b = pose(R, clipOf(own(id, { '+hand_r.y': 0.08, '+hand_r.x': -0.04 }))!, 0.3), d = at(R, b, 'hand_r').sub(at(R, a, 'hand_r')); expect(d.length() / La, `${who} ${id}`).toBeCloseTo(Math.hypot(0.08, 0.04), 2); for (const n of ['pelvis', 'head', 'foot_l', 'foot_r', 'upperarm_l']) expect(at(R, a, n).distanceTo(at(R, b, n)), `${who} ${id} ${n}`).toBeLessThan(1e-5); } }
  });
  it('swings elbows and knees outwards on both sides, with hand and foot in place', () => {
    const R = rig('civilian'); for (const s of ['l', 'r'] as const) { const sg = s === 'l' ? 1 : -1; for (const [h, mid, end, id] of [['elbow', 'lowerarm', 'hand', 'hammer'], ['knee', 'calf', 'foot', 'hammer']]) { const a = pose(R, CLIP[id], 0.3), b = pose(R, clipOf(own(id, { [`+${h}_${s}.a`]: 25 }))!, 0.3); expect((at(R, b, `${mid}_${s}`).x - at(R, a, `${mid}_${s}`).x) * sg, `${h} ${s}`).toBeGreaterThan(0.01); expect(at(R, b, `${end}_${s}`).distanceTo(at(R, a, `${end}_${s}`)), `${end} ${s}`).toBeLessThan(0.004); } }
  });
  it('keeps the feet planted when the hips go down', () => { const R = rig('civilian'), a = pose(R, CLIP.idle, 0), b = pose(R, clipOf(own('idle', { '+hips.y': -0.12 }))!, 0); expect(a.pelvis.y - b.pelvis.y).toBeGreaterThan(0.08); for (const n of ['foot_l', 'foot_r']) expect(at(R, a, n).distanceTo(at(R, b, n)), n).toBeLessThan(0.01); });
  it('does not push a foot through the floor', () => { const R = rig('civilian'), a = pose(R, CLIP.idle, 0), b = pose(R, clipOf(own('idle', { '+foot_l.y': -0.4 }))!, 0); expect(at(R, b, 'pelvis').distanceTo(at(R, a, 'pelvis'))).toBeLessThan(0.02); });
  it('holds a change for a moment only, also across the seam of a loop', () => {
    const R = rig('civilian'), c = clipOf(own('walk', { '+hand_r.y': 0.2 }, 0.98, 0.15))!, gap = (u: number) => at(R, pose(R, c, u), 'hand_r').distanceTo(at(R, pose(R, CLIP.walk, u), 'hand_r')); expect(gap(0.98)).toBeGreaterThan(0.08); expect(gap(0.04)).toBeGreaterThan(0.03); expect(gap(0.5)).toBeLessThan(1e-6); expect(gap(0.8)).toBeLessThan(1e-6);
  });
  it('gives the same picture in the mirror', () => {
    const R = rig('civilian'), d: Pose = { '+hand_l.x': 0.1, '+hand_l.y': 0.06, '+hand_l.rx': 20, '+hand_l.ry': 30, '+hand_l.rz': 10, '+elbow_l.a': 15 }, still: Clip = { ...CLIP.idle, base: {}, tracks: {}, fn: undefined }; CLIP.still_test = { ...still, id: 'still_test' };
    // no body hangs its two arms exactly alike, so what counts is that a change does not make them differ more
    const gap = (x: Pose, n: string) => { const l = at(R, pose(R, clipOf(own('still_test', x))!, 0), n + '_l'), r = at(R, pose(R, clipOf(own('still_test', flipped(x)))!, 0), n + '_r'); return l.sub(r.setX(-r.x)); }; for (const n of ['lowerarm', 'hand', 'middle_01', 'thumb_01']) expect(gap(d, n).distanceTo(gap({}, n)), n).toBeLessThan(0.012); delete CLIP.still_test; expect(flipped(flipped(d))).toEqual(d);
  });
  it('writes a turn as three numbers and reads it back', () => { for (const [x, y, z] of [[10, 0, 0], [-40, 25, 80], [0, 0, 170]]) { const q = turn({ '+head.rx': x, '+head.ry': y, '+head.rz': z }, 'head'), back = turned(q); [x, y, z].forEach((v, i) => expect(back[i]).toBeCloseTo(v, 3)); expect(turned(new Quaternion())).toEqual([0, 0, 0]); } });
  it('takes tool, scene and measurements of the original along', () => {
    const R = rig('peasant'), n = CLIPS.length; for (const id of ['scythe_mow', 'hammer', 'cannon_load', 'climb_shrouds']) { const o = own(id, { '+hand_r.y': 0.05 }); expect(enlist(o)).toBe(true); const a = propsFor(R, CLIP[id]), b = propsFor(R, CLIP.mine_test); expect(b?.nodes.map(x => x.name), id).toEqual(a?.nodes.map(x => x.name)); expect(CLIP.mine_test.speed).toBe(CLIP[id].speed); expect(bake(R, CLIP.mine_test).count).toBe(bake(R, CLIP[id]).count); } expect(CLIPS.length).toBe(n + 1); forget('mine_test'); expect(CLIPS.length).toBe(n); expect(CLIP.mine_test).toBeUndefined();
  });
  it('never replaces or removes one of the original animations', () => { const was = CLIP.idle; expect(enlist({ ...own('walk', {}), id: 'idle' })).toBe(false); forget('idle'); expect(CLIP.idle).toBe(was); expect(idFor('Idle')).toBe('idle_2'); expect(idFor('Żółty łoś, 2!')).toBe('zolty_los_2'); expect(idFor('3 steps')).toBe('a_3_steps'); });
  it('refuses broken files and keeps what is sound', () => { for (const x of [null, {}, { id: 'a', from: 'nothing', layers: [] }, { id: '../x', from: 'idle', layers: [] }, { id: 'a', from: CLIPS.find(c => c.cat === 'Two people')!.id, layers: [] }]) expect(sound(x)).toBeNull(); const o = sound({ id: 'a', from: 'idle', layers: [{ at: 7, d: { '+hand_l.x': 0.1, rx: 4, '+head.rx': NaN } }] })!; expect(o.layers[0].at).toBe(1); expect(o.layers[0].d).toEqual({ '+hand_l.x': 0.1 }); });
  it('has channels for every handle', () => { const all = (Object.keys(HANDLES) as Handle[]).flatMap(channels); expect(new Set(all).size).toBe(all.length); expect(all.length).toBe(5 * 6 + 2 * 3 + 4); void (null as unknown as Layer | Vector3); });
});

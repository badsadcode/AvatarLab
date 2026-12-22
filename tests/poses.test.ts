import { describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from 'three';
import { evalClip, joints, makeRig, solve, type Rig } from '../src/core/anim';
import { generate } from '../src/core/archetypes';
import { CLIP } from '../src/core/clips';
import type { StyleId } from '../src/core/types';
import { build } from './util';

/** What a move has to look like, checked on bodies of very different proportions. Every one of these was wrong once. */
const at = (R: Rig, id: string, u: number) => solve(R, evalClip(CLIP[id], u * CLIP[id].dur), false), steps = (n: number) => Array.from({ length: n }, (_, i) => i / n);
describe.each([['civilian', 5, 'chunky'], ['dwarf', 3, 'chunky'], ['brute', 3, 'realistic']] as [string, number, StyleId][])('%s %i (%s)', (id, seed, style) => {
  const c = build(generate(id, seed, { style })), R = makeRig(c.body, c.parts), H = c.body.height, see = (clip: string, u: number, ...n: string[]) => joints(R, at(R, clip, u), n);
  it('crawls without bouncing', () => { for (const k of ['crawl_prone', 'rifle_crawl']) { const y = steps(36).map(u => at(R, k, u).pelvis.y); expect((Math.max(...y) - Math.min(...y)) / H, k).toBeLessThan(0.035); } });
  it('ends a pull-up standing on the ledge, holding on to it until then', () => {
    expect(at(R, 'climb_up', 1).root.y).toBeCloseTo(R.ledge.y, 3); expect(at(R, 'climb_up', 0).root.y).toBeCloseTo(0, 3); expect(at(R, 'ledge_climb_down', 0).root.y).toBeCloseTo(R.ledge.y, 3);
    for (const u of [0.15, 0.3, 0.45]) for (const p of see('climb_up', u, 'hand_l_socket', 'hand_r_socket')) expect(Math.abs(p.y - R.ledge.y) / H, `@${u}`).toBeLessThan(0.06);
  });
  it('slides on the seat', () => { for (const u of [0.36, 0.5, 0.62]) expect(at(R, 'slide', u).pelvis.y / H).toBeLessThan(0.17); });
  it('scoots with the knees up', () => { for (const u of steps(8)) for (const s of ['l', 'r']) { const [hip, knee, foot] = see('scoot_back', u, 'thigh_' + s, 'calf_' + s, 'foot_' + s); expect(knee.y).toBeGreaterThan(hip.y); expect(knee.y).toBeGreaterThan(foot.y); expect(Math.abs(knee.x - hip.x)).toBeLessThan(knee.y - foot.y); } });
  it('catches breath with a hand on each thigh', () => { for (const s of ['l', 'r']) { const [hand, hip, knee] = see('catch_breath', 0.3, `hand_${s}_socket`, 'thigh_' + s, 'calf_' + s), d = knee.clone().sub(hip), k = hand.clone().sub(hip).dot(d) / d.lengthSq(); expect(k).toBeGreaterThan(0.6); expect(k).toBeLessThan(1); expect(hand.distanceTo(hip.addScaledVector(d, k)) / H).toBeLessThan(0.13); } });
  // keeping the arms out of the body must not push them off it where they belong on it
  it('folds the arms across the chest', () => { for (const k of ['idle_armscrossed', 'lean_wall', 'lean_side', 'idle_shiver']) { const [l, r] = see(k, 0.3, 'hand_l', 'hand_r'); expect(l.x, k).toBeLessThan(r.x); } });
  it('sleeps with a hand on the belly', () => { const [hand, spine] = see('sleep_back', 0.3, 'hand_l', 'spine_02'); expect((hand.y - spine.y) / H).toBeLessThan(0.2); });
  it('kneels with the hands behind the head and the elbows out', () => { for (const [k, u] of [['surrender_kneeling', 0.3], ['surrender_kneel', 1]] as const) for (const s of ['l', 'r']) { const [hand, elbow, head] = see(k, u, 'hand_' + s, 'lowerarm_' + s, 'head'); expect(hand.z, k).toBeLessThan(head.z); expect(Math.abs(elbow.x), k).toBeGreaterThan(Math.abs(hand.x)); } });
  it('swings the bat from behind the shoulder through the front', () => {
    const tip = (clip: string, u: number) => { const f = at(R, clip, u), B = c.body.bones; let q = new Quaternion(), i = R.I.hand_r_socket; const up: number[] = []; for (; i >= 0; i = B[i].parent) up.unshift(i); for (const j of up) q = q.multiply(f.rot[j]); return new Vector3(0, 1, 0).applyQuaternion(q); };
    expect(tip('bat_ready', 0).z).toBeLessThan(-0.4); expect(tip('bat_swing', 0.22).z).toBeLessThan(-0.4); expect(tip('bat_swing', 0.45).z).toBeGreaterThan(0.85); expect(tip('bat_swing', 0.36).x).toBeLessThan(-0.5); expect(tip('bat_swing', 0.56).x).toBeGreaterThan(0.5);
  });
});

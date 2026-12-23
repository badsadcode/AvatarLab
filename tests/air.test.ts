import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { evalClip, joints, makeRig, solve } from '../src/core/anim';
import { generate } from '../src/core/archetypes';
import { CLIP, CLIPS, CLIP_CATS } from '../src/core/clips';
import { SWING } from '../src/core/clips-air';
import { hasProps, propsFor } from '../src/core/props';
import { pos, Stage } from '../src/core/props-kit';
import type { StyleId } from '../src/core/types';
import { build } from './util';

const steps = (n: number) => Array.from({ length: n }, (_, i) => i / n);
it('files every clip under a group the library shows', () => { for (const c of CLIPS) expect(CLIP_CATS, c.id).toContain(c.cat); });
describe.each([['civilian', 5, 'chunky'], ['dwarf', 3, 'chunky'], ['brute', 3, 'realistic']] as [string, number, StyleId][])('off the ground: %s %i (%s)', (id, seed, style) => {
  const c = build(generate(id, seed, { style })), R = makeRig(c.body, c.parts), H = c.body.height, L = c.body.legLen, frame = (k: string, u: number) => solve(R, evalClip(CLIP[k], u * CLIP[k].dur), false), see = (k: string, u: number, ...n: string[]) => joints(R, frame(k, u), n);
  it('keeps both hands on the rope', () => { for (const k of ['rope_hang', 'rope_slide', 'rope_climb_up', 'rope_climb_down']) for (const u of steps(8)) { const [l, r] = see(k, u, 'hand_l_socket', 'hand_r_socket'); expect(Math.hypot(l.x - r.x, l.z - r.z) / H, `${k} @${u}`).toBeLessThan(id === 'brute' ? 0.09 : 0.075) /* a hunched brute leans the rope a little, its fists are twice as thick */; } });
  it('swings about one point', () => { const d = steps(12).map(u => { const f = frame('rope_swing', u); return f.root.clone().add(f.pelvis).distanceTo(new Vector3(0, SWING.R * L + frame('rope_swing', 0).pelvis.y, 0)); }); expect((Math.max(...d) - Math.min(...d)) / L).toBeLessThan(0.12); });
  it('flies head first with a straight arm', () => { for (const k of ['hero_fly', 'hero_fly_fast']) { const [head, foot, sh, el, ha] = see(k, 0.3, 'head', 'foot_r', 'upperarm_r', 'lowerarm_r', 'hand_r'); expect(head.z - foot.z, k).toBeGreaterThan(0.6 * L); expect(ha.z, k).toBeGreaterThan(head.z); expect((el.clone().sub(sh).angleTo(ha.clone().sub(el)) * 180) / Math.PI, k).toBeLessThan(40); } });
  it('banks to the side it says', () => { for (const [k, s] of [['wing_turn_l', 1], ['wing_turn_r', -1], ['hero_turn_l', 1], ['hero_turn_r', -1]] as const) { const [l, r] = see(k, 0.2, 'upperarm_l', 'upperarm_r'); expect((r.y - l.y) * s, k).toBeGreaterThan(0.05 * H); } });
  it('puts a fist in the ground', () => { for (const [k, u] of [['hero_land_fist', 0.4], ['rage_smash', 0.55], ['rage_leap_land', 0.4]] as const) { const [hand] = see(k, u, 'hand_r_socket'); expect(hand.y / H, k).toBeLessThan(0.12); } });
  it('hangs with the head below the feet', () => { const [head, l] = see('web_hang', 0.4, 'head', 'foot_l'); expect(l.y - head.y).toBeGreaterThan(0.4 * H); });
  // the pack and its sticks stay on the back, and the hands stay on the sticks, in every clip that flies with it
  it('holds on to the jetpack', () => { const own = (k: string, u: number, s: string) => pos(new Stage(R, CLIP[k], true).bone('spine_03', u).clone().invert().multiply(new Stage(R, CLIP[k], true).bone(`hand_${s}_socket`, u))), k0 = { l: own('jet_hover', 0, 'l'), r: own('jet_hover', 0, 'r') }; for (const k of ['jet_forward', 'jet_fast', 'jet_back', 'jet_l', 'jet_r', 'jet_up']) for (const s of ['l', 'r'] as const) expect(own(k, 0.4, s).distanceTo(k0[s]) / H, `${k} ${s}`).toBeLessThan(0.04); });
  it('has something to hang from, fly with or throw', () => { for (const k of CLIPS.filter(x => /^(rope|jet|wing|rage_(lift|throw|slam|smash))/.test(x.id))) { expect(hasProps(k.id), k.id).toBe(true); expect(propsFor(R, k), k.id).not.toBeNull(); } });
});

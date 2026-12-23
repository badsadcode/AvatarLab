import { describe, expect, it } from 'vitest';
import { Matrix4, Vector3 } from 'three';
import { evalClip, leaning, makeRig } from '../src/core/anim';
import { generate } from '../src/core/archetypes';
import { CLIP, CLIPS } from '../src/core/clips';
import { hasProps, propsFor } from '../src/core/props';
import { pos, Stage, type PropNode } from '../src/core/props-kit';
import type { StyleId } from '../src/core/types';
import { build } from './util';

const steps = (n: number) => Array.from({ length: n }, (_, i) => i / n), WHEELS = CLIPS.filter(c => c.cat === 'Bikes & skates');
describe.each([['civilian', 5, 'chunky'], ['dwarf', 3, 'chunky'], ['brute', 3, 'chunky'], ['civilian', 3, 'realistic']] as [string, number, StyleId][])('on wheels: %s %i (%s)', (id, seed, style) => {
  const c = build(generate(id, seed, { style })), R = makeRig(c.body, c.parts), H = c.body.height, L = c.body.legLen;
  const stages = new Map<string, Stage>(), sets = new Map<string, PropNode[]>(), stage = (k: string) => { let s = stages.get(k); if (!s) stages.set(k, (s = new Stage(R, CLIP[k], true))); return s; }, nodes = (k: string) => { let n = sets.get(k); if (!n) sets.set(k, (n = propsFor(R, CLIP[k])!.nodes)); return n; };
  /** a prop's place at a moment, and the lowest point of its mesh */
  const place = (k: string, n: PropNode, u: number) => n.at(u * CLIP[k].dur, b => stage(k).bone(b, u))!, low = (k: string, n: PropNode, u: number) => { const m = place(k, n, u), v = new Vector3(); let y = Infinity; for (const p of n.parts) for (let i = 0; i < p.position.length; i += 3) y = Math.min(y, v.fromArray(p.position, i).applyMatrix4(m).y); return y; };
  /** a point of the body as the upright vehicle sees it */
  const aboard = (k: string, bone: string, u: number) => { const s = stage(k), m: Matrix4 = s.bone('root', u).clone().multiply(leaning(evalClip(CLIP[k], u * CLIP[k].dur), L)); return s.p(bone, u).applyMatrix4(m.invert()); };

  it('has something to ride in every clip', () => { for (const k of WHEELS) { expect(hasProps(k.id), k.id).toBe(true); expect(nodes(k.id).length, k.id).toBeGreaterThan(0); } });
  it('leaves other clips alone', () => { expect(hasProps('scoot_back')).toBe(false); });
  it('keeps the hands on the bars', () => {
    const rides: [string, string, string[]][] = [['bike_', 'bike_coast', ['ride', 'sprint', 'lean_l', 'lean_r', 'idle', 'hop', 'wheelie', 'brake']], ['moto_', 'moto_ride', ['idle', 'kick', 'fast', 'lean_l', 'lean_r', 'brake', 'wheelie', 'look_back']], ['moped_', 'moped_ride', ['idle', 'lean_l', 'lean_r', 'brake']], ['scoot_', 'scoot_ride', ['push', 'turn_l', 'turn_r', 'brake', 'hop', 'whip']]];
    for (const [pre, rest, all] of rides) { const s = new Stage(R, { ...CLIP[rest], fn: undefined, tracks: {} }, true), grip = { l: s.hand('l', 0), r: s.hand('r', 0) }; for (const k of all) for (const u of steps(8)) for (const h of ['l', 'r'] as const) expect(aboard(pre + k, `hand_${h}_socket`, u).distanceTo(grip[h]) / H, `${pre}${k} ${h} @${u}`).toBeLessThan(0.05); }
    for (const u of steps(4)) expect(aboard('moto_pistol', 'hand_l_socket', u).distanceTo(aboard('moto_ride', 'hand_l_socket', 0)) / H).toBeLessThan(0.05);
  });
  it('pedals with the balls of the feet', () => { for (const k of ['bike_ride', 'bike_sprint', 'bike_coast', 'bike_wheelie']) { const P = nodes(k).filter(n => n.name === 'Pedal'); expect(P.length).toBe(2); for (const u of steps(8)) (['l', 'r'] as const).forEach((h, i) => { const d = stage(k).p('ball_' + h, u).distanceTo(pos(place(k, P[i], u))); expect(d / H, `${k} ${h} @${u}`).toBeLessThan(0.075); }); } });
  it('keeps the wheels on the road', () => {
    const on = (k: string, name: RegExp, us = [0, 0.4, 0.8]) => { for (const u of us) { const y = Math.min(...nodes(k).filter(n => name.test(n.name)).map(n => low(k, n, u))); expect(Math.abs(y) / H, `${k} @${u}: ${y}`).toBeLessThan(0.03); } };
    for (const k of ['bike_ride', 'bike_lean_l', 'bike_idle', 'moto_ride', 'moto_lean_r', 'moto_idle', 'moped_ride', 'moped_idle']) { on(k, /^Rear wheel/); on(k, /^Front wheel/); } on('bike_wheelie', /^Rear wheel/); on('moto_wheelie', /^Rear wheel/);
    for (const k of ['skate_ride', 'skate_push', 'skate_carve_l', 'scoot_ride', 'scoot_push', 'blade_idle', 'blade_skate', 'blade_glide']) on(k, /^Wheel/);
  });
  it('leans to the side it says', () => { for (const c of WHEELS) { const m = /_(?:lean|turn|carve|cross)_(l|r)$/.exec(c.id); if (!m) continue; const d = stage(c.id).p('head', 0.3).x - stage(c.id).p('foot_l', 0.3).lerp(stage(c.id).p('foot_r', 0.3), 0.5).x; expect((d * (m[1] === 'l' ? 1 : -1)) / H, c.id).toBeGreaterThan(0.08); } });
  it('stands on the board', () => { for (const k of ['skate_ride', 'skate_crouch', 'skate_carve_l', 'skate_carve_r', 'skate_grind']) { const b = nodes(k).find(n => n.name === 'Skateboard')!; for (const u of steps(4)) { const m = place(k, b, u).clone().invert(); for (const f of ['foot_l', 'foot_r']) { const p = stage(k).p(f, u).applyMatrix4(m); expect(Math.abs(p.x) / H, `${k} ${f} across`).toBeLessThan(0.07); expect(Math.abs(p.y - R.ankle) / H, `${k} ${f} height`).toBeLessThan(0.035); } } } });
  // rider and vehicle have to be exactly where the next clip expects them, or the change would show
  it('ends where the next clip begins', () => { for (const [a, b] of [['bike_mount', 'bike_idle'], ['moto_mount', 'moto_idle'], ['moped_mount', 'moped_idle'], ['bike_brake', 'bike_idle'], ['moto_brake', 'moto_idle'], ['moped_brake', 'moped_idle'], ['skate_step_on', 'skate_ride']]) for (const n of ['head', 'hand_l', 'hand_r', 'foot_l', 'foot_r']) { const own = (k: string, u: number) => stage(k).p(n, u).applyMatrix4(stage(k).bone('root', u).clone().invert()); expect(own(a, 1).distanceTo(own(b, 0)) / H, `${a} -> ${b} ${n}`).toBeLessThan(0.035); } });
});

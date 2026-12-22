import { expect, it } from 'vitest';
import { Matrix4, Vector3 } from 'three';
import { evalClip, makeRig, solve } from '../src/core/anim';
import { generate } from '../src/core/archetypes';
import { CLIP } from '../src/core/clips';
import type { Part, StyleId } from '../src/core/types';
import { build } from './util';

/** How far the hands and forearms sink into the dressed torso, in millimetres. Looks at the skinned meshes only, so it does not share the solver's idea of the body. */
function deepest(id: string, style: StyleId, seed: number, clips: string[]): string[] {
  const c = build(generate(id, seed, { style })), b = c.body, rig = makeRig(b, c.parts), I = b.boneIndex, one = new Vector3(1, 1, 1), undo = b.bones.map(x => new Matrix4().compose(x.bindPos, x.bindRot, one).invert()), bad: string[] = [];
  const torso = new Set(['pelvis', 'spine_01', 'spine_02', 'spine_03'].map(n => I[n])), arm = new Set(b.bones.flatMap((x, i) => (/^(lowerarm|hand|index|middle|ring|pinky)_/.test(x.name) && !x.socket ? [i] : [])));
  const main = (p: Part, v: number) => { let k = 0; for (let j = 1; j < 4; j++) if (p.skinWeight[v * 4 + j] > p.skinWeight[v * 4 + k]) k = j; return p.skinIndex[v * 4 + k]; };
  const skin = c.parts.filter(p => p.kind === 'body'), tops = c.parts.filter(p => p.kind === 'garment').map(p => ({ p, tri: [...p.index].filter((_, i, a) => [0, 1, 2].every(k => torso.has(main(p, a[i - (i % 3) + k])))) })).filter(x => x.tri.length > 180), dots = skin.flatMap(p => Array.from({ length: p.position.length / 3 }, (_, v) => v).filter(v => arm.has(main(p, v))).map(v => [p, v] as const));
  for (const id of clips) for (let f = 0; f < 12; f++) {
    const k = CLIP[id], F = solve(rig, evalClip(k, (f / 12) * k.dur), true), M: Matrix4[] = []; b.bones.forEach((x, i) => { const m = new Matrix4().compose(i === 0 ? F.root : i === 1 ? F.pelvis : x.offset, F.rot[i], one); M[i] = x.parent < 0 ? m : M[x.parent].clone().multiply(m); }); const S = M.map((m, i) => m.clone().multiply(undo[i])), v3 = new Vector3();
    const at = (p: Part, v: number) => { const o = new Vector3(); for (let j = 0; j < 4; j++) { const w = p.skinWeight[v * 4 + j]; if (w) o.addScaledVector(v3.fromArray(p.position, v * 3).applyMatrix4(S[p.skinIndex[v * 4 + j]]), w); } return o; }, arms = dots.map(([p, v]) => at(p, v));
    for (const { p, tri } of tops) { const T = tri.map(v => at(p, v)), lo = new Vector3(1e9, 1e9, 1e9), hi = lo.clone().negate(); T.forEach(q => (lo.min(q), hi.max(q)));
      for (const q of arms) { if (q.x < lo.x || q.x > hi.x || q.y < lo.y || q.y > hi.y || q.z < lo.z || q.z > hi.z) continue; let turn = 0, near = 1e9; for (let i = 0; i < T.length; i += 3) { const [A, B, C] = [0, 1, 2].map(j => T[i + j].clone().sub(q)), a = A.length(), e = B.length(), g = C.length(); near = Math.min(near, a, A.clone().add(B).add(C).length() / 3); turn += 2 * Math.atan2(A.dot(B.clone().cross(C)), a * e * g + A.dot(B) * g + B.dot(C) * a + C.dot(A) * e); } if (Math.abs(turn) > 2 * Math.PI && near > 0.045) bad.push(`${id} @${(f / 12).toFixed(2)} ${(near * 1000).toFixed(0)} mm`); } } }
  return [...new Set(bad)];
}
// before the arms knew how wide their owner is, a running hand sat 70 to 130 mm inside the belly
it.each([['civilian', 'chunky'], ['warrior', 'chunky'], ['knight', 'chunky'], ['noble', 'chunky'], ['civilian', 'realistic'], ['ranger', 'stylized']] as [string, StyleId][])('hands swing past the body of a running %s (%s)', (id, style) => { expect(deepest(id, style, 3, ['walk', 'jog', 'run', 'sprint', 'soccer_sprint'])).toEqual([]); });
// aimed arms used to ignore the body: in the boxing guard both forearms sat 110 to 140 mm inside a puffer vest
it('fists stay outside a puffer vest', () => { expect(deepest('civilian', 'chunky', 5, ['fight_idle', 'block_fists', 'punch_l', 'punch_r', 'punch_mid_l', 'punch_mid_r', 'punch_low_l', 'kick_l'])).toEqual([]); });
// and so did about ninety others, until keeping clear became the rule instead of something each clip had to ask for
it.each([['surrender_kneel', 'surrender_kneeling', 'idle_nervous', 'shove'], ['start_cord', 'anchor_raise', 'great_idle', 'oar_sweep'], ['cast_heal', 'pour_can', 'fence_vault_run', 'climb_out_water']])('%s, %s, %s and %s stay outside it too', (...ids) => { expect(deepest('civilian', 'chunky', 5, ids)).toEqual([]); });
// short arms around a barrel chest: aiming at the same spots as everyone else put a dwarf's forearms up to 100 mm inside the shirt
it.each([['idle_nervous', 'read', 'operate', 'sit_type'], ['punch_l', 'punch_low_r', 'uppercut', 'door_pry'], ['sword_thrust', 'peek_l', 'craft', 'pistol_run']])('%s, %s, %s and %s stay outside the shirt of a dwarf', (...ids) => { expect(deepest('dwarf', 'chunky', 3, ids)).toEqual([]); });

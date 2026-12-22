import { expect, it } from 'vitest';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { evalClip, makeRig, solve } from '../src/core/anim';
import { generate } from '../src/core/archetypes';
import { CLIPS } from '../src/core/clips';
import { build } from './util';
const world = (b: any, f: ReturnType<typeof solve>) => { const M: Matrix4[] = [], one = new Vector3(1, 1, 1); b.bones.forEach((x: any, i: number) => { const t = i === 0 ? f.root : i === 1 ? f.pelvis : x.offset, m = new Matrix4().compose(t, f.rot[i], one); M.push(x.parent < 0 ? m : M[x.parent].clone().multiply(m)); }); return M.map(m => new Vector3().setFromMatrixPosition(m)); };
for (const id of ['civilian', 'dwarf', 'goblin', 'brute']) {
  const c = build(generate(id, 3)), rig = makeRig(c.body), H = c.body.height;
  it(`${CLIPS.length} clips are finite and stay above the floor on a ${id}`, () => { for (const k of CLIPS) for (let i = 0; i <= 8; i++) { const f = solve(rig, evalClip(k, (i / 8) * k.dur), true); for (const q of f.rot) expect(Math.abs(q.length() - 1), k.id).toBeLessThan(1e-3); const p = world(c.body, f).filter((_, j) => j > 0 && !c.body.bones[j].socket); for (const v of p) expect(Number.isFinite(v.x + v.y + v.z), k.id).toBe(true); if (!/swim|dive|tread/.test(k.id)) expect(Math.min(...p.map(v => v.y)) / H, `${k.id} @${i}`).toBeGreaterThan(-0.035); } });
  it(`loops close on a ${id}`, () => { for (const k of CLIPS.filter(x => x.loop)) { const a = solve(rig, evalClip(k, 0), true), b = solve(rig, evalClip(k, k.dur), true); a.rot.forEach((q: Quaternion, i) => expect(q.angleTo(b.rot[i]), `${k.id} ${c.body.bones[i].name}`).toBeLessThan(0.03)); } });
}

import { expect, it } from 'vitest';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { evalClip, makeRig, solve } from '../src/core/anim';
import { generate } from '../src/core/archetypes';
import { CLIP, CLIPS } from '../src/core/clips';
import '../src/core/pair';
import { build } from './util';
const world = (b: any, f: ReturnType<typeof solve>) => { const M: Matrix4[] = [], one = new Vector3(1, 1, 1); b.bones.forEach((x: any, i: number) => { const t = i === 0 ? f.root : i === 1 ? f.pelvis : x.offset, m = new Matrix4().compose(t, f.rot[i], one); M.push(x.parent < 0 ? m : M[x.parent].clone().multiply(m)); }); return M.map(m => new Vector3().setFromMatrixPosition(m)); };
for (const id of ['civilian', 'dwarf', 'goblin', 'brute']) {
  const c = build(generate(id, 3)), rig = makeRig(c.body, c.parts), H = c.body.height;
  // clips that are fitted to a body are never played any other way
  const played = CLIPS.map(k => k.forBody?.(rig) ?? k);
  it(`${CLIPS.length} clips are finite and stay above the floor on a ${id}`, () => { for (const k of played) for (let i = 0; i <= 8; i++) { const f = solve(rig, evalClip(k, (i / 8) * k.dur), true); for (const q of f.rot) expect(Math.abs(q.length() - 1), k.id).toBeLessThan(1e-3); const p = world(c.body, f).filter((_, j) => j > 0 && !c.body.bones[j].socket); for (const v of p) expect(Number.isFinite(v.x + v.y + v.z), k.id).toBe(true); if (!/swim|dive_in|^dive$|tread|water|^sink_away$|^emerge$|^(spider|strider)_death$|^worm_(burrow|emerge)$/.test(k.id)) expect(Math.min(...p.map(v => v.y)) / H, `${k.id} @${i}`).toBeGreaterThan(-0.035); } });
  it(`loops close on a ${id}`, () => { for (const k of played.filter(x => x.loop)) { const a = solve(rig, evalClip(k, 0), true), b = solve(rig, evalClip(k, k.dur), true); a.rot.forEach((q: Quaternion, i) => expect(q.angleTo(b.rot[i]), `${k.id} ${c.body.bones[i].name}`).toBeLessThan(0.03)); } });
  // a joint that spins half a turn within a sixtieth of a second is a broken pose, not a fast move
  it(`nothing snaps on a ${id}`, () => { const bad: string[] = []; for (const k of played) { const n = Math.ceil(k.dur * 60); let last = solve(rig, evalClip(k, 0), true); for (let i = 1; i <= n; i++) { const f = solve(rig, evalClip(k, (i / n) * k.dur), true); f.rot.forEach((q, j) => { const a = (q.angleTo(last.rot[j]) * 180) / Math.PI; if (a > 75) bad.push(`${k.id} ${c.body.bones[j].name} @${(i / n).toFixed(2)} ${a.toFixed(0)}`); }); last = f; } } expect(bad).toEqual([]); });
  it(`every clip has its own name`, () => { expect(new Set(CLIPS.map(k => k.id)).size).toBe(CLIPS.length); expect(new Set(CLIPS.map(k => k.label)).size).toBe(CLIPS.length); });
  // running in place = legs going up and down in front of the body: the thigh has to swing behind the hip, and the planted foot has to stay put
  it.each([['walk', 0.6, 4], ['walk_brisk', 0.6, 4], ['jog', 0.4, 4], ['run', 0.34, 8], ['sprint', 0.27, 15]] as const)(`%s pushes the ${id} forward`, (k, duty, behind) => {
    const clip = CLIP[k], I = c.body.boneIndex, L = c.body.legLen, at = (u: number) => world(c.body, solve(rig, evalClip(clip, u * clip.dur), true)); let back = 0, front = 0;
    for (let i = 0; i < 40; i++) { const p = at(i / 40), h = p[I.thigh_l], q = p[I.calf_l], a = (Math.atan2(q.z - h.z, h.y - q.y) * 180) / Math.PI; back = Math.min(back, a); front = Math.max(front, a); }
    expect(-back).toBeGreaterThan(behind); expect(front).toBeGreaterThan(20);
    // while the sole is flat; later the heel lifts and the joint tips forward over the toes
    const planted = [0.2, 0.3, 0.4, 0.5, 0.57].map(f => (at(f * duty)[I.ball_l].z / L) + clip.speed! * f * duty * clip.dur); expect(Math.max(...planted) - Math.min(...planted)).toBeLessThan(0.01);
  });
}

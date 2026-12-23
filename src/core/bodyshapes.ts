/**
 * Simple solid shapes around the parts of a body, for ragdolls and for telling where a shot lands.
 *
 * Every shape is measured on the character: the skin sets the size, clothes may add a few centimetres. That way a chunky head, a wide belly or a dwarf's
 * arms fit, while capes, skirts and backpacks do not turn a leg into a barrel. Places are in the space of the bone, in metres, so they follow any animation.
 */
import { Matrix4, Quaternion, Vector3 } from 'three';
import { evalClip, solve, type Rig } from './anim';
import { CLIP } from './clips';
import type { BodyState } from './body';
import type { Part, Recipe } from './types';

export type Zone = 'head' | 'torso' | 'arm' | 'leg';
/** Limits in degrees. `axis`: hinge axis, or the direction the cone opens around, in bone space. `centre`: local rotation of the bone in the middle of its reach */
export type Joint = { type: 'hinge'; axis: number[]; /** the same axis seen from the bone above */ axisInParent: number[]; min: number; max: number } | { type: 'cone'; axis: number[]; swing: number; twist: number; centre: number[] };
export interface Solid { bone: string; /** the solid it hangs on */ parent: string | null; zone: Zone; shape: 'box' | 'capsule'; /** box: width, height, depth. capsule: radius, whole height along its Y */ size: number[]; position: number[]; rotation: number[]; /** kg; 0: only for hits, moves with its parent */ mass: number; joint: Joint | null }

interface Row { bone: string; to?: string; on: string | null; zone: Zone; box?: boolean; /** share of the weight */ share: number; joint?: 'elbow' | 'knee' | [swing: number, twist: number]; /** middle of the reach, seen from the T-pose: degrees downwards, forwards */ mid?: [number, number] }
const side = (s: 'l' | 'r'): Row[] => [
  { bone: `upperarm_${s}`, to: `lowerarm_${s}`, on: 'spine_02', zone: 'arm', share: 0.028, joint: [80, 40], mid: [45, 25] },
  { bone: `lowerarm_${s}`, to: `hand_${s}`, on: `upperarm_${s}`, zone: 'arm', share: 0.023, joint: 'elbow' },
  { bone: `hand_${s}`, to: `middle_01_${s}`, on: `lowerarm_${s}`, zone: 'arm', box: true, share: 0 },
  { bone: `thigh_${s}`, to: `calf_${s}`, on: 'pelvis', zone: 'leg', share: 0.13, joint: [55, 20], mid: [0, 40] },
  { bone: `calf_${s}`, to: `foot_${s}`, on: `thigh_${s}`, zone: 'leg', share: 0.045, joint: 'knee' },
  { bone: `foot_${s}`, to: `ball_${s}`, on: `calf_${s}`, zone: 'leg', box: true, share: 0.014, joint: [25, 8] }];
const ROWS: Row[] = [
  { bone: 'pelvis', on: null, zone: 'torso', box: true, share: 0.13 }, { bone: 'spine_01', on: 'pelvis', zone: 'torso', box: true, share: 0.15, joint: [20, 15] },
  { bone: 'spine_02', on: 'spine_01', zone: 'torso', box: true, share: 0.22, joint: [18, 15] }, { bone: 'head', on: 'spine_02', zone: 'head', box: true, share: 0.07, joint: [35, 40] }, ...side('l'), ...side('r')];
/** clothes make a part at most this much thicker on each side, in metres for a person of 1.75 m */
const PADDING = 0.025;

type Bag = { v: number[]; w: number[] };
/** value below which `f` of the surface lies */
function share(b: Bag, f: number): number { const o = b.v.map((_, i) => i).sort((a, c) => b.v[a] - b.v[c]), all = b.w.reduce((a, x) => a + x, 0); let sum = 0; for (const i of o) { sum += b.w[i]; if (sum >= all * f) return b.v[i]; } return b.v[o[o.length - 1]] ?? 0; }

/** `skin`: the whole body without anything cut away under clothes, `clothes`: what is worn over it */
export function bodyShapes(b: BodyState, skin: Part[], clothes: Part[], r: Recipe): Solid[] {
  const row = new Map(ROWS.map((x, i) => [x.bone, i])), owner = b.bones.map((_, i) => { for (let k = i; k >= 0; k = b.bones[k].parent) { const at = row.get(b.bones[k].name); if (at !== undefined) return at; } return 0; });
  const bone = (n: string) => b.bones[b.boneIndex[n]], up = new Vector3(0, 1, 0), front = new Vector3(0, 0, 1), scale = b.height / 1.75;
  // axes of every solid in the bind pose: Y along the limb or upwards, Z forwards (upwards for feet, hands and arms)
  const frames = ROWS.map(x => { const at = bone(x.bone).bindPos, y = x.to ? bone(x.to).bindPos.clone().sub(at) : up.clone(), len = y.length(); if (/^foot/.test(x.bone)) y.y = 0; /* soles are level */ y.normalize(); const hint = Math.abs(y.z) > 0.7 || Math.abs(y.x) > 0.5 ? up : front, xa = y.clone().cross(hint).normalize(), z = xa.clone().cross(y).normalize(); return { at, y, len, rot: new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(xa, y, z)) }; });

  /** small patches of surface, sorted by the solid they belong to and seen along its axes */
  const patches = (parts: Part[]) => { const out = ROWS.map(() => [] as [Vector3, number][]), p = [new Vector3(), new Vector3(), new Vector3()], n = new Vector3(), e = new Vector3();
    for (const q of parts) for (let i = 0; i < q.index.length; i += 3) { const votes = new Map<number, number>(); for (let k = 0; k < 3; k++) { const v = q.index[i + k]; p[k].fromArray(q.position, v * 3); for (let j = 0; j < 4; j++) { const w = q.skinWeight[v * 4 + j]; if (w) { const o = owner[q.skinIndex[v * 4 + j]]; votes.set(o, (votes.get(o) ?? 0) + w); } } }
      const at = [...votes].sort((a, c) => c[1] - a[1])[0]?.[0]; if (at === undefined) continue; const area = n.copy(p[1]).sub(p[0]).cross(e.copy(p[2]).sub(p[0])).length() / 2, F = frames[at], inv = F.rot.clone().invert();
      for (const c of [[4, 1, 1], [1, 4, 1], [1, 1, 4]]) out[at].push([new Vector3().addScaledVector(p[0], c[0] / 6).addScaledVector(p[1], c[1] / 6).addScaledVector(p[2], c[2] / 6).sub(F.at).applyQuaternion(inv), area / 3]); }
    return out; };
  const bare = patches(skin), worn = patches(clothes), pad = PADDING * scale;

  const kg = (17 + r.macro.weight * 16 + r.macro.muscle * 4) * (b.height ** 2), shares = ROWS.reduce((a, x) => a + x.share, 0), round = (v: Vector3 | Quaternion) => v.toArray().map(x => +(x as number).toFixed(4) + 0);
  return ROWS.map((x, i): Solid => {
    const F = frames[i], B = bone(x.bone), inv = B.bindRot.clone().invert(), local = new Vector3(); let size: number[];
    if (x.box) {
      const lim = (k: 'x' | 'y' | 'z'): [number, number] => { const bag = (l: [Vector3, number][]): Bag => ({ v: l.map(q => q[0][k]), w: l.map(q => q[1]) }), s = bag(bare[i]), w = bag(worn[i]); const cut = k === 'y' && x.zone === 'torso' ? 0 : 0.03; /* no gaps between the pieces of the trunk */ let lo = share(s, cut), hi = share(s, 1 - cut); if (w.v.length && x.zone !== 'head') { lo = Math.min(lo, Math.max(lo - pad, share(w, 0.05))); hi = Math.max(hi, Math.min(hi + pad, share(w, 0.95))); } return [lo, hi]; };
      const X = lim('x'), Y = lim('y'), Z = lim('z'); size = [X, Y, Z].map(q => q[1] - q[0]); local.set((X[0] + X[1]) / 2, (Y[0] + Y[1]) / 2, (Z[0] + Z[1]) / 2);
    } else {
      const bag = (l: [Vector3, number][]): Bag => { const m = l.filter(q => q[0].y > F.len * 0.1 && q[0].y < F.len * 0.9); return { v: m.map(q => Math.hypot(q[0].x, q[0].z)), w: m.map(q => q[1]) }; }, s = share(bag(bare[i]), 0.6), w = bag(worn[i]), rad = Math.max(0.015 * scale, w.v.length ? Math.max(s, Math.min(s + pad, share(w, 0.6))) : s);
      size = [rad, Math.max(F.len + rad, rad * 2.05)]; local.set(0, F.len / 2, 0);
    }
    let joint: Joint | null = null;
    if (x.joint === 'elbow' || x.joint === 'knee') { const axis = F.y.clone().cross(x.joint === 'elbow' ? front : front.clone().negate()).normalize(); joint = { type: 'hinge', axis: round(axis.clone().applyQuaternion(inv)), axisInParent: round(axis.clone().applyQuaternion(b.bones[B.parent].bindRot.clone().invert())), min: 0, max: x.joint === 'elbow' ? 145 : 140 }; }
    else if (x.joint) { // shoulders and hips are not in the middle of their reach in the bind pose: arms hang lower, legs rather go forwards
      const par = b.bones[B.parent].bindRot.clone().invert(), dir = F.y.clone(); if (x.mid) { const [down, fwd] = x.mid.map(d => (d * Math.PI) / 180); if (x.zone === 'arm') dir.set(Math.sign(F.y.x) * Math.cos(down) * Math.cos(fwd), -Math.sin(down) * Math.cos(fwd), Math.sin(fwd)); else dir.set(F.y.x, F.y.y * Math.cos(fwd), Math.sin(fwd)); dir.normalize(); }
      const turn = new Quaternion().setFromUnitVectors(F.y, dir).multiply(B.bindRot); joint = { type: 'cone', axis: round(F.y.clone().applyQuaternion(inv)), swing: x.joint[0], twist: x.joint[1], centre: round(par.multiply(turn).normalize()) }; }
    return { bone: x.bone, parent: x.on, zone: x.zone, shape: x.box ? 'box' : 'capsule', size: size.map(v => +v.toFixed(4)), position: round(local.applyQuaternion(F.rot).applyQuaternion(inv)), rotation: round(inv.clone().multiply(F.rot).normalize()), mass: +((kg * x.share) / shares).toFixed(2), joint };
  });
}

const inside = (s: Solid, p: Vector3) => { if (s.shape === 'box') return Math.abs(p.x) < s.size[0] / 2 && Math.abs(p.y) < s.size[1] / 2 && Math.abs(p.z) < s.size[2] / 2; const y = Math.max(0, Math.abs(p.y) - (s.size[1] / 2 - s.size[0])); return p.x * p.x + y * y + p.z * p.z < s.size[0] ** 2; };
/** points spread through a solid */
const fill = (s: Solid) => { const e = s.shape === 'box' ? s.size : [s.size[0] * 2, s.size[1], s.size[0] * 2], out: Vector3[] = [], n = 6; for (let i = 0; i <= n; i++) for (let j = 0; j <= n * 2; j++) for (let k = 0; k <= n; k++) { const p = new Vector3((i / n - 0.5) * e[0], (j / n / 2 - 0.5) * e[1], (k / n - 0.5) * e[2]).multiplyScalar(0.999); if (inside(s, p)) out.push(p); } return out; };

/**
 * What the solids do to each other: pairs that must not collide, because they are neighbours or already overlap in the bind pose or while standing with
 * the arms down (bodies that start inside each other push apart violently), and the upright cylinder that holds a standing person, arms included.
 */
export function bodyContacts(R: Rig, solids: Solid[]): { ignore: [string, string][]; height: number; radius: number } {
  const b = R.b, one = new Vector3(1, 1, 1), ignore = new Set<string>(), key = (i: number, j: number) => `${Math.min(i, j)}|${Math.max(i, j)}`, points = solids.map(fill); let height = 0, radius = 0;
  const poses = [null, 0, 1, 2, 3].map(t => { if (t === null) return b.bones.map(x => new Matrix4().compose(x.bindPos, x.bindRot, one)); const f = solve(R, evalClip(CLIP.idle, t), false), W: Matrix4[] = []; b.bones.forEach((x, i) => { const m = new Matrix4().compose(i === 0 ? f.root : i === 1 ? f.pelvis : x.offset, f.rot[i], one); W.push(x.parent < 0 ? m : W[x.parent].clone().multiply(m)); }); return W; });
  poses.forEach((W, pose) => { const at = solids.map(s => W[b.boneIndex[s.bone]].clone().multiply(new Matrix4().compose(new Vector3().fromArray(s.position), new Quaternion().fromArray(s.rotation), one))), inv = at.map(m => m.clone().invert()), v = new Vector3();
    solids.forEach((s, i) => { const world = points[i].map(p => p.clone().applyMatrix4(at[i])); if (pose) for (const p of world) { height = Math.max(height, p.y); radius = Math.max(radius, Math.hypot(p.x, p.z)); }
      solids.forEach((q, j) => { if (i === j || ignore.has(key(i, j))) return; if (s.parent === q.bone || q.parent === s.bone || (s.zone === 'torso' && q.zone === 'torso') || world.some(p => inside(q, v.copy(p).applyMatrix4(inv[j])))) ignore.add(key(i, j)); }); }); });
  return { ignore: [...ignore].map(k => k.split('|').map(i => solids[+i].bone) as [string, string]), height, radius };
}

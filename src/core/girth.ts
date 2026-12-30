/**
 * How far the dressed torso reaches in every direction, so that a swinging arm can stay outside it.
 * The shape is a radius per height and angle around the spine, measured in the bind pose. While animating, points of the arm
 * are carried back into that pose through the pelvis and spine, so the shape leans and twists along with the body.
 */
import { Quaternion, Vector3 } from 'three';
import type { BodyState } from './body';
import type { Part } from './types';
import { clamp, smooth } from './rng';
import { GARMENT } from './wardrobe';

/** air between arm and body, as a share of the height; also covers what the simplified shape misses */
const GAP = 0.023;
const ROWS = 28, COLS = 32, SPINE = ['pelvis', 'spine_01', 'spine_02', 'spine_03'], LOOSE = ['back', 'cloak', 'sash']; // capes and bags hang behind the arms and move out of the way
/** corners of a forearm and hand, gloves and sleeves included, relative to elbow, wrist and knuckles with the arm straight out sideways */
export interface ArmHull { fore: Vector3[]; palm: Vector3[]; fingers: Vector3[]; knuckles: Vector3 }
export interface Girth { y0: number; y1: number; z: number; r: Float32Array; /** how far the chest and belly come forward */ front: number; bones: number[]; arm: Record<'l' | 'r', ArmHull>; /** from the bone to the front of the dressed thigh, near the knee */ lap: Record<'l' | 'r', number> }

export function measureGirth(b: BodyState, parts: Part[]): Girth {
  const bones = SPINE.map(n => b.boneIndex[n]), torso = new Set(bones), at = (n: string) => b.bones[b.boneIndex[n]].bindPos;
  const main = (p: Part, v: number) => { let k = 0; for (let j = 1; j < 4; j++) if (p.skinWeight[v * 4 + j] > p.skinWeight[v * 4 + k]) k = j; return p.skinIndex[v * 4 + k]; };
  const worn = parts.filter(p => { if (p.kind === 'body') return true; const g = p.kind === 'garment' && b.recipe.outfit.find(x => x.uid === p.uid); return p.kind === 'garment' && !(g && LOOSE.includes(GARMENT[g.type]?.slot)); });
  const y0 = at('thigh_l').y - 0.1 * b.height, y1 = at('upperarm_l').y, z = (at('pelvis').z + at('spine_03').z) / 2, r = new Float32Array(ROWS * COLS);
  // walk over the triangles in small steps: low-poly surfaces have long edges with nothing but air between their corners
  for (const p of worn) for (let i = 0; i < p.index.length; i += 3) {
    const t = [p.index[i], p.index[i + 1], p.index[i + 2]]; if (!t.every(v => torso.has(main(p, v)))) continue; const [A, B, C] = t.map(v => new Vector3().fromArray(p.position, v * 3)), n = Math.min(24, Math.ceil(Math.max(A.distanceTo(B), B.distanceTo(C), C.distanceTo(A)) / 0.015));
    for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) { const w = n - u - v, x = (A.x * w + B.x * u + C.x * v) / n, y = (A.y * w + B.y * u + C.y * v) / n, q = (A.z * w + B.z * u + C.z * v) / n - z; const row = Math.round(((y - y0) / (y1 - y0)) * (ROWS - 1)); if (row < 0 || row >= ROWS) continue; const col = Math.round((Math.atan2(x, q) / (2 * Math.PI) + 1) * COLS) % COLS, k = row * COLS + col; r[k] = Math.max(r[k], Math.hypot(x, q)); }
  }
  // no torso surface where the arms grow out of it, and nothing below the last hem: bridge the gaps from what is around them
  for (let i = 0; i < ROWS; i++) { const o = i * COLS, row = r.slice(o, o + COLS); if (row.filter(x => x > 0).length < COLS / 2) continue; for (let j = 0; j < COLS; j++) if (!row[j]) { let a = 1, c = 1; while (!row[(j - a + COLS) % COLS]) a++; while (!row[(j + c) % COLS]) c++; r[o + j] = (row[(j - a + COLS) % COLS] * c + row[(j + c) % COLS] * a) / (a + c); } }
  for (let i = ROWS - 2; i >= 0; i--) for (let j = 0; j < COLS; j++) r[i * COLS + j] ||= r[(i + 1) * COLS + j]; for (let i = 1; i < ROWS; i++) for (let j = 0; j < COLS; j++) r[i * COLS + j] ||= r[(i - 1) * COLS + j];
  // the two arms are measured one by one: mutants have a big one and a small one
  const FAR = (pts: Vector3[], n: number) => { const out: Vector3[] = []; if (!pts.length) return out; const c = pts.reduce((a, p) => a.add(p), new Vector3()).divideScalar(pts.length), d = pts.map(p => p.distanceTo(c)); while (out.length < Math.min(n, pts.length)) { const k = d.indexOf(Math.max(...d)); if (out.length && d[k] < 1e-3) break; out.push(pts[k]); pts.forEach((p, i) => (d[i] = out.length === 1 ? p.distanceTo(pts[k]) : Math.min(d[i], p.distanceTo(pts[k])))); } return out; };
  const hull = (s: string): ArmHull => { const own = new Map<number, 'fore' | 'palm' | 'fingers'>(), got = { fore: [] as Vector3[], palm: [] as Vector3[], fingers: [] as Vector3[] }, la = b.boneIndex['lowerarm_' + s], ha = b.boneIndex['hand_' + s], kn = b.boneIndex['middle_01_' + s]; own.set(la, 'fore'); own.set(ha, 'palm'); b.bones.forEach((x, i) => { if (/^(index|middle|ring|pinky)_/.test(x.name) && x.name.endsWith('_' + s)) own.set(i, 'fingers'); });
    const flat = (i: number, v: Vector3) => v.applyQuaternion(b.bones[i].bindE.clone().invert()).applyQuaternion(b.bones[i].q); for (const p of worn) for (let i = 0; i < p.position.length / 3; i++) { const k = own.get(main(p, i)); if (k) { const j = k === 'fore' ? la : k === 'palm' ? ha : kn; got[k].push(flat(j, new Vector3().fromArray(p.position, i * 3).sub(b.bones[j].bindPos))); } }
    return { fore: FAR(got.fore, 14), palm: FAR(got.palm, 10), fingers: FAR(got.fingers, 8), knuckles: flat(ha, b.bones[kn].bindPos.clone().sub(b.bones[ha].bindPos)) }; };
  const lap = (s: string) => { const i = b.boneIndex['thigh_' + s], a = at('thigh_' + s), d = at('calf_' + s).clone().sub(a), q = new Vector3(); let m = 0; for (const p of worn) for (let v = 0; v < p.position.length / 3; v++) { if (main(p, v) !== i) continue; q.fromArray(p.position, v * 3).sub(a); const k = q.dot(d) / d.lengthSq(); if (k < 0.5 || k > 0.95) continue; q.addScaledVector(d, -k); if (q.z > Math.abs(q.x)) m = Math.max(m, q.z); } return m || 0.045 * b.height; };
  let front = 0; for (let i = 18; i < 26; i++) for (const k of [COLS - 2, COLS - 1, 0, 1, 2]) front = Math.max(front, r[i * COLS + k]);
  return { y0, y1, z, r, front: front + z, bones, arm: { l: hull('l'), r: hull('r') }, lap: { l: lap('l'), r: lap('r') } };
}

/** for one frame: a function that tells how deep a point (posed, same space as `pos`) sits inside the torso, in metres; 0 = clear */
export function sunk(g: Girth, b: BodyState, D: Quaternion[], pos: Vector3[]): (p: Vector3) => number {
  const home = g.bones.map(i => b.bones[i].bindE.clone().multiply(b.bones[i].q.clone().invert()).multiply(D[i].clone().invert())), h = g.bones.map(i => b.bones[i].bindPos.y);
  return p => {
    // which part of the spine is next to the point; neighbours are blended, so nothing jumps on the way past a joint
    const all = g.bones.map((i, k) => p.clone().sub(pos[i]).applyQuaternion(home[k]).add(b.bones[i].bindPos)), y = (all[0].y + all[3].y) / 2; let q = all[3]; for (let k = 0; k < 3; k++) if (y < h[k + 1]) { q = all[k].lerp(all[k + 1], clamp((y - h[k]) / Math.max(1e-4, h[k + 1] - h[k]), 0, 1)); break; }
    const edge = smooth(g.y0 - 0.16, g.y0, q.y) * (1 - smooth(g.y1 - 0.03, g.y1 + 0.1, q.y)); if (!edge) return 0;
    const f = clamp((q.y - g.y0) / (g.y1 - g.y0), 0, 1) * (ROWS - 1), a = ((Math.atan2(q.x, q.z - g.z) / (2 * Math.PI) + 1) % 1) * COLS, i = Math.min(ROWS - 2, Math.floor(f)), j = Math.floor(a), R = (m: number, n: number) => g.r[m * COLS + (n % COLS)], u = f - i, v = a - j;
    const deep = (R(i, j) * (1 - v) + R(i, j + 1) * v) * (1 - u) + (R(i + 1, j) * (1 - v) + R(i + 1, j + 1) * v) * u + GAP * b.height - Math.hypot(q.x, q.z - g.z);
    return Math.max(0, deep) * edge;
  };
}

/** Imported meshes. Rigid ones ride on a socket; skinned ones are glued to the body surface, so they follow every later change of shape. */
import { Matrix4, Quaternion, Vector3 } from 'three';
import type { BodyState } from './body';
import { equipMatrix } from './equipment';
import { MATERIALS } from './materials';
import type { CustomAsset, EquipInst, MatInst, Part } from './types';

export const b64 = (a: ArrayBufferView) => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
export const unb64 = (s: string) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u.buffer; };
const cache = new Map<string, { position: Float32Array; normal: Float32Array; uv: Float32Array; index: Uint32Array; id?: Uint32Array; bary?: Float32Array; delta?: Float32Array }>();
function decode(a: CustomAsset) {
  const key = a.name + a.position.length + a.position.slice(0, 64) + (a.bindDelta?.slice(0, 64) ?? ''); let d = cache.get(key); if (d) return d;
  d = { position: new Float32Array(unb64(a.position)), normal: new Float32Array(unb64(a.normal)), uv: new Float32Array(unb64(a.uv)), index: new Uint32Array(unb64(a.index)) };
  if (a.bindId) { d.id = new Uint32Array(unb64(a.bindId)); d.bary = new Float32Array(unb64(a.bindWeight!)); d.delta = new Float32Array(unb64(a.bindDelta!)); } cache.set(key, d); return d;
}
export interface RawMesh { position: Float32Array; normal: Float32Array; uv: Float32Array; index: Uint32Array }

/** surface frame of a body triangle: origin at the barycentric point, columns edge / bitangent / normal */
function frameAt(P: Float32Array, a: number, b: number, c: number, w: ArrayLike<number>, k: number) {
  const A = new Vector3().fromArray(P, a * 3), B = new Vector3().fromArray(P, b * 3), C = new Vector3().fromArray(P, c * 3), o = A.clone().multiplyScalar(w[k]).addScaledVector(B, w[k + 1]).addScaledVector(C, w[k + 2]), t = B.clone().sub(A).normalize(), n = t.clone().cross(C.clone().sub(A)).normalize(), s = n.clone().cross(t); return { o, t, s, n };
}
/** glue a mesh, given in bind-pose metres, to the current body */
export function bindToBody(m: RawMesh, b: BodyState): Pick<CustomAsset, 'bindId' | 'bindWeight' | 'bindDelta'> {
  const P = b.pos, Q = b.human.bodyQuads, nb = b.human.bodyVerts, cell = 0.05, grid = new Map<string, number[]>(), ring: number[][] = Array.from({ length: nb }, () => []), T: number[] = [];
  for (let i = 0; i < Q.length; i += 4) { const [x, y, z, w] = [Q[i], Q[i + 1], Q[i + 2], Q[i + 3]]; T.push(x, y, z); if (w !== z && w !== x) T.push(x, z, w); } for (let i = 0; i < T.length; i += 3) for (let k = 0; k < 3; k++) ring[T[i + k]].push(i);
  const kk = (x: number, y: number, z: number) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`; for (let v = 0; v < nb; v++) { if (!ring[v].length) continue; const k = kk(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]), g = grid.get(k); if (g) g.push(v); else grid.set(k, [v]); }
  const n = m.position.length / 3, id = new Uint32Array(n * 3), bary = new Float32Array(n * 3), delta = new Float32Array(n * 3), p = new Vector3(), va = new Vector3(), vb = new Vector3(), vc = new Vector3();
  for (let i = 0; i < n; i++) { p.fromArray(m.position, i * 3); const cx = Math.floor(p.x / cell), cy = Math.floor(p.y / cell), cz = Math.floor(p.z / cell), near: [number, number][] = [];
    for (let r = 1; r < 40 && near.length < 1; r += r < 4 ? 1 : 4) for (let x = -r; x <= r; x++) for (let y = -r; y <= r; y++) for (let z = -r; z <= r; z++) for (const v of grid.get(`${cx + x},${cy + y},${cz + z}`) ?? []) near.push([(P[v * 3] - p.x) ** 2 + (P[v * 3 + 1] - p.y) ** 2 + (P[v * 3 + 2] - p.z) ** 2, v]);
    near.sort((a, c) => a[0] - c[0]); let best = Infinity; const tried = new Set<number>();
    for (const [, v] of near.slice(0, 6)) for (const t of ring[v]) { if (tried.has(t)) continue; tried.add(t); va.fromArray(P, T[t] * 3); vb.fromArray(P, T[t + 1] * 3); vc.fromArray(P, T[t + 2] * 3); const w = closest(p, va, vb, vc), d = (va.x * w[0] + vb.x * w[1] + vc.x * w[2] - p.x) ** 2 + (va.y * w[0] + vb.y * w[1] + vc.y * w[2] - p.y) ** 2 + (va.z * w[0] + vb.z * w[1] + vc.z * w[2] - p.z) ** 2; if (d < best) { best = d; id.set([T[t], T[t + 1], T[t + 2]], i * 3); bary.set(w, i * 3); } }
    const f = frameAt(P, id[i * 3], id[i * 3 + 1], id[i * 3 + 2], bary, i * 3), d = p.clone().sub(f.o); delta.set([d.dot(f.t), d.dot(f.s), d.dot(f.n)], i * 3); }
  return { bindId: b64(id), bindWeight: b64(bary), bindDelta: b64(delta) };
}
/** barycentric coordinates of the point on triangle abc closest to p */
function closest(p: Vector3, a: Vector3, b: Vector3, c: Vector3): [number, number, number] {
  const ab = b.clone().sub(a), ac = c.clone().sub(a), ap = p.clone().sub(a), d1 = ab.dot(ap), d2 = ac.dot(ap); if (d1 <= 0 && d2 <= 0) return [1, 0, 0]; const bp = p.clone().sub(b), d3 = ab.dot(bp), d4 = ac.dot(bp); if (d3 >= 0 && d4 <= d3) return [0, 1, 0];
  const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return [1 - v, v, 0]; } const cp = p.clone().sub(c), d5 = ab.dot(cp), d6 = ac.dot(cp); if (d6 >= 0 && d5 <= d6) return [0, 0, 1];
  const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return [1 - w, 0, w]; } const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + d5 - d6); return [0, 1 - w, w]; } const k = 1 / (va + vb + vc); return [1 - (vb + vc) * k, vb * k, vc * k];
}
export const assetMat = (color: string, rough: number, metal: number, map?: string, normalMap?: string): MatInst => ({ type: 'ceramic', color, color2: color, rough, metal, bump: 0, scale: 1 / MATERIALS.ceramic.tile, map, normalMap });

export const headSize = (b: BodyState) => b.scale * b.headScale;
export function assetPart(b: BodyState, e: EquipInst, a: CustomAsset): Part {
  const d = decode(a), n = d.position.length / 3, position = new Float32Array(n * 3), normal = new Float32Array(n * 3), skinIndex = new Uint8Array(n * 4), skinWeight = new Float32Array(n * 4), v = new Vector3(), q = new Vector3();
  const mat = e.mats[0] ?? assetMat(a.color, a.rough, a.metal, a.map), base = { id: e.uid + ':0', uid: e.uid, name: a.name, kind: 'equipment' as const, uv: d.uv, index: d.index, material: { kind: 'surface' as const, name: a.name, mat, doubleSided: true, alpha: !!(a.cutout && mat.map) } };
  const s = (e.scale ?? 1) * (a.headSize ? headSize(b) / a.headSize : 1);
  if (a.mode === 'rigid' || !d.id || d.id.some(i => i >= b.human.bodyVerts)) {
    const bi = b.boneIndex[e.socket] ?? b.boneIndex.hand_r_socket, bone = b.bones[bi], M = equipMatrix(bone.bindPos, bone.bindRot, e, s), R = new Quaternion().setFromRotationMatrix(new Matrix4().extractRotation(M));
    for (let i = 0; i < n; i++) { v.fromArray(d.position, i * 3).applyMatrix4(M).toArray(position, i * 3); v.fromArray(d.normal, i * 3).applyQuaternion(R).toArray(normal, i * 3); skinIndex[i * 4] = bi; skinWeight[i * 4] = 1; }
    return { ...base, position, normal, skinIndex, skinWeight, socket: bone.name };
  }
  const h = b.human, off = e.offset ?? [0, 0, 0];
  for (let i = 0; i < n; i++) { const [x, y, z] = [d.id[i * 3], d.id[i * 3 + 1], d.id[i * 3 + 2]], f = frameAt(b.pos, x, y, z, d.bary!, i * 3); v.copy(f.o).addScaledVector(f.t, d.delta![i * 3] * s).addScaledVector(f.s, d.delta![i * 3 + 1] * s).addScaledVector(f.n, d.delta![i * 3 + 2] * s).add(q.set(off[0], off[1], off[2])).toArray(position, i * 3);
    const acc = new Map<number, number>(); [x, y, z].forEach((u, k) => { for (let j = 0; j < 4; j++) { const w = h.skinWeight[u * 4 + j] * d.bary![i * 3 + k]; if (w > 0) acc.set(h.skinIndex[u * 4 + j], (acc.get(h.skinIndex[u * 4 + j]) ?? 0) + w); } }); const top = [...acc].sort((l, r) => r[1] - l[1]).slice(0, 4), sum = top.reduce((l, r) => l + r[1], 0) || 1; top.forEach(([bi, w], j) => { skinIndex[i * 4 + j] = bi; skinWeight[i * 4 + j] = w / sum; }); }
  // normals follow the refitted surface but keep the author's split edges
  const key = new Map<string, number>(), to = new Int32Array(n); for (let i = 0; i < n; i++) { const k = [0, 1, 2].map(c => Math.round(d.position[i * 3 + c] * 1e5)).join() + '|' + [0, 1, 2].map(c => Math.round(d.normal[i * 3 + c] * 20)).join(); const g = key.get(k); if (g === undefined) key.set(k, (to[i] = i)); else to[i] = g; }
  const A = new Vector3(), B = new Vector3(); for (let i = 0; i < d.index.length; i += 3) { const [x, y, z] = [d.index[i], d.index[i + 1], d.index[i + 2]]; v.fromArray(position, x * 3); A.fromArray(position, y * 3).sub(v); B.fromArray(position, z * 3).sub(v); A.cross(B); for (const u of [x, y, z]) { normal[to[u] * 3] += A.x; normal[to[u] * 3 + 1] += A.y; normal[to[u] * 3 + 2] += A.z; } }
  for (let i = 0; i < n; i++) { if (to[i] !== i) for (let k = 0; k < 3; k++) normal[i * 3 + k] = normal[to[i] * 3 + k]; } for (let i = 0; i < n; i++) { const l = Math.hypot(normal[i * 3], normal[i * 3 + 1], normal[i * 3 + 2]) || 1; for (let k = 0; k < 3; k++) normal[i * 3 + k] /= l; }
  return { ...base, position, normal, skinIndex, skinWeight };
}

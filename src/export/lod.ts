/** Level-of-detail generation. Works on finished primitives, so UVs, materials and skin weights carry over untouched. */
import { MeshoptSimplifier as S } from 'meshoptimizer';
import { facet } from '../core/facet';
import type { XPrim } from './model';

export const lodReady = S.ready;
/** drops vertices nothing points at */
export function compact(p: XPrim, index: Uint32Array): XPrim {
  const map = new Int32Array(p.position.length / 3).fill(-1), src: number[] = [], out = new Uint32Array(index.length);
  index.forEach((v, i) => { if (map[v] < 0) { map[v] = src.length; src.push(v); } out[i] = map[v]; });
  const take = <T extends Float32Array | Uint8Array>(a: T, n: number): T => { const o = new (a.constructor as new (l: number) => T)(src.length * n); src.forEach((s, i) => { for (let k = 0; k < n; k++) o[i * n + k] = a[s * n + k]; }); return o; };
  return { ...p, position: take(p.position, 3), normal: take(p.normal, 3), uv: take(p.uv, 2), skinIndex: take(p.skinIndex, 4), skinWeight: take(p.skinWeight, 4), index: out, morphs: p.morphs?.map(m => ({ name: m.name, position: take(m.position, 3) })) };
}
/** merge vertices that only differ in their normal: hard edges are re-created afterwards */
function weld(p: XPrim): XPrim {
  const n = p.position.length / 3, seen = new Map<string, number>(), to = new Uint32Array(n);
  for (let i = 0; i < n; i++) { const k = `${Math.round(p.position[i * 3] * 1e5)},${Math.round(p.position[i * 3 + 1] * 1e5)},${Math.round(p.position[i * 3 + 2] * 1e5)},${Math.round(p.uv[i * 2] * 1e4)},${Math.round(p.uv[i * 2 + 1] * 1e4)}`; let v = seen.get(k); if (v === undefined) seen.set(k, (v = i)); to[i] = v; }
  return compact(p, p.index.map(v => to[v]));
}
/** a cheap fingerprint of the skinning, so collapses avoid erasing the loops that make joints bend */
function attributes(p: XPrim) {
  const n = p.position.length / 3, a = new Float32Array(n * 6);
  for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) a[i * 6 + k] = p.normal[i * 3 + k]; for (let k = 0; k < 4; k++) { const b = p.skinIndex[i * 4 + k], w = p.skinWeight[i * 4 + k]; for (let c = 0; c < 3; c++) a[i * 6 + 3 + c] += w * Math.sin(b * (12.9 + c * 31.7) + c); } }
  return a;
}
/** the loose pieces of a mesh, as the triangles each one consists of. Vertices in the same place hold together, whatever their normal or UV */
function pieces(p: XPrim): number[][] {
  const n = p.position.length / 3, up = Uint32Array.from({ length: n }, (_, i) => i), seen = new Map<string, number>(), out = new Map<number, number[]>();
  const root = (i: number) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let i = 0; i < n; i++) { const k = [0, 1, 2].map(c => Math.round(p.position[i * 3 + c] * 1e5)).join(), v = seen.get(k); if (v === undefined) seen.set(k, i); else up[root(i)] = root(v); }
  for (let i = 0; i < p.index.length; i += 3) { up[root(p.index[i])] = root(p.index[i + 1]); up[root(p.index[i + 1])] = root(p.index[i + 2]); }
  for (let i = 0; i < p.index.length; i += 3) { const r = root(p.index[i]), t = out.get(r) ?? []; t.push(p.index[i], p.index[i + 1], p.index[i + 2]); out.set(r, t); }
  return [...out.values()];
}
/** from corner to corner, in metres */
function size(p: XPrim, index: ArrayLike<number>) {
  if (!index.length) return 0; const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < index.length; i++) for (let c = 0; c < 3; c++) { const v = p.position[index[i] * 3 + c]; if (v < lo[c]) lo[c] = v; if (v > hi[c]) hi[c] = v; }
  return Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
}
const SEEN = 0.08, CHEAP = 2000 * 3;
/**
 * The simplifier drops loose pieces whole, and does not mind if that is the blade of a scythe or the head of an axe.
 * Every piece bigger than SEEN that is gone, or shrunk to a crumb, comes back, simplified by itself. The biggest come first:
 * in large meshes, such as hair of hundreds of strands, only as many as cost a quarter of the triangles.
 */
function restore(p: XPrim, idx: Uint32Array, ratio: number, attr: Float32Array, weights: number[]): Uint32Array {
  const all = pieces(p); if (all.length < 2) return idx;
  const of = new Int32Array(p.position.length / 3).fill(-1); all.forEach((t, i) => t.forEach(v => { of[v] = i; }));
  const left: number[][] = all.map(() => []); for (let i = 0; i < idx.length; i += 3) left[of[idx[i]]].push(idx[i], idx[i + 1], idx[i + 2]);
  const lost = all.map((t, i) => ({ t, i, d: size(p, t) })).filter(q => q.d > SEEN && size(p, left[q.i]) < q.d * 0.7).sort((a, b) => b.d - a.d);
  let total = idx.length; const most = p.index.length <= CHEAP ? Infinity : p.index.length * (ratio + 0.25);
  for (const { t, i, d } of lost) {
    let keep = t; for (let r = ratio; r < 1; r *= 1.5) { const own = S.simplifyWithAttributes(Uint32Array.from(t), p.position, 3, attr, 6, weights, null, Math.max(12, Math.floor((t.length * r) / 3) * 3), 0.35)[0]; if (size(p, own) >= d * 0.7) { keep = Array.from(own); break; } } // as few triangles as still show its shape
    if (total + keep.length - left[i].length > most) break; total += keep.length - left[i].length; left[i] = keep;
  }
  return lost.length ? Uint32Array.from(left.flat()) : idx;
}
export function simplify(src: XPrim, ratio: number): XPrim {
  if (ratio >= 0.999 || src.index.length < 60) return src;
  const p = src.flat ? weld(src) : src, target = Math.max(12, Math.floor((src.index.length * ratio) / 3) * 3), nw = p.flat ? 0.02 : 0.4;
  const attr = attributes(p), weights = [nw, nw, nw, 0.12, 0.12, 0.12], idx = restore(p, S.simplifyWithAttributes(p.index, p.position, 3, attr, 6, weights, null, target, 0.35, ['Prune'])[0], ratio, attr, weights);
  if (!idx.length || idx.length >= p.index.length) return src;
  const o = compact(p, idx); if (!p.flat) return o;
  const f = facet({ ...o, id: '', name: '', kind: 'body', material: { kind: 'surface', name: '' } } as any, 16); return { ...o, position: f.position, normal: f.normal, uv: f.uv, skinIndex: f.skinIndex, skinWeight: f.skinWeight, index: f.index, morphs: f.morphs };
}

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
export function simplify(src: XPrim, ratio: number): XPrim {
  if (ratio >= 0.999 || src.index.length < 60) return src;
  const p = src.flat ? weld(src) : src, target = Math.max(12, Math.floor((src.index.length * ratio) / 3) * 3), nw = p.flat ? 0.02 : 0.4;
  const [idx] = S.simplifyWithAttributes(p.index, p.position, 3, attributes(p), 6, [nw, nw, nw, 0.12, 0.12, 0.12], null, target, 0.35, ['Prune']);
  if (!idx.length || idx.length >= p.index.length) return src;
  const o = compact(p, idx); if (!p.flat) return o;
  const f = facet({ ...o, id: '', name: '', kind: 'body', material: { kind: 'surface', name: '' } } as any, 16); return { ...o, position: f.position, normal: f.normal, uv: f.uv, skinIndex: f.skinIndex, skinWeight: f.skinWeight, index: f.index, morphs: f.morphs };
}

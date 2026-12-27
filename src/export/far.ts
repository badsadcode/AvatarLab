/**
 * Levels of detail for people far away: keeps to the number of triangles that was asked for.
 *
 * The ordinary simplifier (lod.ts) may not tear the texture apart, so it stops at every seam, and a dressed low-poly body is mostly seams: asked for a tenth, it
 * leaves a third. Here only the shape counts. Every new triangle then looks for the old one nearest to it and borrows a piece of texture from that,
 * so colours, normal map and material mask still match and no texture has to be baked again. From close by the pattern would look patchy.
 */
import { MeshoptSimplifier as S } from 'meshoptimizer';
import { facet } from '../core/facet';
import type { XPrim } from './model';

type V = [number, number, number];
/** loose pieces smaller than this (metres, corner to corner) may vanish: buttons, buckles, laces. A middle level keeps the eyes, they are what makes a face at ten metres */
const seen = (ratio: number) => (ratio > 0.3 ? 0.03 : 0.12);
/** how far above a layer the next one may lie and still count as covering it */
const NEAR = 0.07;
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V): V => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** shares of the corners a, b, c at the spot of a triangle that is nearest to p (Ericson, Real-Time Collision Detection 5.1.5) */
export function nearest(p: V, a: V, b: V, c: V): V {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap); if (d1 <= 0 && d2 <= 0) return [1, 0, 0];
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp); if (d3 >= 0 && d4 <= d3) return [0, 1, 0];
  const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3 || 1); return [1 - v, v, 0]; }
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp); if (d6 >= 0 && d5 <= d6) return [0, 0, 1];
  const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6 || 1); return [1 - w, 0, w]; }
  const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 >= d3 && d5 >= d6) { const w = (d4 - d3) / (d4 - d3 + d5 - d6 || 1); return [0, 1 - w, w]; }
  const k = va + vb + vc || 1; return [va / k, vb / k, vc / k];
}

/** the old triangles, sorted into boxes so that the ones near a spot are found quickly */
class Shell {
  readonly tri: { v: V; a: V; b: V; c: V; n: V }[] = []; private box = new Map<string, number[]>(); private size: number; private lo: V; private span: number;
  constructor(pos: (i: number) => V, readonly index: ArrayLike<number>, /** corners' numbers in the original mesh */ private src: ArrayLike<number>) {
    const lo: V = [Infinity, Infinity, Infinity], hi: V = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < index.length; i += 3) { const a = pos(index[i]), b = pos(index[i + 1]), c = pos(index[i + 2]); this.tri.push({ v: [this.src[i], this.src[i + 1], this.src[i + 2]], a, b, c, n: unit(cross(sub(b, a), sub(c, a))) }); for (const p of [a, b, c]) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); } }
    this.lo = lo; const wide = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]); this.span = 32; this.size = wide / this.span || 1;
    this.tri.forEach((t, i) => { const at = (k: number, f: (...x: number[]) => number) => Math.floor((f(t.a[k], t.b[k], t.c[k]) - lo[k]) / this.size); for (let x = at(0, Math.min); x <= at(0, Math.max); x++) for (let y = at(1, Math.min); y <= at(1, Math.max); y++) for (let z = at(2, Math.min); z <= at(2, Math.max); z++) { const key = `${x},${y},${z}`, l = this.box.get(key); if (l) l.push(i); else this.box.set(key, [i]); } });
  }
  /** the triangle nearest to p that looks the same way as n; one that faces elsewhere has to be much nearer */
  find(p: V, n: V) {
    const c = p.map((x, k) => Math.floor((x - this.lo[k]) / this.size)); let best = 0, low = Infinity; const seen = new Set<number>();
    for (let r = 0; r <= this.span + 1 && (low === Infinity || (r - 1) * this.size < low); r++) for (let x = -r; x <= r; x++) for (let y = -r; y <= r; y++) for (let z = -r; z <= r; z++) {
      if (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) !== r) continue;
      for (const i of this.box.get(`${c[0] + x},${c[1] + y},${c[2] + z}`) ?? []) { if (seen.has(i)) continue; seen.add(i); const t = this.tri[i], w = nearest(p, t.a, t.b, t.c), q = [0, 1, 2].map(k => t.a[k] * w[0] + t.b[k] * w[1] + t.c[k] * w[2]) as V, d = Math.hypot(...sub(p, q)) + 0.03 * (1 - dot(n, t.n)); if (d < low) { low = d; best = i; } }
    }
    return this.tri[best];
  }
  /** is there another layer close above this triangle, all over it? Then it is a shirt under a coat, or a scalp under hair */
  covered(i: number) {
    const t = this.tri[i], mid = [0, 1, 2].map(k => (t.a[k] + t.b[k] + t.c[k]) / 3) as V, over = (o: V) => {
      const end = o.map((x, k) => x + t.n[k] * NEAR), cell = (x: number, k: number) => Math.floor((x - this.lo[k]) / this.size), r = [0, 1, 2].map(k => [cell(Math.min(o[k], end[k]), k), cell(Math.max(o[k], end[k]), k)]), seen = new Set<number>([i]);
      for (let x = r[0][0]; x <= r[0][1]; x++) for (let y = r[1][0]; y <= r[1][1]; y++) for (let z = r[2][0]; z <= r[2][1]; z++) for (const j of this.box.get(`${x},${y},${z}`) ?? []) {
        if (seen.has(j)) continue; seen.add(j); const q = this.tri[j], away = dot(q.n, t.n); if (away < 0.25) continue; // Möller-Trumbore, only layers that face the same way
        const e1 = sub(q.b, q.a), e2 = sub(q.c, q.a), h = cross(t.n, e2), d = dot(e1, h); if (Math.abs(d) < 1e-12) continue; const s = sub(o, q.a), u = dot(s, h) / d; if (u < 0 || u > 1) continue; const w = cross(s, e1), v = dot(t.n, w) / d; if (v < 0 || u + v > 1) continue; const far = dot(e2, w) / d; if (far > 2e-4 && far < NEAR) return true;
      }
      return false;
    };
    return over(mid) && [t.a, t.b, t.c].every(c => over(c.map((x, k) => x + (mid[k] - x) * 0.2) as V));
  }
}

export function simplifyFar(p: XPrim, ratio: number): XPrim {
  const n = p.position.length / 3, tris = p.index.length / 3, want = Math.max(4, Math.floor(tris * ratio)); if (tris <= 12 || want >= tris) return p;
  const pos = (i: number): V => [p.position[i * 3], p.position[i * 3 + 1], p.position[i * 3 + 2]];
  // one vertex per place, whatever its texture and normal. Its first copy stands for all of them
  const first = new Map<string, number>(), at = Uint32Array.from({ length: n }, (_, i) => { const k = pos(i).map(x => Math.round(x * 1e4)).join(), v = first.get(k); if (v !== undefined) return v; first.set(k, i); return i; });
  // cloth that shows its inside has every triangle twice, the second one turned over. Only the outside is simplified, the inside follows it
  const ways = new Map<string, number>(), front: number[] = [], src: number[] = [], two = new Set<number>(), key = (a: number, b: number, c: number) => (a < b && a < c ? `${a},${b},${c}` : b < c ? `${b},${c},${a}` : `${c},${a},${b}`);
  for (let i = 0; i < p.index.length; i += 3) { const [a, b, c] = [at[p.index[i]], at[p.index[i + 1]], at[p.index[i + 2]]]; if (a === b || b === c || c === a) continue; const other = ways.get(key(a, c, b)); if (other !== undefined) { two.add(other); continue; } if (ways.has(key(a, b, c))) continue; ways.set(key(a, b, c), front.length / 3); front.push(a, b, c); src.push(p.index[i], p.index[i + 1], p.index[i + 2]); }
  const share = front.length / 3 / (front.length / 3 + two.size), aim = Math.max(4, Math.floor(want * share)), all = new Shell(pos, front, src);
  // what nobody can see would only poke through once the layers above have become coarse
  const shown = all.tri.flatMap((_, i) => (all.covered(i) ? [] : [i])), corners = (l: ArrayLike<number>) => shown.flatMap(i => [l[i * 3], l[i * 3 + 1], l[i * 3 + 2]]), idx = Uint32Array.from(corners(front)), shell = new Shell(pos, idx, corners(src)), number = new Map(shell.tri.map((t, i) => [t, shown[i]]));

  /**
   * One loose piece on its own. The simplifier only gets the corners in use: copies of a spot that nothing points at would look like texture seams to it, and it leaves those alone.
   * Never with `Prune`: that drops a piece whole, be it the head, as soon as this counts as a small enough mistake
   */
  const thin = (t: Uint32Array, goal: number): Uint32Array => {
    const used = [...new Set(t)], of = new Map(used.map((v, i) => [v, i])), P = new Float32Array(used.length * 3), attr = new Float32Array(used.length * 3);
    // a cheap fingerprint of the skinning keeps the loops that make joints bend
    used.forEach((v, i) => { for (let c = 0; c < 3; c++) { P[i * 3 + c] = p.position[v * 3 + c]; for (let k = 0; k < 4; k++) attr[i * 3 + c] += p.skinWeight[v * 4 + k] * Math.sin(p.skinIndex[v * 4 + k] * (12.9 + c * 31.7) + c); } });
    return S.simplifyWithAttributes(t.map(v => of.get(v)!), P, 3, attr, 3, [0.08, 0.08, 0.08], null, Math.max(4, goal) * 3, 1)[0].map(i => used[i]);
  };

  // ---- loose pieces are shared out by size, so that a blade or a hat survives and buttons go first
  const up = Uint32Array.from({ length: n }, (_, i) => i), root = (i: number) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }; for (let i = 0; i < idx.length; i += 3) { up[root(idx[i])] = root(idx[i + 1]); up[root(idx[i + 1])] = root(idx[i + 2]); }
  const pieces = new Map<number, number[]>(); for (let i = 0; i < idx.length; i += 3) { const r = root(idx[i]), l = pieces.get(r); if (l) l.push(idx[i], idx[i + 1], idx[i + 2]); else pieces.set(r, [idx[i], idx[i + 1], idx[i + 2]]); }
  const wide = (t: ArrayLike<number>) => { const lo: V = [Infinity, Infinity, Infinity], hi: V = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < t.length; i++) { const q = pos(t[i]); for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], q[k]); hi[k] = Math.max(hi[k], q[k]); } } return t.length ? Math.hypot(...sub(hi, lo)) : 0; };
  const area = (t: ArrayLike<number>) => { let s = 0; for (let i = 0; i < t.length; i += 3) { const a = pos(t[i]); s += Math.hypot(...cross(sub(pos(t[i + 1]), a), sub(pos(t[i + 2]), a))) / 2; } return s; };
  const list = [...pieces.values()].map(t => ({ t: Uint32Array.from(t), d: wide(t), w: Math.sqrt(area(t)) * Math.sqrt(t.length) })).sort((a, b) => b.d - a.d), big = list.filter((q, i) => i === 0 || q.d > seen(ratio));
  const out: number[] = []; let left = aim;
  // in a middle level small simple pieces stay whole, up to a quarter of the budget: an eye is a few plates, and nothing is left to look at once they are thinned
  const whole = new Set<(typeof big)[number]>(); if (ratio > 0.3) for (const q of big) if (q.d < 0.12 && q.t.length <= 24 * 3 && aim - left + q.t.length / 3 <= aim / 4) { whole.add(q); out.push(...q.t); left -= q.t.length / 3; }
  let weight = big.reduce((s, q) => s + (whole.has(q) ? 0 : q.w), 0) || 1;
  for (const q of big) { if (whole.has(q)) continue; if (left < 4) break; const goal = Math.max(4, Math.round((left * q.w) / weight)), k = q.t.length / 3 <= goal ? q.t : thin(q.t, goal); weight = Math.max(1e-9, weight - q.w); if (!k.length || (out.length && k.length / 3 > left)) continue; out.push(...k); left -= k.length / 3; }

  // ---- write it down: three corners of its own for every triangle, equal ones are joined again
  const keep = { v: [] as number[], uv: [] as number[], nor: [] as number[], index: [] as number[] }, same = new Map<string, number>();
  const corner = (v: number, u: number[], m: V) => { const k = [v, ...u.map(x => Math.round(x * 1e5)), ...m.map(x => Math.round(x * 50))].join(); let o = same.get(k); if (o === undefined) { same.set(k, (o = keep.v.length)); keep.v.push(v); keep.uv.push(...u); keep.nor.push(...m); } return o; };
  for (let i = 0; i < out.length; i += 3) {
    const c = [out[i], out[i + 1], out[i + 2]], P = c.map(pos), face = unit(cross(sub(P[1], P[0]), sub(P[2], P[0]))), t = shell.find([0, 1, 2].map(k => (P[0][k] + P[1][k] + P[2][k]) / 3) as V, face);
    const made = c.map((v, k) => { const w = nearest(P[k], t.a, t.b, t.c), mix = (a: ArrayLike<number>, size: number) => Array.from({ length: size }, (_, x) => a[t.v[0] * size + x] * w[0] + a[t.v[1] * size + x] * w[1] + a[t.v[2] * size + x] * w[2]); return { v, uv: mix(p.uv, 2), n: unit(mix(p.normal, 3) as V) }; });
    keep.index.push(...made.map(m => corner(m.v, m.uv, m.n))); if (two.has(number.get(t)!)) keep.index.push(...[made[0], made[2], made[1]].map(m => corner(m.v, m.uv, m.n.map(x => -x) as V)));
  }
  const take = <T extends Float32Array | Uint8Array>(a: T, k: number): T => { const o = new (a.constructor as new (l: number) => T)(keep.v.length * k); keep.v.forEach((v, i) => { for (let c = 0; c < k; c++) o[i * k + c] = a[v * k + c]; }); return o; };
  const o: XPrim = { ...p, position: take(p.position, 3), normal: Float32Array.from(keep.nor), uv: Float32Array.from(keep.uv), skinIndex: take(p.skinIndex, 4), skinWeight: take(p.skinWeight, 4), index: Uint32Array.from(keep.index), morphs: p.morphs?.map(m => ({ name: m.name, position: take(m.position, 3) })) };
  if (!p.flat) return o; const f = facet({ ...o, id: '', name: '', kind: 'body', material: { kind: 'surface', name: '' } } as any, 16); return { ...o, position: f.position, normal: f.normal, uv: f.uv, skinIndex: f.skinIndex, skinWeight: f.skinWeight, index: f.index, morphs: f.morphs };
}

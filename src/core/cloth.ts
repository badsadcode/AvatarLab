/**
 * Clothing engine. A cloth shell is the body surface clipped by scalar fields (hem, neckline, sleeve ...).
 * Vertices are stored as sparse combinations of body vertices, so position, weights and blend shapes all follow the body.
 */
import { Vector3 } from 'three';
import type { AnyHuman } from './base';
import type { BodyState } from './body';
import type { Part, PartKind, PartMaterial } from './types';
import { normalizeAll, triNormals } from './body';
import { noise3 } from './rng';

export type Field = (i: number) => number; // > 0 keeps the vertex
export interface ClothTopo {
  ng: number;                       // geometric vertices
  src: Uint16Array; w: Float32Array; // 4 per geo vert
  geo: Uint32Array; uv: Float32Array; // per render vert
  tris: Uint32Array;                // render vert triangles
  nOff: Uint32Array; nIdx: Uint32Array; // adjacency (CSR)
  loops: number[][];                // ordered boundary loops (geo ids)
  boundary: Uint8Array;
  base: Float32Array;               // neutral position (dm)
  armT: Float32Array; legT: Float32Array;
  covered: Uint8Array;              // body source verts fully hidden by this shell
  si: Uint8Array; sw: Float32Array;
  pure: Int32Array;
}
let uvMetre = 0; // metres per body UV unit
export function bodyUvScale(h: AnyHuman) {
  if (h.kind === 'block') return 1; if (uvMetre) return uvMetre; const { src, uv, quads } = h.mesh.body, p = h.base; let a3 = 0, a2 = 0;
  for (let i = 0; i < quads.length; i += 4) { const q = [0, 1, 2, 3].map(k => quads[i + k]), g = q.map(k => src[k] * 3), d = (a: number, b: number) => [0, 1, 2].map(k => (p[b + k] - p[a + k]) * 0.1);
    const u = d(g[0], g[2]), v = d(g[1], g[3]); a3 += 0.5 * Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]);
    a2 += 0.5 * Math.abs((uv[q[2] * 2] - uv[q[0] * 2]) * (uv[q[3] * 2 + 1] - uv[q[1] * 2 + 1]) - (uv[q[2] * 2 + 1] - uv[q[0] * 2 + 1]) * (uv[q[3] * 2] - uv[q[1] * 2])); }
  return (uvMetre = Math.sqrt(a3 / a2));
}
export function cutCloth(h: AnyHuman, conds: Field[]): ClothTopo {
  const { src, uv, quads } = h.mesh.cloth, nc = conds.length, n = h.bodyVerts;
  const F = conds.map(c => { const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = c(i); return a; });
  // Low-poly cloth: pull cuts that run close to an existing edge loop onto that loop. Clean borders, no sliver triangles.
  if (h.kind === 'block') for (const f of F) { const near = new Map<number, boolean>(); for (let i = 0; i < quads.length; i += 4) for (let c = 0; c < 4; c++) { const a = src[quads[i + c]], b = src[quads[i + ((c + 1) % 4)]]; if (f[a] * f[b] >= 0) continue; const t = f[a] / (f[a] - f[b]); if (t < 0.3) near.set(a, true); else if (t > 0.7) near.set(b, true); } for (const v of near.keys()) f[v] = 0; }
  interface G { s: number[]; w: number[]; f: number[] }
  const geos: G[] = [], gOf = new Int32Array(n).fill(-1), rv: { g: number; u: number; v: number }[] = [], rOf = new Int32Array(src.length).fill(-1);
  const getR = (r: number) => { if (rOf[r] >= 0) return rOf[r]; const s = src[r]; if (gOf[s] < 0) { gOf[s] = geos.length; geos.push({ s: [s], w: [1], f: F.map(a => a[s]) }); } rOf[r] = rv.length; rv.push({ g: gOf[s], u: uv[r * 2], v: uv[r * 2 + 1] }); return rOf[r]; };
  const gc = new Map<string, number>(), rc = new Map<string, number>();
  const cutE = (a: number, b: number, k: number) => { const A = rv[a], B = rv[b]; if (a > b) return cutE2(b, a, k); return cutE2(a, b, k); void A; void B; };
  const cutE2 = (a: number, b: number, k: number): number => { const key = `${a}_${b}_${k}`; const e = rc.get(key); if (e !== undefined) return e; const A = rv[a], B = rv[b], ga = geos[A.g], gb = geos[B.g];
    let t = ga.f[k] / (ga.f[k] - gb.f[k]); t = Math.max(0.02, Math.min(0.98, t));
    const lo = Math.min(A.g, B.g), hi = Math.max(A.g, B.g), gk = `${lo}_${hi}_${k}`; let g = gc.get(gk);
    if (g === undefined) { const m = new Map<number, number>(); ga.s.forEach((s, i) => m.set(s, (m.get(s) || 0) + ga.w[i] * (1 - t))); gb.s.forEach((s, i) => m.set(s, (m.get(s) || 0) + gb.w[i] * t));
      let l = [...m].sort((x, y) => y[1] - x[1]).slice(0, 4); const sw = l.reduce((x, y) => x + y[1], 0); g = geos.length; geos.push({ s: l.map(x => x[0]), w: l.map(x => x[1] / sw), f: ga.f.map((x, i) => (i === k ? 0 : x + (gb.f[i] - x) * t)) }); gc.set(gk, g); }
    const r = rv.length; rv.push({ g, u: A.u + (B.u - A.u) * t, v: A.v + (B.v - A.v) * t }); rc.set(key, r); return r; };
  const tris: number[] = [];
  for (let i = 0; i < quads.length; i += 4) {
    let ok = true; for (let k = 0; k < nc && ok; k++) { let any = false; for (let c = 0; c < 4; c++) if (F[k][src[quads[i + c]]] > 0) any = true; ok = any; }
    if (!ok) continue;
    let poly = [0, 1, 2, 3].map(c => getR(quads[i + c]));
    for (let k = 0; k < nc && poly.length; k++) { const out: number[] = [];
      for (let c = 0; c < poly.length; c++) { const a = poly[c], b = poly[(c + 1) % poly.length], fa = geos[rv[a].g].f[k], fb = geos[rv[b].g].f[k]; if (fa >= 0) out.push(a); if ((fa > 0 && fb < 0) || (fa < 0 && fb > 0)) out.push(cutE(a, b, k)); } poly = out; }
    if (poly.length === 4) { tris.push(poly[0], poly[1], poly[2], poly[0], poly[2], poly[3]); } else for (let c = 1; c + 1 < poly.length; c++) tris.push(poly[0], poly[c], poly[c + 1]);
  }
  // compact: drop unused verts, tiny triangles
  const rMap = new Int32Array(rv.length).fill(-1), gMap = new Int32Array(geos.length).fill(-1), R: number[] = [], Gs: number[] = [], T: number[] = [];
  for (let i = 0; i < tris.length; i += 3) { const g = [0, 1, 2].map(k => rv[tris[i + k]].g); if (g[0] === g[1] || g[1] === g[2] || g[0] === g[2]) continue; for (let k = 0; k < 3; k++) { const r = tris[i + k]; if (rMap[r] < 0) { rMap[r] = R.length; R.push(r); if (gMap[rv[r].g] < 0) { gMap[rv[r].g] = Gs.length; Gs.push(rv[r].g); } } T.push(rMap[r]); } }
  const ng = Gs.length, S = new Uint16Array(ng * 4), Wt = new Float32Array(ng * 4), base = new Float32Array(ng * 3), armT = new Float32Array(ng), legT = new Float32Array(ng), si = new Uint8Array(ng * 4), sw = new Float32Array(ng * 4), pure = new Int32Array(ng).fill(-1);
  Gs.forEach((g, i) => { const G = geos[g]; if (G.s.length === 1) pure[i] = G.s[0]; const bw = new Map<number, number>(); G.s.forEach((s, k) => { S[i * 4 + k] = s; Wt[i * 4 + k] = G.w[k]; for (let c = 0; c < 3; c++) base[i * 3 + c] += h.base[s * 3 + c] * G.w[k]; armT[i] += h.fields.armT[s] * G.w[k]; legT[i] += h.fields.legT[s] * G.w[k]; for (let q = 0; q < 4; q++) { const w = h.skinWeight[s * 4 + q]; if (w) bw.set(h.skinIndex[s * 4 + q], (bw.get(h.skinIndex[s * 4 + q]) || 0) + w * G.w[k]); } });
    const l = [...bw].sort((a, b) => b[1] - a[1]).slice(0, 4), t = l.reduce((a, b) => a + b[1], 0); l.forEach((x, k) => { si[i * 4 + k] = x[0]; sw[i * 4 + k] = x[1] / t; }); });
  const geo = new Uint32Array(R.length), UV = new Float32Array(R.length * 2), k = bodyUvScale(h); R.forEach((r, i) => { geo[i] = gMap[rv[r].g]; UV[i * 2] = rv[r].u * k; UV[i * 2 + 1] = rv[r].v * k; });
  // adjacency + boundary loops
  const nb: Set<number>[] = Array.from({ length: ng }, () => new Set()), dir = new Map<number, number>();
  for (let i = 0; i < T.length; i += 3) for (let e = 0; e < 3; e++) { const a = geo[T[i + e]], b = geo[T[i + (e + 1) % 3]]; nb[a].add(b); nb[b].add(a); dir.set(a * 65536 + b, 1); }
  const next = new Map<number, number[]>(); const boundary = new Uint8Array(ng);
  for (const key of dir.keys()) { const a = Math.floor(key / 65536), b = key % 65536; if (!dir.has(b * 65536 + a)) { (next.get(a) ?? next.set(a, []).get(a)!).push(b); boundary[a] = boundary[b] = 1; } }
  const loops: number[][] = [];
  for (const s of [...next.keys()]) { while (next.get(s)?.length) { const L = [s]; let c = next.get(s)!.pop()!, guard = 0; while (c !== s && guard++ < 5000) { L.push(c); const q = next.get(c); if (!q?.length) break; c = q.pop()!; } if (L.length > 3) loops.push(L); } }
  const nOff = new Uint32Array(ng + 1); nb.forEach((s, i) => (nOff[i + 1] = nOff[i] + s.size)); const nIdx = new Uint32Array(nOff[ng]); nb.forEach((s, i) => { let o = nOff[i]; for (const x of s) nIdx[o++] = x; });
  const covered = new Uint8Array(n); for (let i = 0; i < ng; i++) if (pure[i] >= 0 && !boundary[i]) { let ok = 1; for (let o = nOff[i]; o < nOff[i + 1]; o++) if (boundary[nIdx[o]]) ok = 0; covered[pure[i]] = h.kind === 'block' ? 1 : ok; }
  return { ng, src: S, w: Wt, geo, uv: UV, tris: new Uint32Array(T), nOff, nIdx, loops, boundary, base, armT, legT, covered, si, sw, pure };
}

export interface ShellSpec {
  offset: number | ((i: number, t: ClothTopo) => number);  // metres from skin
  min?: number;            // guaranteed clearance from skin
  smooth?: number;         // laplacian iterations: higher = stiffer, bridges over anatomy
  wrinkle?: number;        // fold depth in metres
  closed?: boolean;        // buttoned up over whatever is below, shirt collars included
  hem?: number;            // rim thickness in metres
  shape?: (p: Vector3, i: number, t: ClothTopo) => void; // final tweak
  /** optional extruded trim per loop: rows of [outwards, away from cloth] in metres. return undefined for a plain hem */
  trim?: (loop: number[], t: ClothTopo) => [number, number][] | undefined;
}
/** Low-poly shells can fold over themselves in tight creases (armpits). Average the offending vertices until every facet faces the way the skin does. */
function untangle(P: Float32Array, B: Float32Array, t: ClothTopo) {
  const n = new Vector3(), m = new Vector3(), a = new Vector3(), b = new Vector3(), c = new Vector3(), nor = (A: Float32Array, i: number, o: Vector3) => { a.fromArray(A, t.geo[t.tris[i]] * 3); b.fromArray(A, t.geo[t.tris[i + 1]] * 3).sub(a); c.fromArray(A, t.geo[t.tris[i + 2]] * 3).sub(a); return o.crossVectors(b, c).normalize(); };
  for (let k = 0; k < 14; k++) { const bad = new Set<number>(); for (let i = 0; i < t.tris.length; i += 3) if (nor(P, i, n).dot(nor(B, i, m)) < 0.35) for (let q = 0; q < 3; q++) bad.add(t.geo[t.tris[i + q]]); if (!bad.size) return;
    const Q = P.slice(); for (const i of bad) { if (t.boundary[i]) continue; const s = [0, 0, 0]; let w = 0; for (let o = t.nOff[i]; o < t.nOff[i + 1]; o++, w++) for (let x = 0; x < 3; x++) s[x] += P[t.nIdx[o] * 3 + x]; if (w) for (let x = 0; x < 3; x++) Q[i * 3 + x] += (s[x] / w - Q[i * 3 + x]) * 0.5; } P.set(Q); }
}
/** A neckline or hem cutting one big flat body facet leaves a quad, and its diagonal may fold inwards over that facet so that skin shows through. Turn such diagonals so the cloth always folds outwards. */
function foldOutwards(P: Float32Array, B: Float32Array, t: ClothTopo): Uint32Array {
  const T = t.tris.slice(), edge = new Map<number, number>(), v = (A: Float32Array, r: number) => new Vector3().fromArray(A, t.geo[r] * 3), nor = (A: Float32Array, a: number, b: number, c: number) => { const o = v(A, a); return v(A, b).sub(o).cross(v(A, c).sub(o)); };
  for (let i = 0; i < T.length; i += 3) for (let e = 0; e < 3; e++) edge.set(T[i + e] * 65536 + T[i + (e + 1) % 3], i + e);
  const done = new Uint8Array(T.length / 3);
  for (let i = 0; i < T.length; i += 3) for (let e = 0; e < 3 && !done[i / 3]; e++) {
    const a = T[i + e], b = T[i + (e + 1) % 3], c = T[i + (e + 2) % 3], k = edge.get(b * 65536 + a); if (k === undefined) continue; const j = k - (k % 3); if (done[j / 3]) continue; const d = T[j + ((k % 3) + 2) % 3];
    const n = nor(B, a, b, c), m = nor(B, b, a, d), l = n.length(); if (l < 1e-12 || n.dot(m) < 0.9999 * l * m.length()) continue; // not one body facet
    const p = nor(P, a, b, c).normalize(); if (v(P, d).sub(v(P, a)).dot(p) < 1e-5) continue; // already folds outwards
    if ([B, P].some(A => nor(A, a, d, c).dot(n) <= 0 || nor(A, d, b, c).dot(n) <= 0)) continue; // no other diagonal
    T.set([a, d, c], i); T.set([d, b, c], j); done[i / 3] = done[j / 3] = 1;
  }
  return T;
}
/** Cloth surface that the next layer has to clear; `collar` = hems and folded collars, which only a closed coat covers. */
export interface Layer { pos: Float32Array; tris: Uint32Array; collar?: boolean }
/** Big facets of two layers can cross even when all their corners are in the right order, for instance when a jacket and the shirt below it split the same quad along different diagonals. Move the outer layer away wherever the inner one pokes through. */
function clearLayers(P: Float32Array, geo: Uint32Array, tris: Uint32Array, layers: Layer[], gap: number, reach: number) {
  const S: number[] = [], a = new Vector3(), b = new Vector3(), c = new Vector3(), n = new Vector3(), e = new Vector3(), g = new Vector3(), q = new Vector3();
  for (const L of layers) for (let i = 0; i < L.tris.length; i += 3) { a.fromArray(L.pos, L.tris[i] * 3); b.fromArray(L.pos, L.tris[i + 1] * 3); c.fromArray(L.pos, L.tris[i + 2] * 3); n.copy(b).sub(a).cross(e.copy(c).sub(a)).normalize();
    for (let u = 0; u <= 4; u++) for (let v = 0; u + v <= 4; v++) S.push((a.x * u + b.x * v + c.x * (4 - u - v)) / 4, (a.y * u + b.y * v + c.y * (4 - u - v)) / 4, (a.z * u + b.z * v + c.z * (4 - u - v)) / 4, n.x, n.y, n.z); }
  for (let pass = 0; pass < 4; pass++) { let moved = false;
    for (let i = 0; i < tris.length; i += 3) { const I = [0, 1, 2].map(k => geo[tris[i + k]] * 3); a.fromArray(P, I[0]); b.fromArray(P, I[1]).sub(a); c.fromArray(P, I[2]).sub(a); n.crossVectors(b, c); const A = n.length(); if (A < 1e-10) continue; n.divideScalar(A);
      const lo = [0, 1, 2].map(k => Math.min(P[I[0] + k], P[I[1] + k], P[I[2] + k]) - reach), hi = [0, 1, 2].map(k => Math.max(P[I[0] + k], P[I[1] + k], P[I[2] + k]) + reach); let most = 0; const w = [0, 0, 0];
      for (let s = 0; s < S.length; s += 6) { if (S[s] < lo[0] || S[s] > hi[0] || S[s + 1] < lo[1] || S[s + 1] > hi[1] || S[s + 2] < lo[2] || S[s + 2] > hi[2] || S[s + 3] * n.x + S[s + 4] * n.y + S[s + 5] * n.z < 0.4) continue;
        q.set(S[s], S[s + 1], S[s + 2]).sub(a); const d = q.dot(n) + gap; if (d <= most || d > reach) continue; const v = g.crossVectors(q, c).dot(n) / A, t = g.crossVectors(b, q).dot(n) / A; if (v < 0 || t < 0 || v + t > 1) continue; most = d; w[0] = 1 - v - t; w[1] = v; w[2] = t; }
      if (!most) continue; moved = true; const k = most / (w[0] ** 2 + w[1] ** 2 + w[2] ** 2); for (let x = 0; x < 3; x++) { const m = Math.min(k * w[x], most * 1.5); P[I[x]] += n.x * m; P[I[x] + 1] += n.y * m; P[I[x] + 2] += n.z * m; } }
    if (!moved) return; }
}
export function shellPart(b: BodyState, t: ClothTopo, s: ShellSpec, id: string, name: string, material: PartMaterial, kind: PartKind = 'garment', layers?: { worn: Layer[]; clear: boolean }): Part {
  const { ng } = t, P = new Float32Array(ng * 3), B = new Float32Array(ng * 3), N = new Float32Array(ng * 3), H = b.height / 1.75;
  const thick = b.human.kind === 'block' ? 0.0045 : 0; // big flat facets need more clearance than skin does
  const off = new Float32Array(ng), min = (s.min ?? 0.002) * H;
  for (let i = 0; i < ng; i++) for (let k = 0; k < 4; k++) { const w = t.w[i * 4 + k]; if (!w) continue; const v = t.src[i * 4 + k] * 3; for (let c = 0; c < 3; c++) { B[i * 3 + c] += b.pos[v + c] * w; N[i * 3 + c] += b.nrm[v + c] * w; } }
  normalizeAll(N);
  // Low-poly creases (armpit, crotch, thumb web): neighbours sit in front of the vertex, so a full offset would fold the cloth through itself.
  const crease = new Float32Array(ng); if (thick) for (let i = 0; i < ng; i++) { let d = 0, l = 0, m = 0; for (let o = t.nOff[i]; o < t.nOff[i + 1]; o++) { const j = t.nIdx[o]; let e = 0, q = 0; for (let c = 0; c < 3; c++) { const x = B[j * 3 + c] - B[i * 3 + c]; e += x * N[i * 3 + c]; q += x * x; } q = Math.sqrt(q); d += e; l += q; m = Math.max(m, e / (q || 1)); } crease[i] = Math.min(1, Math.max(0, (d / (l || 1)) * 3.2, (m - 0.45) * 1.6)); }
  for (let i = 0; i < ng; i++) { off[i] = ((typeof s.offset === 'number' ? s.offset : s.offset(i, t)) + thick) * H * (1 - 0.6 * crease[i]); for (let c = 0; c < 3; c++) P[i * 3 + c] = B[i * 3 + c] + N[i * 3 + c] * off[i]; }
  const digit = (i: number) => thick > 0 && (t.armT[i] > 1.9 || t.legT[i] > 1.9); // four-sided fingers have no spare volume to smooth away
  const relax = (it: number, lam: number) => { const Q = new Float32Array(P.length); for (let k = 0; k < it; k++) { for (let i = 0; i < ng; i++) { let x = 0, y = 0, z = 0, c = 0; for (let o = t.nOff[i]; o < t.nOff[i + 1]; o++) { const j = t.nIdx[o]; if (t.boundary[i] && !t.boundary[j]) continue; x += P[j * 3]; y += P[j * 3 + 1]; z += P[j * 3 + 2]; c++; } if (!c || digit(i) || crease[i] > 0.3) { Q.set(P.subarray(i * 3, i * 3 + 3), i * 3); continue; } Q[i * 3] = P[i * 3] + (x / c - P[i * 3]) * lam; Q[i * 3 + 1] = P[i * 3 + 1] + (y / c - P[i * 3 + 1]) * lam; Q[i * 3 + 2] = P[i * 3 + 2] + (z / c - P[i * 3 + 2]) * lam; } P.set(Q); } };
  const push = (k = 1) => { for (let i = 0; i < ng; i++) { const o = i * 3, d = (P[o] - B[o]) * N[o] + (P[o + 1] - B[o + 1]) * N[o + 1] + (P[o + 2] - B[o + 2]) * N[o + 2], m = Math.max(min, off[i] * k); if (d < m) { const e = m - d; P[o] += N[o] * e; P[o + 1] += N[o + 1] * e; P[o + 2] += N[o + 2] * e; } } };
  const it = b.human.kind === 'block' ? Math.min(3, Math.round((s.smooth ?? 6) * 0.12)) : s.smooth ?? 6; if (it) { relax(it, 0.5); push(0.75); relax(2, 0.35); push(0.6); }
  // Smoothing slides the tip of a V-neck up along the edge; on big facets the cloth below it would then sink under the skin. Keep edge points over their own spot.
  if (thick) for (let i = 0; i < ng; i++) if (t.boundary[i]) { const o = i * 3, d = [0, 1, 2].map(c => P[o + c] - B[o + c]), h = d[0] * N[o] + d[1] * N[o + 1] + d[2] * N[o + 2], q = d.map((x, c) => x - N[o + c] * h), l = Math.hypot(...q), k = l > 0.008 * H ? (0.008 * H) / l : 1; for (let c = 0; c < 3; c++) P[o + c] = B[o + c] + N[o + c] * h + q[c] * k; }
  if (!thick) { // fabric spans the bust instead of shrink-wrapping it
    const ch: number[] = []; for (let i = 0; i < ng; i++) { const x = Math.abs(t.base[i * 3]), y = t.base[i * 3 + 1]; if (!t.boundary[i] && y > 3.1 && y < 4.9 && x < 1.75 && t.base[i * 3 + 2] > 0.35 && t.armT[i] < 0.1) ch.push(i); }
    for (let k = 0; k < 42; k++) { const Q = new Float32Array(ch.length * 3); ch.forEach((i, q) => { let c = 0; for (let o = t.nOff[i]; o < t.nOff[i + 1]; o++, c++) for (let a = 0; a < 3; a++) Q[q * 3 + a] += P[t.nIdx[o] * 3 + a]; for (let a = 0; a < 3; a++) Q[q * 3 + a] = P[i * 3 + a] * 0.45 + (Q[q * 3 + a] / c) * 0.55; }); ch.forEach((i, q) => { for (let a = 0; a < 3; a++) P[i * 3 + a] = Q[q * 3 + a]; }); }
    for (const i of ch) { const o = i * 3, d = (P[o] - B[o]) * N[o] + (P[o + 1] - B[o + 1]) * N[o + 1] + (P[o + 2] - B[o + 2]) * N[o + 2], e = off[i] * 0.55 - d; if (e > 0) for (let a = 0; a < 3; a++) P[o + a] += N[o + a] * Math.min(e, 0.004 * H); }
  }
  if (s.wrinkle || s.shape) { const v = new Vector3(); for (let i = 0; i < ng; i++) { const o = i * 3;
    if (s.wrinkle) { const x = t.base[o], y = t.base[o + 1], z = t.base[o + 2], a = t.armT[i], l = t.legT[i];
      const joint = Math.max(Math.exp(-(((a - 1) / 0.28) ** 2)), l > 0 ? Math.exp(-(((l - 1) / 0.2) ** 2)) : 0, l > 0 ? Math.exp(-(((l - 1.9) / 0.18) ** 2)) : 0, Math.exp(-(((y - 1.2) / 0.7) ** 2)) * 0.6);
      const w = (1 - Math.abs(noise3(x * 0.9 + 7, y * 2.6 + x * 0.8, z * 0.9))) ** 2 * (0.35 + joint) + noise3(x * 1.4, y * 0.6, z * 1.4 + 9) * 0.4; const e = w * s.wrinkle * H * 0.8; for (let c = 0; c < 3; c++) P[o + c] += N[o + c] * e; }
    if (s.shape) { v.set(P[o], P[o + 1], P[o + 2]); s.shape(v, i, t); P[o] = v.x; P[o + 1] = v.y; P[o + 2] = v.z; } } }
  if (thick) untangle(P, B, t);
  const tris = thick ? foldOutwards(P, B, t) : t.tris;
  if (thick && layers?.clear) clearLayers(P, t.geo, tris, layers.worn.filter(l => s.closed || !l.collar), 0.002 * H, 0.02 * H);
  if (thick && layers) { const pos = new Float32Array(t.geo.length * 3); t.geo.forEach((g, i) => pos.set(P.subarray(g * 3, g * 3 + 3), i * 3)); layers.worn.push({ pos, tris }); }
  // render vertices
  const nr = t.geo.length, pos: number[] = new Array(nr * 3), uv: number[] = Array.from(t.uv), si: number[] = new Array(nr * 4), sw: number[] = new Array(nr * 4), idx: number[] = Array.from(tris), nrm: number[] = new Array(nr * 3);
  const gIdx = new Uint32Array(tris.length); for (let i = 0; i < gIdx.length; i++) gIdx[i] = t.geo[tris[i]]; const GN = triNormals(P, gIdx);
  for (let r = 0; r < nr; r++) { const g = t.geo[r]; for (let c = 0; c < 3; c++) { pos[r * 3 + c] = P[g * 3 + c]; nrm[r * 3 + c] = GN[g * 3 + c]; } for (let c = 0; c < 4; c++) { si[r * 4 + c] = t.si[g * 4 + c]; sw[r * 4 + c] = t.sw[g * 4 + c]; } }
  const hem = (s.hem ?? 0.0025) * H, V = (a: Float32Array, i: number) => new Vector3(a[i * 3], a[i * 3 + 1], a[i * 3 + 2]);
  for (const L of t.loops) {
    const n = L.length, rows: [number, number][] = s.trim?.(L, t)?.map(r => [r[0] * H, r[1] * H] as [number, number]) ?? [[0, 0], [-hem, 0], [-hem, -0.012 * H]];
    const p = L.map(i => V(P, i)), nn = L.map(i => V(GN, i));
    let al = p.map((q, i) => { const g = L[i], tan = p[(i + 1) % n].clone().sub(p[(i + n - 1) % n]).normalize(); const m = new Vector3(); let c = 0; for (let o = t.nOff[g]; o < t.nOff[g + 1]; o++) if (!t.boundary[t.nIdx[o]]) { m.add(V(P, t.nIdx[o])); c++; } const d = c ? q.clone().sub(m.divideScalar(c)) : tan.clone().cross(nn[i]); d.addScaledVector(nn[i], -d.dot(nn[i])).addScaledVector(tan, -d.dot(tan)); if (d.lengthSq() < 1e-12) d.copy(tan).cross(nn[i]); return d.normalize(); });
    for (let k = 0; k < 4; k++) al = al.map((d, i) => d.clone().add(al[(i + 1) % n]).add(al[(i + n - 1) % n]).normalize());
    const b0 = pos.length / 3; let len = 0;
    rows.forEach((r, j) => { len = 0; const acc = rows.slice(0, j + 1).reduce((a, _x, q) => (q ? a + Math.hypot(rows[q][0] - rows[q - 1][0], rows[q][1] - rows[q - 1][1]) : 0), 0);
      for (let i = 0; i <= n; i++) { const m = i % n, g = L[m], q = p[m].clone().addScaledVector(nn[m], r[0]).addScaledVector(al[m], r[1]); pos.push(q.x, q.y, q.z); nrm.push(0, 0, 0); uv.push(len, acc); for (let c = 0; c < 4; c++) { si.push(t.si[g * 4 + c]); sw.push(t.sw[g * 4 + c]); } len += p[m].distanceTo(p[(m + 1) % n]); } });
    const st = idx.length; for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < n; i++) { const a = b0 + j * (n + 1) + i, c = a + n + 1; idx.push(a, c + 1, a + 1, a, c, c + 1); }
    // smooth normals for the trim itself
    for (let i = st; i < idx.length; i += 3) { const [a, c, d] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3]; const u = [pos[c] - pos[a], pos[c + 1] - pos[a + 1], pos[c + 2] - pos[a + 2]], v = [pos[d] - pos[a], pos[d + 1] - pos[a + 1], pos[d + 2] - pos[a + 2]]; const x = u[1] * v[2] - u[2] * v[1], y = u[2] * v[0] - u[0] * v[2], z = u[0] * v[1] - u[1] * v[0]; for (const k of [a, c, d]) { nrm[k] += x; nrm[k + 1] += y; nrm[k + 2] += z; } }
    for (let j = 0; j < rows.length; j++) { const a = (b0 + j * (n + 1)) * 3, z = (b0 + j * (n + 1) + n) * 3; for (let c = 0; c < 3; c++) { const s2 = nrm[a + c] + nrm[z + c]; nrm[a + c] = nrm[z + c] = s2; } }
  }
  const NN = new Float32Array(nrm); normalizeAll(NN);
  if (thick && layers) layers.worn.push({ pos: new Float32Array(pos), tris: new Uint32Array(idx.slice(tris.length)), collar: true });
  return { id, name, kind, material, position: new Float32Array(pos), normal: NN, uv: new Float32Array(uv), index: new Uint32Array(idx), skinIndex: new Uint8Array(si), skinWeight: new Float32Array(sw) };
}

/** Convex support radius of body vertices around an axis, sampled in K directions. Basis of skirts, belts, boots, helmets. */
export function hullRadii(pts: Float32Array, ids: number[], cx: number, cz: number, K: number) {
  const sup = new Float32Array(K).fill(0);
  for (const i of ids) { const x = pts[i * 3] - cx, z = pts[i * 3 + 2] - cz; for (let k = 0; k < K; k++) { const a = (k / K) * Math.PI * 2, d = x * Math.sin(a) + z * Math.cos(a); if (d > sup[k]) sup[k] = d; } }
  const r = new Float32Array(K); for (let k = 0; k < K; k++) { let m = 1e9; for (let q = -Math.floor(K / 5); q <= Math.floor(K / 5); q++) { const c = Math.cos((q / K) * Math.PI * 2); m = Math.min(m, sup[(k + q + K) % K] / c); } r[k] = m; } return r;
}

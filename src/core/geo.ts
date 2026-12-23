/** Mesh construction toolkit for everything that is not cut from the body: equipment, armour plates, lofted cloth, hair. */
import { Matrix4, Vector3 } from 'three';
import type { Part, PartKind, PartMaterial } from './types';

export type W4 = [number, number][];                       // [bone, weight] list
export const v3 = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);

export class Builder {
  pos: number[] = []; uv: number[] = []; idx: number[] = []; si: number[] = []; sw: number[] = [];
  m = new Matrix4(); private stack: Matrix4[] = [];
  /** low-poly budget: small round things get few sides, tiny boxes lose their bevels */
  constructor(public bone: number = 0, public low = false) {}
  private sides(n: number, r: number) { return this.low ? Math.min(n, r < 0.012 ? 4 : r < 0.03 ? 6 : r < 0.08 ? 8 : 12) : n; }
  get count() { return this.pos.length / 3; }
  push(fn: (m: Matrix4) => void) { this.stack.push(this.m.clone()); fn(this.m); return this; }
  pop() { this.m = this.stack.pop()!; return this; }
  /** run `body` with an extra local transform */
  at(x: number, y: number, z: number, rx: number, ry: number, rz: number, body: () => void, s = 1) {
    this.stack.push(this.m.clone());
    this.m.multiply(new Matrix4().makeTranslation(x, y, z)).multiply(new Matrix4().makeRotationZ(rz)).multiply(new Matrix4().makeRotationY(ry)).multiply(new Matrix4().makeRotationX(rx));
    if (s !== 1) this.m.scale(v3(s, s, s)); body(); this.m = this.stack.pop()!;
  }
  vert(p: Vector3, u: number, v: number, w?: W4) {
    const q = p.clone().applyMatrix4(this.m); this.pos.push(q.x, q.y, q.z); this.uv.push(u, v);
    const list = w ? w.filter(x => x[1] > 1e-4).sort((a, b) => b[1] - a[1]).slice(0, 4) : [[this.bone, 1] as [number, number]];
    let s = 0; for (const x of list) s += x[1];
    for (let k = 0; k < 4; k++) { this.si.push(list[k]?.[0] ?? 0); this.sw.push(list[k] ? list[k][1] / s : 0); }
    return this.count - 1;
  }
  tri(a: number, b: number, c: number) { this.idx.push(a, b, c); }
  quad(a: number, b: number, c: number, d: number) { this.idx.push(a, b, c, a, c, d); }
  /** (nu+1)x(nv+1) grid. u runs along columns, v along rows. Winding: du x dv points outwards. */
  grid(nu: number, nv: number, fn: (u: number, v: number) => Vector3, opt: { uv?: (u: number, v: number) => [number, number]; w?: (u: number, v: number, p: Vector3) => W4; flip?: boolean; keep?: (u: number, v: number) => boolean } = {}) {
    const b = this.count; const pts: Vector3[] = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) pts.push(fn(i / nu, j / nv));
    let lu = 0, lv = 0; const at = (i: number, j: number) => pts[j * (nu + 1) + i];
    if (!opt.uv) { for (let j = 0; j <= nv; j++) { let l = 0; for (let i = 0; i < nu; i++) l += at(i, j).distanceTo(at(i + 1, j)); lu = Math.max(lu, l); } const mid = nu >> 1; for (let j = 0; j < nv; j++) lv += at(mid, j).distanceTo(at(mid, j + 1)); }
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv, t = opt.uv ? opt.uv(u, v) : [u * lu, v * lv]; this.vert(at(i, j), t[0], t[1], opt.w?.(u, v, at(i, j))); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { if (opt.keep && !opt.keep((i + 0.5) / nu, (j + 0.5) / nv)) continue;
      const a = b + j * (nu + 1) + i, c = a + 1, d = c + nu + 1, e = a + nu + 1; opt.flip ? this.quad(a, e, d, c) : this.quad(a, c, d, e); }
    return this;
  }
  /** grid with thickness: outer skin, inner skin and rim */
  shell(nu: number, nv: number, fn: (u: number, v: number) => Vector3, thick: number, opt: { w?: (u: number, v: number, p: Vector3) => W4; closedU?: boolean; flip?: boolean } = {}) {
    if (this.low) { nu = Math.min(nu, 14); if (nv > 8) nv = 8; }
    const e = 1e-3, sg = opt.flip ? -1 : 1;
    const nrm = (u: number, v: number) => { const c = (x: number) => Math.max(0, Math.min(1, x)); const du = fn(c(u + e), v).sub(fn(c(u - e), v)), dv = fn(u, c(v + e)).sub(fn(u, c(v - e))); return du.cross(dv).normalize().multiplyScalar(sg); };
    const inner = (u: number, v: number) => fn(u, v).addScaledVector(nrm(u, v), -thick);
    this.grid(nu, nv, fn, { w: opt.w, flip: opt.flip }); this.grid(nu, nv, inner, { w: opt.w, flip: !opt.flip });
    const rim = (n: number, f: (t: number) => [number, number], flip: boolean) => this.grid(n, 1, (t, s) => { const [u, v] = f(t); return s ? inner(u, v) : fn(u, v); }, { w: opt.w ? (t, _s, p) => { const [u, v] = f(t); return opt.w!(u, v, p); } : undefined, flip });
    rim(nu, t => [t, 0], !opt.flip); rim(nu, t => [t, 1], !!opt.flip); if (!opt.closedU) { rim(nv, t => [0, t], !!opt.flip); rim(nv, t => [1, t], !opt.flip); }
    return this;
  }
  /** surface of revolution around Y. profile = [radius, y] from bottom to top */
  lathe(profile: [number, number][], seg = 16, sx = 1, sz = 1, a0 = 0, a1 = Math.PI * 2) {
    const n = profile.length - 1; let L = [0]; for (let i = 0; i < n; i++) L.push(L[i] + Math.hypot(profile[i + 1][0] - profile[i][0], profile[i + 1][1] - profile[i][1]));
    const R = Math.max(...profile.map(p => p[0])); if (a1 - a0 > 6) seg = this.sides(seg, R);
    return this.grid(seg, n, (u, v) => { const p = profile[Math.round(v * n)], a = a0 + (a1 - a0) * u; return v3(Math.sin(a) * p[0] * sx, p[1], Math.cos(a) * p[0] * sz); }, { uv: (u, v) => [u * R * (a1 - a0), L[Math.round(v * n)]] });
  }
  cyl(r0: number, r1: number, h: number, seg = 12, bevel = 0) {
    const b = this.low && Math.max(r0, r1) < 0.03 ? 0 : Math.min(bevel, r0, r1, h / 2);
    return this.lathe(b > 0 ? [[0, 0], [r0 - b, 0], [r0, b], [r1, h - b], [r1 - b, h], [0, h]] : [[0, 0], [r0, 0], [r1, h], [0, h]], seg);
  }
  /** box centred on origin with chamfered edges */
  box(w: number, h: number, d: number, bevel = 0.002) {
    const b = this.low && Math.max(w, h, d) < 0.09 ? 0 : Math.min(bevel, w / 2.01, h / 2.01, d / 2.01), X = w / 2, Yh = h / 2, Z = d / 2;
    const faces: [Vector3, Vector3, Vector3, number, number, number][] = [
      [v3(0, 0, 1), v3(1, 0, 0), v3(0, 1, 0), X, Yh, Z], [v3(0, 0, -1), v3(-1, 0, 0), v3(0, 1, 0), X, Yh, Z],
      [v3(1, 0, 0), v3(0, 0, -1), v3(0, 1, 0), Z, Yh, X], [v3(-1, 0, 0), v3(0, 0, 1), v3(0, 1, 0), Z, Yh, X],
      [v3(0, 1, 0), v3(1, 0, 0), v3(0, 0, -1), X, Z, Yh], [v3(0, -1, 0), v3(1, 0, 0), v3(0, 0, 1), X, Z, Yh]];
    const P = (n: Vector3, a: Vector3, c: Vector3, s: number, t: number, o: number) => v3().addScaledVector(n, o).addScaledVector(a, s).addScaledVector(c, t);
    for (const [n, a, c, A, C, O] of faces) {
      const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => this.vert(P(n, a, c, s * (A - b), t * (C - b), O), s * A, t * C)); this.quad(q[0], q[1], q[2], q[3]);
    }
    if (b > 0) {
      const S = [-1, 1];
      const edge = (p: Vector3[], out: Vector3) => { const nn = p[1].clone().sub(p[0]).cross(p[3].clone().sub(p[0])); const o = nn.dot(out) > 0 ? p : [p[0], p[3], p[2], p[1]]; const i = o.map((q, k) => this.vert(q, k % 3 ? b : 0, k > 1 ? p[0].distanceTo(p[1]) : 0)); p.length === 4 ? this.quad(i[0], i[1], i[2], i[3]) : 0; };
      for (const s of S) for (const t of S) {
        edge([v3(-(X - b), s * Yh, t * (Z - b)), v3(X - b, s * Yh, t * (Z - b)), v3(X - b, s * (Yh - b), t * Z), v3(-(X - b), s * (Yh - b), t * Z)], v3(0, s, t));
        edge([v3(s * X, -(Yh - b), t * (Z - b)), v3(s * X, Yh - b, t * (Z - b)), v3(s * (X - b), Yh - b, t * Z), v3(s * (X - b), -(Yh - b), t * Z)], v3(s, 0, t));
        edge([v3(s * X, t * (Yh - b), -(Z - b)), v3(s * X, t * (Yh - b), Z - b), v3(s * (X - b), t * Yh, Z - b), v3(s * (X - b), t * Yh, -(Z - b))], v3(s, t, 0));
        for (const u of S) { const c = [v3(s * X, t * (Yh - b), u * (Z - b)), v3(s * (X - b), t * Yh, u * (Z - b)), v3(s * (X - b), t * (Yh - b), u * Z)].map(q => this.vert(q, 0, 0)); s * t * u > 0 ? this.tri(c[0], c[1], c[2]) : this.tri(c[0], c[2], c[1]); }
      }
    }
    return this;
  }
  sphere(r: number, nu = 14, nv = 9, sx = 1, sy = 1, sz = 1) {
    nu = this.sides(nu, r); if (this.low) nv = Math.min(nv, r < 0.012 ? 2 : r < 0.03 ? 3 : r < 0.08 ? 5 : 7);
    return this.grid(nu, nv, (u, v) => { const a = u * Math.PI * 2, e = (v - 0.5) * Math.PI; return v3(Math.sin(a) * Math.cos(e) * r * sx, Math.sin(e) * r * sy, Math.cos(a) * Math.cos(e) * r * sz); }, { uv: (u, v) => [u * r * 6.28, v * r * 3.14] });
  }
  torus(R: number, r: number, seg = 20, ring = 8, a0 = 0, a1 = Math.PI * 2) {
    if (this.low) { seg = Math.min(seg, R < 0.03 ? 8 : 12); ring = Math.min(ring, 4); }
    return this.grid(seg, ring, (u, v) => { const a = a0 + (a1 - a0) * u, b = -v * Math.PI * 2; return v3(Math.cos(a) * (R + r * Math.cos(b)), Math.sin(a) * (R + r * Math.cos(b)), r * Math.sin(b)); }, { flip: true });
  }
  /** tube along points; section scale (sx across, sz along normal) */
  tube(pts: Vector3[], radius: (t: number) => number, seg = 8, opt: { flat?: number; normal?: Vector3; w?: (t: number, p: Vector3) => W4; cap?: boolean; /** low-poly thins long paths to 9 points; keep them all when the path hugs a surface */ keep?: boolean } = {}) {
    if (this.low) { let r = 0; for (let i = 0; i <= 4; i++) r = Math.max(r, radius(i / 4)); seg = Math.min(seg, r < 0.006 ? 3 : r < 0.014 ? 5 : r < 0.05 ? 6 : 8); if (r < 0.02 && pts.length > 9 && !opt.keep) { const k = Math.ceil(pts.length / 9), all = pts; const keep = all.filter((_, i) => i % k === 0 || i === all.length - 1); const N = all.length - 1, id = all.map((_, i) => i).filter(i => i % k === 0 || i === N), rad = radius, w0 = opt.w; pts = keep; radius = t => rad(id[Math.round(t * (id.length - 1))] / N); if (w0) opt = { ...opt, w: (t, p) => w0(id[Math.round(t * (id.length - 1))] / N, p) }; } }
    const n = pts.length - 1, fr = frames(pts, opt.normal), fl = opt.flat ?? 1;
    this.grid(seg, n, (u, v) => { const i = Math.round(v * n), a = -u * Math.PI * 2, r = radius(i / n); return pts[i].clone().addScaledVector(fr[i].b, Math.cos(a) * r).addScaledVector(fr[i].n, Math.sin(a) * r * fl); }, { w: opt.w ? (_u, v, p) => opt.w!(v, p) : undefined });
    if (opt.cap !== false) for (const e of [0, 1]) { const i = e ? n : 0, r = radius(e); if (r < 1e-4) continue; const w = opt.w?.(e, pts[i]); const c = this.vert(pts[i], 0, 0, w); const ring: number[] = [];
      for (let k = 0; k <= seg; k++) { const a = -(k / seg) * Math.PI * 2; ring.push(this.vert(pts[i].clone().addScaledVector(fr[i].b, Math.cos(a) * r).addScaledVector(fr[i].n, Math.sin(a) * r * fl), Math.cos(a) * r, Math.sin(a) * r, w)); }
      for (let k = 0; k < seg; k++) e ? this.tri(c, ring[k], ring[k + 1]) : this.tri(c, ring[k + 1], ring[k]); }
    return this;
  }
  /** flat ribbon following pts, facing `normal` */
  ribbon(pts: Vector3[], width: (t: number) => number, normals: Vector3[], uvr: [number, number, number, number], w: (t: number, p: Vector3) => W4, camber = 0) {
    const n = pts.length - 1, fr = frames(pts), cols = camber ? 2 : 1;
    return this.grid(cols, n, (u, v) => { const i = Math.round(v * n), t = fr[i].t, side = normals[i].clone().cross(t).normalize(), s = u - 0.5; return pts[i].clone().addScaledVector(side, -s * width(i / n)).addScaledVector(normals[i], camber * (0.25 - s * s) * 4 * width(i / n)); },
      { uv: (u, v) => [uvr[0] + (uvr[2] - uvr[0]) * u, uvr[1] + (uvr[3] - uvr[1]) * v], w: (_u, v, p) => w(v, p), flip: true });
  }
  /** extruded 2D outline (x,y), CCW, centred on z=0, with optional edge bevel that keeps a thin rim: good for blades */
  extrude(outline: [number, number][], depth: number, edge = 1, uvk = 1) {
    const n = outline.length, cx = outline.reduce((a, p) => a + p[0], 0) / n, cy = outline.reduce((a, p) => a + p[1], 0) / n;
    let area = 0; outline.forEach((p, i) => { const q = outline[(i + 1) % n]; area += p[0] * q[1] - q[0] * p[1]; }); const o = area < 0 ? [...outline].reverse() : outline;
    const tris = earcut(o);
    for (const s of [1, -1]) { const b = this.count; o.forEach(p => this.vert(v3(p[0], p[1], s * depth / 2), p[0] * uvk, p[1] * uvk)); tris.forEach(([a, c, d]) => (s > 0 ? this.tri(b + a, b + c, b + d) : this.tri(b + a, b + d, b + c))); }
    void cx; void cy; void edge; let L = 0;
    o.forEach((p, i) => { const q = o[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]); const a = this.vert(v3(p[0], p[1], depth / 2), L, 0), b = this.vert(v3(q[0], q[1], depth / 2), L + l, 0), c = this.vert(v3(q[0], q[1], -depth / 2), L + l, depth), d = this.vert(v3(p[0], p[1], -depth / 2), L, depth); this.quad(a, d, c, b); L += l; });
    return this;
  }
  /** diamond-section blade along +Y. half widths given by profile [y, halfWidth] */
  blade(profile: [number, number][], thick: number, fuller = 0) {
    const n = profile.length - 1;
    for (const s of [1, -1]) for (const e of [1, -1])
      this.grid(1, n, (u, v) => { const p = profile[Math.round(v * n)]; const k = p[1] / Math.max(...profile.map(q => q[1])); return u === 0 ? v3(0, p[0], s * thick / 2 * Math.min(1, k * 1.2) * (1 - fuller)) : v3(0, p[0], 0).add(v3(0, 0, 0)).setX(e * p[1]); }, { uv: (u, v) => { const p = profile[Math.round(v * n)]; return [e * u * p[1], p[0]]; }, flip: s * e < 0 });
    return this;
  }
  toPart(id: string, name: string, kind: PartKind, material: PartMaterial, crease = 42): Part {
    const nIdx = this.idx.length, P = this.pos, cosC = Math.cos((crease * Math.PI) / 180);
    const weld = new Map<string, number>(), wid = new Int32Array(this.count);
    for (let i = 0; i < this.count; i++) { const k = `${Math.round(P[i * 3] * 5e4)},${Math.round(P[i * 3 + 1] * 5e4)},${Math.round(P[i * 3 + 2] * 5e4)}`; let w = weld.get(k); if (w === undefined) weld.set(k, (w = weld.size)); wid[i] = w; }
    const keep: number[] = []; for (let t = 0; t < nIdx; t += 3) { const a = wid[this.idx[t]], b = wid[this.idx[t + 1]], c = wid[this.idx[t + 2]]; if (a !== b && b !== c && a !== c) keep.push(t); }
    const fn = new Float32Array(keep.length * 3), fa: number[][] = Array.from({ length: weld.size }, () => []);
    keep.forEach((t, f) => { const [a, b, c] = [0, 1, 2].map(k => this.idx[t + k] * 3); const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      fn[f * 3] = uy * vz - uz * vy; fn[f * 3 + 1] = uz * vx - ux * vz; fn[f * 3 + 2] = ux * vy - uy * vx; for (let k = 0; k < 3; k++) fa[wid[this.idx[t + k]]].push(f); });
    const len = (f: number) => Math.hypot(fn[f * 3], fn[f * 3 + 1], fn[f * 3 + 2]) || 1e-12;
    const op: number[] = [], on: number[] = [], ou: number[] = [], osi: number[] = [], osw: number[] = [], oi: number[] = [], seen = new Map<string, number>();
    keep.forEach((t, f) => { const lf = len(f); for (let k = 0; k < 3; k++) { const v = this.idx[t + k]; let x = 0, y = 0, z = 0;
      for (const g of fa[wid[v]]) { const d = (fn[f * 3] * fn[g * 3] + fn[f * 3 + 1] * fn[g * 3 + 1] + fn[f * 3 + 2] * fn[g * 3 + 2]) / (lf * len(g)); if (d >= cosC) { x += fn[g * 3]; y += fn[g * 3 + 1]; z += fn[g * 3 + 2]; } }
      const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l; const key = `${v}|${Math.round(x * 50)},${Math.round(y * 50)},${Math.round(z * 50)}`; let o = seen.get(key);
      if (o === undefined) { o = op.length / 3; seen.set(key, o); op.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); on.push(x, y, z); ou.push(this.uv[v * 2], this.uv[v * 2 + 1]); for (let q = 0; q < 4; q++) { osi.push(this.si[v * 4 + q]); osw.push(this.sw[v * 4 + q]); } }
      oi.push(o); } });
    return { id, name, kind, material, position: new Float32Array(op), normal: new Float32Array(on), uv: new Float32Array(ou), index: new Uint32Array(oi), skinIndex: new Uint8Array(osi), skinWeight: new Float32Array(osw) };
  }
}

/** rotation-minimising frames along a polyline */
export function frames(pts: Vector3[], hint?: Vector3) {
  const n = pts.length, out: { t: Vector3; n: Vector3; b: Vector3 }[] = [];
  let nn = (hint ?? (Math.abs(pts[n - 1].y - pts[0].y) > Math.abs(pts[n - 1].z - pts[0].z) ? v3(0, 0, 1) : v3(0, 1, 0))).clone();
  for (let i = 0; i < n; i++) { const t = pts[Math.min(n - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize(); if (!t.lengthSq()) t.set(0, 1, 0); nn = nn.clone().addScaledVector(t, -nn.dot(t)); if (nn.lengthSq() < 1e-8) nn = Math.abs(t.x) < 0.9 ? v3(1, 0, 0).cross(t) : v3(0, 1, 0).cross(t); nn.normalize(); out.push({ t, n: nn, b: t.clone().cross(nn).normalize() }); }
  return out;
}
/** small ear clipping triangulator for CCW outlines */
export function earcut(o: [number, number][]): [number, number, number][] {
  const idx = o.map((_, i) => i), out: [number, number, number][] = [], cr = (a: number, b: number, c: number) => (o[b][0] - o[a][0]) * (o[c][1] - o[a][1]) - (o[b][1] - o[a][1]) * (o[c][0] - o[a][0]);
  let guard = 0; while (idx.length > 3 && guard++ < 5000) { let cut = false;
    for (let i = 0; i < idx.length; i++) { const a = idx[(i + idx.length - 1) % idx.length], b = idx[i], c = idx[(i + 1) % idx.length]; if (cr(a, b, c) <= 1e-12) continue; if (idx.some(p => p !== a && p !== b && p !== c && cr(a, b, p) >= 0 && cr(b, c, p) >= 0 && cr(c, a, p) >= 0)) continue; out.push([a, b, c]); idx.splice(i, 1); cut = true; break; }
    if (!cut) { idx.splice(0, 1); } }
  if (idx.length === 3) out.push([idx[0], idx[1], idx[2]]); return out;
}
export const spline = (p: Vector3[], n: number) => { const out: Vector3[] = []; const m = p.length - 1; for (let i = 0; i <= n; i++) { const x = (i / n) * m, k = Math.min(m - 1, Math.floor(x)), t = x - k, a = p[Math.max(0, k - 1)], b = p[k], c = p[k + 1], d = p[Math.min(m, k + 2)]; const h = (q: 'x' | 'y' | 'z') => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t); out.push(v3(h('x'), h('y'), h('z'))); } return out; };

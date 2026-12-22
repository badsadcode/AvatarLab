/** Fitting helpers: everything a garment or accessory needs to find its place on an arbitrary body. */
import { Matrix4, Quaternion, Vector3 } from 'three';
import type { BodyState } from './body';
import type { MatInst, Part, PartKind, PartMaterial } from './types';
import { Builder, v3, type W4 } from './geo';
import { cutCloth, hullRadii, shellPart, type ClothTopo, type Field, type ShellSpec } from './cloth';
import { earHull } from './face';
import { clamp, lerp, noise3, smooth } from './rng';

const topoCache = new Map<string, ClothTopo>();
const TORSO_Z = 0.5; // torso axis depth in neutral space (dm)

export interface WearInfo { bootTop: number; gloveTop: number; torsoCap: number; torsoMax: number; hipMax: number }
export class Fit {
  parts: Part[] = []; covered: Uint8Array; H: number; uid = ''; private n = 0; kind: PartKind = 'garment';
  readonly low: boolean;
  constructor(public b: BodyState, public wear: WearInfo) { this.covered = new Uint8Array(b.human.bodyVerts); this.H = b.height / 1.75; this.low = b.recipe.style === 'lowpoly' || b.recipe.style === 'chunky'; }
  get h() { return this.b.human; }
  joint(n: string) { return this.b.bones[this.b.boneIndex[n]].bindPos.clone(); }
  bone(n: string) { return this.b.boneIndex[n]; }
  private mk(m: MatInst, name: string, x: Partial<PartMaterial> = {}): PartMaterial { return { kind: m.type === 'glass' ? 'glass' : 'surface', name, mat: m, ...x }; }
  add(p: Part) { p.uid = this.uid; p.id = `${this.uid}:${this.n++}`; this.parts.push(p); return p; }
  /** cut-from-body cloth */
  shell(key: string, name: string, m: MatInst, conds: Field[], spec: ShellSpec, cover = true, two = false) {
    let t = topoCache.get(key); if (!t) { t = cutCloth(this.h, conds); topoCache.set(key, t); if (topoCache.size > 260) topoCache.delete(topoCache.keys().next().value!); }
    if (!t.tris.length) return undefined;
    if (cover) for (let i = 0; i < this.covered.length; i++) this.covered[i] |= t.covered[i];
    return this.add(shellPart(this.b, t, spec, '', name, this.mk(m, name, { doubleSided: two })));
  }
  build(name: string, m: MatInst, fn: (g: Builder) => void, bone = 'root', crease = 42, x: Partial<PartMaterial> = {}) { const g = new Builder(this.bone(bone)); fn(g); if (g.idx.length) return this.add(g.toPart('', name, this.kind, this.mk(m, name, x), crease)); }
  // ---- neutral-space fields
  y = (i: number) => this.h.base[i * 3 + 1]; x = (i: number) => Math.abs(this.h.base[i * 3]); z = (i: number) => this.h.base[i * 3 + 2];
  arm = (i: number) => this.h.fields.armW[i];
  above = (y: number): Field => i => (this.arm(i) > 0.45 ? 5 : this.y(i) - y);
  below = (y: number): Field => i => (this.arm(i) > 0.45 ? -5 : y - this.y(i));
  /** hard ceiling, arms included */
  below2 = (y: number): Field => i => y - this.y(i);
  neck = (back = 5.75, drop = 0.42, v = 0, w = 0.55): Field => i => { const f = smooth(0, 0.9, this.z(i)); return back - drop * f - v * f * Math.max(0, 1 - this.x(i) / w) - this.y(i) + this.x(i) * 0.12; };
  sleeve = (t: number): Field => i => (this.h.fields.armT[i] > -0.9 ? t - this.h.fields.armT[i] : 5);
  armhole = (w = 0.5): Field => i => w - this.arm(i) + (this.y(i) < 3.6 && this.arm(i) < 0.9 ? 0.5 : 0);
  /** leg cut that leaves sleeves alone, for one-piece suits */
  suitLeg = (t: number): Field => i => (this.arm(i) > 0.45 ? 5 : t - this.h.fields.legT[i]);
  leg = (t: number): Field => i => (this.arm(i) > 0.45 ? -5 : t - this.h.fields.legT[i]);
  legFrom = (t: number): Field => i => (this.arm(i) > 0.45 ? -5 : this.h.fields.legT[i] < 0 && this.y(i) > -1 ? -1 : this.h.fields.legT[i] - t);
  armFrom = (t: number): Field => i => (this.h.fields.armT[i] > -0.9 && this.arm(i) > 0.05 ? this.h.fields.armT[i] - t : -1);
  /** open front: removes a strip around the sternum, w(y) half width in dm */
  open = (w: (y: number) => number): Field => i => (this.z(i) > 0.35 && this.arm(i) < 0.4 ? this.x(i) - w(this.y(i)) : 5);

  // ---- anchors on the torso
  private anc = new Map<string, number>();
  anchor(yb: number, az: number) { const k = `${yb.toFixed(2)}|${az.toFixed(3)}`; let r = this.anc.get(k); if (r !== undefined) return r; const s = Math.sin(az), c = Math.cos(az), B = this.h.base; let best = -1e9; r = 0; for (let i = 0; i < this.h.bodyVerts; i++) { if (this.h.fields.armW[i] > 0.6) continue; const dy = Math.abs(B[i * 3 + 1] - yb); if (dy > 0.5) continue; const x = B[i * 3], z = B[i * 3 + 2] - TORSO_Z, d = x * s + z * c, o = Math.abs(x * c - z * s), q = d - o * 2.2 - dy * 2.5; if (q > best) { best = q; r = i; } } this.anc.set(k, r); return r; }
  weights(i: number): W4 { const w: W4 = []; for (let k = 0; k < 4; k++) if (this.h.skinWeight[i * 4 + k] > 0) w.push([this.h.skinIndex[i * 4 + k], this.h.skinWeight[i * 4 + k]]); return w; }
  P(i: number) { return v3(this.b.pos[i * 3], this.b.pos[i * 3 + 1], this.b.pos[i * 3 + 2]); }
  N(i: number) { return v3(this.b.nrm[i * 3], this.b.nrm[i * 3 + 1], this.b.nrm[i * 3 + 2]); }
  /** run fn in a frame sitting on the torso surface: +Z out, +Y up */
  mount(g: Builder, yb: number, az: number, out: number, fn: () => void, scale = 1) {
    const i = this.anchor(yb, az), n = this.N(i).add(v3(Math.sin(az), 0, Math.cos(az)).multiplyScalar(1.2)).normalize(), y = v3(0, 1, 0).addScaledVector(n, -n.y).normalize(), x = y.clone().cross(n), m = new Matrix4().makeBasis(x, y, n).setPosition(this.P(i).addScaledVector(n, out * this.H)); m.scale(v3(this.H * scale, this.H * scale, this.H * scale));
    const start = g.count; g.push(q => q.multiply(m)); fn(); g.pop(); const w = this.weights(i); for (let k = start; k < g.count; k++) for (let c = 0; c < 4; c++) { g.si[k * 4 + c] = w[c]?.[0] ?? 0; g.sw[k * 4 + c] = w[c]?.[1] ?? 0; }
  }
  /** strap hugging the torso through (y, azimuth) stations */
  strap(name: string, m: MatInst, st: [number, number][], width: number, out: number, n = 26) {
    const P: Vector3[] = [], N: Vector3[] = [], W: W4[] = []; for (let i = 0; i <= n; i++) { const x = (i / n) * (st.length - 1), k = Math.min(st.length - 2, Math.floor(x)), t = smooth(0, 1, x - k) * 0.5 + (x - k) * 0.5, a = this.anchor(lerp(st[k][0], st[k + 1][0], t), lerp(st[k][1], st[k + 1][1], t)); P.push(this.P(a).addScaledVector(this.N(a), out * this.H)); N.push(this.N(a)); W.push(this.weights(a)); }
    for (let it = 0; it < 6; it++) for (let i = 1; i < n; i++) { P[i].lerp(P[i - 1].clone().add(P[i + 1]).multiplyScalar(0.5), 0.5); N[i].lerp(N[i - 1].clone().add(N[i + 1]).multiplyScalar(0.5), 0.5).normalize(); }
    return this.build(name, m, g => { const th = 0.003 * this.H, w = width * this.H; const side = P.map((_, i) => P[Math.min(n, i + 1)].clone().sub(P[Math.max(0, i - 1)]).normalize().cross(N[i]).normalize());
      const cs = [[-0.5, 0], [0.5, 0], [0.5, -1], [-0.5, -1], [-0.5, 0]]; for (let e = 0; e < 4; e++) g.grid(1, n, (u, v) => { const i = Math.round(v * n), c = u ? cs[e + 1] : cs[e]; return P[i].clone().addScaledVector(side[i], c[0] * w).addScaledVector(N[i], c[1] * th * 1.4 + th); }, { w: (_u, v) => W[Math.round(v * n)], flip: true }); });
  }
  // ---- lofted cloth
  /** ids of torso/leg vertices around a world height */
  private slab(y: number, r: number, legs = true) { const out: number[] = []; for (let i = 0; i < this.h.bodyVerts; i++) if (this.h.fields.armW[i] < 0.3 && this.h.fields.headW[i] < 0.3 && Math.abs(this.b.pos[i * 3 + 1] - y) < r && (legs || this.h.fields.legT[i] < 0.3)) out.push(i); return out; }
  yOf(yb: number) { let s = 0, c = 0; for (const az of [0, 1.57, 3.14, 4.71]) { s += this.b.pos[this.anchor(yb, az) * 3 + 1]; c++; } return s / c; }
  ring(y: number, K: number, out: number, cz: number) { const ids = this.slab(y, 0.016 * this.H); const r = hullRadii(this.b.pos, ids, 0, cz, K); for (let i = 0; i < K; i++) r[i] += out * this.H; return r; }
  skirtW(p: Vector3, t: number): W4 { // t: 0 at the hip joint line, 1 at the knee, 2 ankle
    const s = smooth(-0.07 * this.H, 0.07 * this.H, p.x), a = smooth(-0.25, 0.55, t) * 0.92, c = smooth(0.85, 1.6, t) * 0.55; const L = a * s, R = a * (1 - s); return [[this.bone('pelvis'), 1 - a], [this.bone('thigh_l'), L * (1 - c)], [this.bone('thigh_r'), R * (1 - c)], [c > 0 ? this.bone(s > 0.5 ? 'calf_l' : 'calf_r') : 0, c > 0 ? a * c * Math.max(s, 1 - s) : 0]]; }
  /** skirts, robes, coat tails, tassets. len 0..1 from top to ankle */
  skirt(name: string, m: MatInst, o: { top: number; len: number; flare: number; out: number; folds?: number; foldN?: number; gap?: [number, number][]; K?: number; ragged?: number; thick?: number; yTop?: number }) {
    const K = o.K ?? 48, y0 = o.yTop ?? this.yOf(o.top), yA = this.joint('foot_l').y, y1 = lerp(y0, yA, o.len), hip = this.joint('thigh_l').y, knee = this.joint('calf_l').y, rows = Math.max(3, Math.round((y0 - y1) / (0.045 * this.H))), cz = this.joint('pelvis').z + 0.01;
    const R: Float32Array[] = []; for (let j = 0; j <= rows; j++) { const y = lerp(y0, y1, j / rows), r = this.ring(y, K, o.out, cz); if (j) for (let k = 0; k < K; k++) r[k] = Math.max(r[k], R[j - 1][k] * (j < rows * 0.3 ? 0.985 : 0.999)); R.push(r); }
    for (let it = 0; it < 3; it++) for (let j = 1; j <= rows; j++) for (let k = 0; k < K; k++) { const a = (R[j][(k + 1) % K] + R[j][(k + K - 1) % K]) / 2; R[j][k] = Math.max(R[j][k], a * 0.5 + R[j][k] * 0.5); }
    const pt = (u: number, v: number) => { const j = v * rows, j0 = Math.min(rows - 1, Math.floor(j)), f = j - j0, k = ((u * K) % K + K) % K, k0 = Math.floor(k), g = k - k0, at = (jj: number) => lerp(R[jj][k0 % K], R[jj][(k0 + 1) % K], g); const a = u * Math.PI * 2, d = v * (y0 - y1); let r = lerp(at(j0), at(Math.min(rows, j0 + 1)), f); r += d * o.flare * (0.35 + 0.65 * v) + Math.max(0, Math.sin(a * (o.foldN ?? 11) + Math.sin(a * 3) * 0.9)) * (o.folds ?? 0.02) * this.H * smooth(0.05, 1, v); let y = lerp(y0, y1, v); if (o.ragged) y += smooth(0.6, 1, v) * (noise3(u * 26, 3, 1) * 0.5 + 0.5) * o.ragged * this.H; return v3(Math.sin(a) * r, y, cz + Math.cos(a) * r); };
    const w = (_u: number, _v: number, p: Vector3): W4 => this.skirtW(p, p.y > knee ? (hip - p.y) / (hip - knee) : 1 + (knee - p.y) / (knee - yA));
    const spans: [number, number][] = o.gap ?? [[0, 1]], nu = (s: [number, number]) => Math.max(2, Math.round((s[1] - s[0]) * K * (this.low ? 0.5 : 1)));
    return this.build(name, m, g => spans.forEach(s => g.shell(nu(s), rows, (u, v) => pt(lerp(s[0], s[1], u), 1 - v), (o.thick ?? 0.004) * this.H, { w: (u, v, p) => w(u, v, p), closedU: s[1] - s[0] > 0.999 })), 'pelvis', 50, { doubleSided: false });
  }
  belt(name: string, m: MatInst, yb: number, height: number, out: number, tilt = 0) {
    const K = 40, y0 = this.yOf(yb), cz = this.joint('pelvis').z + 0.01, hh = (height * this.H) / 2, R = [-1, 1].map(s => this.ring(y0 + s * hh * 0.8, K, out, cz)), r = R[0].map((x, i) => Math.max(x, R[1][i])); const wt = (u: number) => this.weights(this.anchor(yb, u * Math.PI * 2));
    const pt = (u: number, v: number) => { const a = u * Math.PI * 2, k = Math.round(u * K) % K; return v3(Math.sin(a) * r[k], y0 + (v * 2 - 1) * hh + Math.sin(a) * tilt * this.H, cz + Math.cos(a) * r[k]); };
    const th = 0.006 * this.H; this.build(name, m, g => { const w = (u: number) => wt(u); const inn = (u: number, v: number) => { const p = pt(u, v), a = u * Math.PI * 2; return p.add(v3(-Math.sin(a) * th, 0, -Math.cos(a) * th)); }; g.grid(K, 1, pt, { w }); g.grid(K, 1, (u, v) => (v ? inn(u, 1) : pt(u, 1)), { w }); g.grid(K, 1, (u, v) => (v ? pt(u, 0) : inn(u, 0)), { w }); }, 'pelvis', 40);
    return { front: v3(0, y0, cz + r[0]), r, y0, cz };
  }
  // ---- legs / arms: hull rings along a limb
  limbRing(side: 'l' | 'r', which: 'arm' | 'leg', t: number, K: number, out: number) {
    const F = which === 'arm' ? this.h.fields.armT : this.h.fields.legT, sg = side === 'l' ? 1 : -1, ids: number[] = []; for (let i = 0; i < this.h.bodyVerts; i++) if (Math.abs(F[i] - t) < 0.06 && this.h.base[i * 3] * sg > 0 && (which === 'leg' || this.h.fields.armW[i] > 0.4)) ids.push(i);
    const js = which === 'arm' ? ['upperarm_', 'lowerarm_', 'hand_', 'middle_01_'] : ['thigh_', 'calf_', 'foot_', 'ball_'], k = clamp(Math.floor(t), 0, 2), a = this.joint(js[k] + side), b = this.joint(js[k + 1] + side), c = a.clone().lerp(b, t - k), y = b.clone().sub(a).normalize(), z = v3(0, 0, 1).addScaledVector(y, -y.z).normalize(), x = y.clone().cross(z);
    const loc = new Float32Array(ids.length * 3); ids.forEach((i, q) => { const d = this.P(i).sub(c); loc[q * 3] = d.dot(x); loc[q * 3 + 2] = d.dot(z); }); const r = hullRadii(loc, ids.map((_, q) => q), 0, 0, K); for (let q = 0; q < K; q++) r[q] += out * this.H; return { c, x, y, z, r };
  }
  /** boots and shoes: a hull swept from the toe, around the heel and up the shaft */
  shoe(name: string, up: MatInst, sole: MatInst, o: { shaft: number; out?: number; soleH: number; toe?: number; pointy?: number; heel?: number; flare?: number; cap?: MatInst; laces?: boolean; cuff?: number; tread?: boolean }) {
    if (this.h.kind === 'block') return this.blockShoe(name, up, sole, o);
    const H = this.H, out = (o.out ?? 0.006) * H;
    for (const s of ['l', 'r'] as const) {
      const sg = s === 'l' ? 1 : -1, ids: number[] = [], T = this.h.fields.legT, topT = o.shaft; let tip = -1e9; const an = this.joint('foot_' + s), ball = this.joint('ball_' + s); const fw = ball.clone().sub(an).setY(0).normalize(), sd = v3(0, 1, 0).cross(fw), fl = this.b.ground; // sd = +x side
      for (let i = 0; i < this.h.bodyVerts; i++) if (T[i] > 1.0 && this.h.base[i * 3] * sg > 0 && this.arm(i) < 0.4) { ids.push(i); tip = Math.max(tip, this.P(i).sub(an).dot(fw)); }
      const loc = ids.map(i => { const d = this.P(i).sub(an); return v3(d.dot(sd), d.y, d.dot(fw)); }); const footH = an.y - fl; const inst = v3(0, footH * 0.18, footH * 0.62); // pivot on the instep
      const K = this.low ? 10 : 20; interface Ring { c: Vector3; a: Vector3; b: Vector3; r: Float32Array } const rings: Ring[] = []; const slabR = 0.012 * H;
      const mk = (c: Vector3, a: Vector3, bb: Vector3, half?: (d: Vector3) => boolean, slab = slabR): Ring => { const n = a.clone().cross(bb), q = new Float32Array(loc.length * 3), use: number[] = []; loc.forEach((p, i) => { const d = p.clone().sub(c); if (Math.abs(d.dot(n)) > slab || (half && !half(p))) return; q[i * 3] = d.dot(a); q[i * 3 + 2] = d.dot(bb); use.push(i); }); const r = hullRadii(q, use, 0, 0, K); for (let k = 0; k < K; k++) r[k] = Math.max(r[k], 0.004) + out; return { c, a, b: bb, r }; };
      const X = v3(1, 0, 0), len = tip - inst.z, nf = this.low ? 4 : 8;
      for (let i = nf; i >= 1; i--) { const z = inst.z + len * (i / nf) * 0.965, c = v3(0, 0, z), pts = loc.filter(p => Math.abs(p.z - z) < slabR * 1.6), y1 = Math.max(...pts.map(p => p.y), -footH + 0.02), x0 = Math.min(...pts.map(p => p.x)), x1 = Math.max(...pts.map(p => p.x)); c.x = isFinite(x0) ? (x0 + x1) / 2 : 0; c.y = (y1 - footH) / 2; const g = mk(c, X, v3(0, 1, 0), undefined, slabR * 1.6); const e = i / nf; if (e > 0.8) for (let k = 0; k < K; k++) g.r[k] = Math.max(g.r[k], (o.toe ?? 0.028) * H * (Math.abs(Math.cos((k / K) * 6.283)) > 0.5 ? 0.82 : 1)); if (o.pointy) for (let k = 0; k < K; k++) g.r[k] *= 1 - 0.45 * o.pointy * smooth(0.55, 1, e); rings.push(g); }
      const fan = this.low ? 3 : 6; for (let i = 0; i <= fan; i++) { const p = (i / fan) * Math.PI * 0.5, d = v3(0, -Math.cos(p), -Math.sin(p)), f = loc.filter(q => { const w = q.clone().sub(inst); return Math.abs(w.dot(v3(0, -d.z, d.y))) < slabR && w.dot(d) > -0.01; }); const ext = Math.max(...f.map(q => q.clone().sub(inst).dot(d)), 0.02); const c = inst.clone().addScaledVector(d, ext / 2); rings.push(mk(c, X, d.clone().negate(), q => q.clone().sub(inst).dot(d) > -0.012)); }
      const yTop = this.limbRing(s, 'leg', topT, 8, 0).c.y - an.y, ns = Math.max(1, Math.round((yTop - inst.y) / (0.04 * H))); if (yTop > inst.y + 0.012) for (let i = 1; i <= ns; i++) { const y = lerp(inst.y, yTop, i / ns), f = loc.filter(q => Math.abs(q.y - y) < slabR * 1.5); if (f.length < 4) continue; const cz = f.reduce((a, q) => a + q.z, 0) / f.length, cx = f.reduce((a, q) => a + q.x, 0) / f.length; const g = mk(v3(cx, y, cz), X, v3(0, 0, 1), undefined, slabR * 1.5); for (let k = 0; k < K; k++) g.r[k] += (o.flare ?? 0) * H * (i / ns) ** 2; rings.push(g); }
      for (let it = 0; it < 2; it++) for (let j = 1; j + 1 < rings.length; j++) for (let k = 0; k < K; k++) rings[j].r[k] = Math.max(rings[j].r[k] * 0.7 + (rings[j - 1].r[k] + rings[j + 1].r[k]) * 0.15, rings[j].r[k] - 0.004 * H);
      const world = (p: Vector3) => an.clone().addScaledVector(sd, p.x).addScaledVector(v3(0, 1, 0), p.y).addScaledVector(fw, p.z), M = rings.length;
      const pt = (u: number, j: number) => { const g = rings[j], a = u * Math.PI * 2, k = Math.round(u * K) % K; const p = g.c.clone().addScaledVector(g.a, Math.sin(a) * g.r[k]).addScaledVector(g.b, Math.cos(a) * g.r[k]); p.y = Math.max(p.y, -footH - 0.001); return world(p); };
      const F = this.bone('foot_' + s), Bn = this.bone('ball_' + s), C = this.bone('calf_' + s), bz = ball.clone().sub(an).dot(fw), wt = (p: Vector3): W4 => { const d = p.clone().sub(an), z = d.dot(fw), q = smooth(bz - 0.02 * H, bz + 0.03 * H, z), c = smooth(-0.01 * H, 0.055 * H, d.y); return [[Bn, q * (1 - c)], [F, (1 - q) * (1 - c)], [C, c]]; };
      this.build(name, up, g => {
        g.grid(K, M - 1, (u, v) => pt(u, Math.round(v * (M - 1))), { w: (_u, _v, p) => wt(p), flip: true });
        const c0 = rings[0], nose = world(c0.c.clone().add(v3(0, -0.002, out + (o.pointy ?? 0) * 0.05 * H + 0.006 * H))); g.grid(K, 2, (u, v) => { const a = pt(u, 0); if (v === 0) return nose.clone(); if (v === 1) return a; return a.lerp(nose, 0.35).addScaledVector(fw, 0.004 * H); }, { w: (_u, _v, p) => wt(p), flip: true });
        const top = (u: number, r: number, dy: number) => { const a = pt(u, M - 1), c = world(rings[M - 1].c); return a.add(a.clone().sub(c).setY(0).normalize().multiplyScalar(r * H)).add(v3(0, dy * H, 0)); }; const cf = o.cuff ?? 0; const prof: [number, number][] = cf ? [[0, 0], [0.004, 0.004], [0.012, 0], [0.012, -cf], [0.002, -cf]] : [[0, 0], [0.0015, 0.003], [-0.004, 0.003], [-0.006, -0.03]];
        g.grid(K, prof.length - 1, (u, v) => { const q = prof[Math.round(v * (prof.length - 1))]; return top(u, q[0], q[1]); }, { w: (_u, _v, p) => wt(p), flip: true });
      }, 'foot_' + s, 60);
      // sole: plan outline of the upper, extruded to the floor
      const zs: number[] = [], hw: [number, number][] = [], ns2 = this.low ? 6 : 14, zMin = Math.min(...loc.filter(p => p.y < -footH * 0.4).map(p => p.z)) - out, zMax = tip + out + 0.004 * H + (o.pointy ?? 0) * 0.05 * H; for (let i = 0; i <= ns2; i++) { const e = i / ns2, z = lerp(zMin, zMax, e); zs.push(z); const f = loc.filter(p => Math.abs(p.z - clamp(z, zMin + 0.012, tip - 0.018 * H)) < 0.014 * H && p.y < -footH * 0.35); let a = Math.min(...f.map(p => p.x)), b = Math.max(...f.map(p => p.x)); if (!isFinite(a)) { a = -0.02; b = 0.02; } const end = Math.sqrt(Math.max(0, 1 - Math.pow(Math.max((0.13 - e) / 0.13, (e - 0.84) / 0.16, 0), 2))), c = (a + b) / 2, h2 = (b - a) / 2 + out; const pk = 1 - 0.45 * (o.pointy ?? 0) * smooth(0.6, 1, e); hw.push([c - h2 * end * pk - 0.001, c + h2 * end * pk + 0.001]); }
      const outl: [number, number][] = [...zs.map((z, i) => [hw[i][1], z] as [number, number]), ...[...zs].reverse().map((z, i) => [hw[ns2 - i][0], z] as [number, number])];
      this.build(name + ' sole', sole, g => { const n = outl.length, lip = 0.0035 * H, topY = -footH + 0.011 * H, bot = -footH - o.soleH * H; const cx = outl.reduce((a, p) => a + p[0], 0) / n, cz = outl.reduce((a, p) => a + p[1], 0) / n; const arch = (z: number) => { const e = (z - zMin) / (zMax - zMin); return e > 0.28 && e < 0.62 ? (o.heel ?? 0.35) * o.soleH * H * smooth(0.28, 0.32, e) * smooth(0.62, 0.52, e) : 0; };
        const P = (i: number, lvl: number) => { const q = outl[((i % n) + n) % n], dx = q[0] - cx, dz = q[1] - cz, l = Math.hypot(dx, dz) || 1, k = lvl === 0 ? 0 : lvl === 1 ? lip : lvl === 2 ? lip : lip * 0.4; const y = lvl === 0 ? topY : lvl === 1 ? topY - 0.002 * H : bot + arch(q[1]) + (lvl === 2 ? 0.003 * H : 0); return world(v3(q[0] + (dx / l) * k, y, q[1] + (dz / l) * k)); };
        g.grid(n, 3, (u, v) => P(Math.round(u * n), Math.round(v * 3)), { w: (_u, _v, p) => wt(p), flip: true });
        const rows = ns2; g.grid(1, rows, (u, v) => { const i = Math.round(v * rows); return P(u ? i : 2 * rows + 1 - i, 3); }, { w: (_u, _v, p) => wt(p), flip: true }); }, 'foot_' + s, 40);
      if (o.laces && !this.low) this.build(name + ' laces', { type: 'canvas', color: '#d8d4c8', color2: '#a8a498' }, g => { const top = Math.min(M - 1, nf + fan + Math.min(ns, 5)), start = nf - 3; for (let j = start; j < top - 1; j += 1) { if (j > nf && j < nf + fan) continue; const a = pt(1 / K * 1.2, j).lerp(pt(1 / K, j), 0), b = pt(1 - 1 / K, j), k = 0.0022 * H; const mid = pt(0, j).add(v3(0, 0.002 * H, 0)).addScaledVector(fw, 0.002 * H); g.tube([a, mid, b], () => k, 5, { w: (_t, p) => wt(p) }); } }, 'foot_' + s);
      if (o.cap) this.build(name + ' toe cap', o.cap, g => g.grid(K, 4, (u, v) => { const j = Math.round(v * 3); const c = rings[0]; if (v > 0.8) { return world(c.c.clone().add(v3(0, -0.002, out + 0.009 * H + (o.pointy ?? 0) * 0.05 * H))); } const p = pt(u, 3 - Math.min(3, j)), q = world(rings[3 - Math.min(3, j)].c); return p.add(p.clone().sub(q).normalize().multiplyScalar(0.0025 * H)); }, { w: (_u, _v, p) => wt(p) }), 'foot_' + s, 60);
      for (let i = 0; i < ids.length; i++) { const v = ids[i]; if (T[v] > topT + 0.05 || loc[i].y < Math.max(0, yTop - 0.02)) this.covered[v] = 1; }
    }
  }
  /** chunky boots: chamfered foot box, faceted shaft, thick (optionally treaded) sole */
  private blockShoe(name: string, up: MatInst, sole: MatInst, o: Parameters<Fit['shoe']>[3]) {
    const H = this.H, out = ((o.out ?? 0.006) + 0.006) * H;
    for (const s of ['l', 'r'] as const) {
      const sg = s === 'l' ? 1 : -1, T = this.h.fields.legT, an = this.joint('foot_' + s), ball = this.joint('ball_' + s), fw = ball.clone().sub(an).setY(0).normalize(), sd = v3(0, 1, 0).cross(fw), gy = this.b.ground, ids: number[] = [];
      for (let i = 0; i < this.h.bodyVerts; i++) if (T[i] > 1.9 && this.h.base[i * 3] * sg > 0 && this.arm(i) < 0.4) ids.push(i);
      const loc = ids.map(i => { const p = this.P(i), d = p.clone().sub(an); return v3(d.dot(sd), p.y - gy, d.dot(fw)); }), z0 = Math.min(...loc.map(p => p.z)) - out, z1 = Math.max(...loc.map(p => p.z)) + out + (o.pointy ?? 0) * 0.07 * H, x0 = Math.min(...loc.map(p => p.x)) - out, x1 = Math.max(...loc.map(p => p.x)) + out, cx = (x0 + x1) / 2, hw = (x1 - x0) / 2, ah = an.y - gy, toe = Math.max(...loc.filter(p => p.z > z1 - 0.06 * H).map(p => p.y)) + out * 0.8;
      const W = (x: number, y: number, z: number) => an.clone().setY(gy).addScaledVector(sd, x).addScaledVector(fw, z).add(v3(0, y, 0)), F = this.bone('foot_' + s), Bn = this.bone('ball_' + s), C = this.bone('calf_' + s), bz = ball.clone().sub(an).dot(fw);
      const wt = (p: Vector3): W4 => { const d = p.clone().sub(an), q = smooth(bz - 0.03 * H, bz + 0.03 * H, d.dot(fw)), c = smooth(0.0, 0.05 * H, d.y); return [[Bn, q * (1 - c)], [F, (1 - q) * (1 - c)], [C, c]]; };
      const loft = (g: Builder, R: Vector3[][], capA: boolean, capB: boolean) => { const n = R[0].length; let L = 0; const rows = R.map((r, j) => { if (j) L += r[0].distanceTo(R[j - 1][0]); let u = 0; return Array.from({ length: n + 1 }, (_, i) => { const id = g.vert(r[i % n], u, L, wt(r[i % n])); u += r[i % n].distanceTo(r[(i + 1) % n]); return id; }); }); const i0 = g.idx.length; for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < n; i++) g.quad(rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]); for (const [r, f, on] of [[R[0], true, capA], [R[R.length - 1], false, capB]] as [Vector3[], boolean, boolean][]) if (on) { const id = r.map(p => g.vert(p, p.x, p.z, wt(p))); for (let i = 1; i + 1 < n; i++) f ? g.tri(id[0], id[i + 1], id[i]) : g.tri(id[0], id[i], id[i + 1]); }
        let vol = 0; const v = (i: number) => v3(g.pos[i * 3], g.pos[i * 3 + 1], g.pos[i * 3 + 2]), c = v(g.idx[i0]); for (let i = i0; i < g.idx.length; i += 3) vol += v(g.idx[i]).sub(c).dot(v(g.idx[i + 1]).sub(c).cross(v(g.idx[i + 2]).sub(c))); if (vol < 0) for (let i = i0; i < g.idx.length; i += 3) [g.idx[i + 1], g.idx[i + 2]] = [g.idx[i + 2], g.idx[i + 1]]; };
      const pt = o.pointy ?? 0, sec = (e: number, w: number, h: number) => { const z = lerp(z0, z1, e), a = hw * w; return [W(cx + a, 0, z), W(cx + a, h * 0.55, z), W(cx + a * 0.68, h, z), W(cx - a * 0.68, h, z), W(cx - a, h * 0.55, z), W(cx - a, 0, z)]; };
      const inst = Math.max(ah * 1.02, toe * 1.35), foot = [sec(0, 0.62, inst * 0.75), sec(0.09, 0.84, inst), sec(0.42, 0.86, inst), sec(0.66, 0.97, lerp(toe, inst, 0.35)), sec(0.86, 1 - 0.35 * pt, toe), sec(1, 0.74 - 0.45 * pt, toe * 0.6)];
      const ts: number[] = [], top = Math.min(o.shaft, 1.93), n = Math.max(1, Math.round((1.93 - top) / 0.22)); for (let i = 0; i <= n; i++) ts.push(lerp(1.97, top, i / n)); const K = 8, rings = ts.map((t, j) => { const r = this.limbRing(s, 'leg', t, K, 0), k = j / ts.length; return Array.from({ length: K }, (_, i) => { const a = (i / K) * Math.PI * 2, R = r.r[i] + out * 1.15 + (o.flare ?? 0) * H * k * k; return r.c.clone().addScaledVector(r.x, Math.sin(a) * R).addScaledVector(r.z, Math.cos(a) * R); }); });
      const last = rings[rings.length - 1], cn = last.reduce((a, p) => a.add(p), v3()).divideScalar(K), rim = (k: number, dy: number) => last.map(p => p.clone().sub(cn).multiplyScalar(k).add(cn).add(v3(0, dy * H, 0)));
      this.build(name, up, g => { loft(g, foot, true, true); loft(g, [rings[0].map(p => p.clone().add(v3(0, -0.03 * H, 0))), ...rings, ...(o.cuff ? [rim(1.0, 0.004), rim(1.16, 0.004), rim(1.2, -o.cuff), rim(1.02, -o.cuff - 0.004), rim(1.0, 0.006), rim(0.86, 0.002)] : [rim(1.05, 0.002), rim(1.05, 0.014), rim(0.88, 0.014)]), rim(0.84, -0.03)], false, false); }, 'foot_' + s, 12);
      const so = Math.max(o.soleH, 0.02) * H; this.build(name + ' sole', sole, g => { const q = (e: number, w: number): [number, number] => [w * hw, lerp(z0, z1, e)], hf = [q(-0.02, 0.6), q(0.07, 0.96), q(0.4, 0.94), q(0.68, 1.07), q(0.88, 1.03 - 0.36 * pt), q(1.02, 0.7 - 0.45 * pt)], ol = [...hf.map(([x, z]) => [cx + x, z]), ...[...hf].reverse().map(([x, z]) => [cx - x, z])]; const lay = (y: number, k = 1) => ol.map(([x, z]) => W(cx + (x - cx) * k, y, z)); loft(g, [lay(0.012 * H), lay(-so * (o.tread ? 0.45 : 1), 0.97)], true, true);
        const lug = (z: number, len: number, w: number, y0: number, y1: number) => loft(g, [[W(cx - w, y0, z), W(cx + w, y0, z), W(cx + w, y0, z + len), W(cx - w, y0, z + len)], [W(cx - w * 0.96, y1, z + 0.002), W(cx + w * 0.96, y1, z + 0.002), W(cx + w * 0.96, y1, z + len - 0.002), W(cx - w * 0.96, y1, z + len - 0.002)]], false, true);
        if (o.tread) for (let i = 0; i < 6; i++) { const e = 0.02 + i * 0.162; if (i === 2) continue; lug(lerp(z0, z1, e), (z1 - z0) * 0.115, hw * [0.88, 0.98, 1, 1.0, 1.06, 0.92][i], -so * 0.4, -so); } else if ((o.heel ?? 0) > 0.6) lug(z0, (z1 - z0) * 0.3, hw * 0.86, -so * 0.4, -so * 1.0); }, 'foot_' + s, 12);
      if (o.laces) this.build(name + ' laces', { type: 'canvas', color: '#b9b2a0', color2: '#8a8474' }, g => { const m = Math.min(4, 1 + n); for (let i = 0; i < 2; i++) { const e = lerp(0.5, 0.64, i), y = lerp(inst, lerp(toe, inst, 0.35), (e - 0.42) / 0.24) + 0.004 * H; g.m.identity(); loft(g, [-1, 1].map(q => [W(cx + q * hw * 0.5, y - 0.006 * H, lerp(z0, z1, e)), W(cx + q * hw * 0.5, y + 0.006 * H, lerp(z0, z1, e)), W(cx + q * hw * 0.5, y + 0.002 * H, lerp(z0, z1, e) + 0.014 * H), W(cx + q * hw * 0.5, y - 0.01 * H, lerp(z0, z1, e) + 0.014 * H)]), true, true); } if (top < 1.85) for (let i = 0; i < m; i++) { const r = this.limbRing(s, 'leg', lerp(1.9, top + 0.05, i / Math.max(1, m - 1)), K, 0), R = r.r[0] + out * 1.15; loft(g, [-1, 1].map(q => [[0, -0.007], [0.008, -0.007], [0.008, 0.007], [0, 0.007]].map(([a, b]) => r.c.clone().addScaledVector(r.z, R + a * H).addScaledVector(r.x, q * R * 0.42).add(v3(0, b * H, 0)))), true, true); } }, 'foot_' + s, 12);
      if (o.cap) this.build(name + ' toe cap', o.cap, g => loft(g, [sec(0.8, 1.03 - 0.3 * pt, toe * 1.12), sec(0.9, 1.02 - 0.38 * pt, toe * 1.04), sec(1.015, 0.78 - 0.45 * pt, toe * 0.66)], true, true), 'ball_' + s, 12);
      for (let i = 0; i < this.h.bodyVerts; i++) if (T[i] > top + 0.06 && this.h.base[i * 3] * sg > 0) this.covered[i] = 1;
    }
  }
  // ---- head
  private hs?: { c: Vector3; R: Float32Array; Re: Float32Array };
  head() { if (this.hs) return this.hs; const e = this.joint('eye_l').add(this.joint('eye_r')).multiplyScalar(0.5), hd = this.joint('head'), top = this.joint('head_socket').y, c = v3(0, e.y + (top - e.y) * (this.h.kind === 'block' ? -0.06 : 0.18), hd.z * 0.55 + e.z * 0.2 + (this.zBack() * 0.25)); const NA = 48, NE = 25, R = new Float32Array(NA * NE), Re = new Float32Array(NA * NE); const ear = this.h.targetMask(['l-ear-scale-incr', 'r-ear-scale-incr']); const vs: [Vector3, boolean][] = []; for (let i = 0; i < this.h.bodyVerts; i += 1) if (this.h.fields.headW[i] > 0.4) vs.push([this.P(i).sub(c), ear[i] > 0.15]); for (const p of earHull(this.b)) vs.push([p.sub(c), true]);
    for (let j = 0; j < NE; j++) for (let i = 0; i < NA; i++) { const a = (i / NA) * Math.PI * 2, el = (j / (NE - 1) - 0.5) * Math.PI, d = v3(Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el)); let m = 0, me = 0; for (const [p, ie] of vs) { const l = p.length(), k = p.dot(d) / l; if (k < 0.93) continue; const q = l * (0.15 + 0.85 * smooth(0.93, 0.995, k)); if (!ie && q > m) m = q; if (q > me) me = q; } R[j * NA + i] = m || 0.09 * this.H; Re[j * NA + i] = me || 0.09 * this.H; }
    for (const A of [R, Re]) for (let it = 0; it < 3; it++) { const o = A.slice(); for (let j = 0; j < NE; j++) for (let i = 0; i < NA; i++) { const n = [o[j * NA + ((i + 1) % NA)], o[j * NA + ((i + NA - 1) % NA)], o[Math.min(NE - 1, j + 1) * NA + i], o[Math.max(0, j - 1) * NA + i]]; A[j * NA + i] = Math.max(o[j * NA + i] * 0.99, (o[j * NA + i] * 2 + n[0] + n[1] + n[2] + n[3]) / 6); } } return (this.hs = { c, R, Re }); }
  private zBack() { let m = 1e9; for (let i = 0; i < this.h.bodyVerts; i++) if (this.h.fields.headW[i] > 0.7) m = Math.min(m, this.b.pos[i * 3 + 2]); return m; }
  headR(az: number, el: number, ears = false) { const s = this.head(), A = ears ? s.Re : s.R, NA = 48, NE = 25, x = ((az / (Math.PI * 2)) % 1 + 1) % 1 * NA, y = clamp((el / Math.PI + 0.5) * (NE - 1), 0, NE - 1), i = Math.floor(x), j = Math.min(NE - 2, Math.floor(y)), f = x - i, g = y - j, at = (a: number, b: number) => A[b * NA + (a % NA)]; return lerp(lerp(at(i, j), at(i + 1, j), f), lerp(at(i, j + 1), at(i + 1, j + 1), f), g); }
  /** point above the scalp. az 0 = face, el 90deg = crown */
  headP(az: number, el: number, out: number, ears = false) { const r = this.headR(az, el, ears) + out * this.H; return this.head().c.clone().add(v3(Math.sin(az) * Math.cos(el) * r, Math.sin(el) * r, Math.cos(az) * Math.cos(el) * r)); }
  /** dome from the rim el0(az) to the crown */
  dome(name: string, m: MatInst, el0: (az: number) => number, out: number | ((az: number, el: number) => number), o: { thick?: number; nu?: number; nv?: number; az?: [number, number]; el1?: number; ears?: boolean; crease?: number; band?: number } = {}) {
    const [a0, a1] = o.az ?? [-Math.PI, Math.PI], full = a1 - a0 > 6.28, top = o.el1 ?? Math.PI / 2 - 0.001, f = typeof out === 'number' ? () => out : out;
    return this.build(name, m, g => g.shell(o.nu ?? (this.low ? 14 : 36), o.nv ?? (this.low ? 5 : 12), (u, v) => { const az = lerp(a0, a1, u), el = lerp(el0(az), o.band !== undefined ? el0(az) + o.band : top, v); return this.headP(az, el, f(az, el), o.ears ?? true); }, (o.thick ?? 0.003) * this.H, { closedU: full }), 'head', o.crease ?? 45);
  }
  /** elevation angle (from the head centre) of a world height, at the face */
  elAt(y: number) { const c = this.head().c; let el = 0; for (let k = 0; k < 6; k++) el = Math.atan2(y - c.y, Math.cos(el) * this.headR(0, el)); return clamp(el, -1.2, 1.2); }
  get jointBaseBall() { return 1.05; }
  /** run fn in the bind frame of a bone or socket */
  onBone(g: Builder, bone: string, fn: () => void, s = 1) { const b = this.b.bones[this.bone(bone)]; g.push(m => { m.compose(b.bindPos, b.bindRot, v3(s, s, s)); }); fn(); g.pop(); }
  q(bone: string): Quaternion { return this.b.bones[this.bone(bone)].bindRot; }
}

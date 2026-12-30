/**
 * Shared parts of the sci-fi wardrobe.
 *
 * panels()  a surface divided into cells. Every cell belongs to a "skin" (shell, visor, trim ...) that is lifted off the surface by its own amount, and
 *           walls close the steps between them. A visor is therefore cut out of the helmet along its edges: nothing overlaps, nothing flickers.
 * Helm      a helmet around any head: a rounded box that never comes closer to the skull than `gap`, addressed by azimuth and rows.
 * faceSheet the same for visors and masks that only cover a part of the face.
 * Torso     how far the chest and everything worn on it reaches, so that hard plates can lie on top; plate() builds one.
 * Limb      the same for arms and legs; limbArmour(), jointCap() and pauldron() build on it.
 * emblem()  flat marks without any picture.
 */
import { Matrix4, type Vector3 } from 'three';
import type { MatInst } from './types';
import type { Fit } from './fit';
import { Builder, v3, type W4 } from './geo';
import { clamp, lerp } from './rng';
import { around, wornRing } from './garments-zone';

const PI = Math.PI;
/** name, material and distance from the surface (metres, before scaling) */
export type Skin = [name: string, m: MatInst, lift: number];

/** `cell(i, j)` returns the index of a skin, or -1 for a hole. `at(a, j, lift)`: a = column position, j = row, whole numbers at the rows */
export function panels(f: Fit, o: { cols: number[]; nv: number; closed: boolean; at: (a: number, j: number, lift: number) => Vector3; cell: (i: number, j: number) => number; skins: Skin[]; thick?: number; /** also build the inside, for shells one can look into */ inner?: boolean; bone?: string; w?: W4; crease?: number }) {
  const s = f.low ? 1 : 3, nu = (o.cols.length - 1) * s, nv = o.nv * s, thick = o.thick ?? 0.006, col = (x: number) => { const i = Math.min(o.cols.length - 2, Math.floor(x / s)); return lerp(o.cols[i], o.cols[i + 1], x / s - i); };
  const own = (i: number, j: number) => { if (o.closed) i = (i + nu) % nu; return i < 0 || j < 0 || i >= nu || j >= nv ? -1 : o.cell(Math.floor(i / s), Math.floor(j / s)); }, liftOf = (k: number) => (k < 0 ? -thick : o.skins[k][2]);
  const mid = o.cols[o.cols.length >> 1], len = [0]; for (let j = 1; j <= nv; j++) len.push(len[j - 1] + o.at(mid, j / s, 0).distanceTo(o.at(mid, (j - 1) / s, 0)));
  o.skins.forEach(([name, m], k) => f.build(name, m, g => {
    const seen = new Map<string, number>(), vert = (i: number, j: number, lift: number, side = 0) => { const key = `${i}|${j}|${lift}|${side}`; let v = seen.get(key); if (v === undefined) seen.set(key, (v = g.vert(o.at(col(i), j / s, lift), col(i) * 0.13 * f.H, len[j] + (side ? lift * f.H : 0), o.w))); return v; };
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { if (own(i, j) !== k) continue; const L = liftOf(k), q: [number, number][] = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], next = [own(i, j - 1), own(i + 1, j), own(i, j + 1), own(i - 1, j)];
      g.quad(vert(...q[0], L), vert(...q[1], L), vert(...q[2], L), vert(...q[3], L)); if (o.inner) g.quad(vert(...q[3], -thick), vert(...q[2], -thick), vert(...q[1], -thick), vert(...q[0], -thick));
      for (let e = 0; e < 4; e++) { const lo = o.inner && next[e] !== k ? -thick : liftOf(next[e]); /* with an inside, every skin is a closed piece of its own */ if (lo >= L || (e === 2 && j === nv - 1 && o.closed)) continue; const a = q[e], b = q[(e + 1) % 4]; g.quad(vert(...a, lo, 1), vert(...b, lo, 1), vert(...b, L, 1), vert(...a, L, 1)); } }
  }, o.bone ?? 'head', o.crease ?? 35));
}

// ---- helmets -------------------------------------------------------------------------------
/** height of a row in front, at the ears and behind: 0 = eyes, 1.57 = crown, -0.95 = under the chin */
export type Row = [front: number, side: number, back: number];
export interface HelmSpec { /** columns of one half, 0 = face, PI = back. Start with 0 for an edge down the middle, above 0 for a flat centre */ half: number[]; rows: Row[];
  /** size against the head: width, front, back, top, bottom */ w?: number; f?: number; b?: number; t?: number; d?: number; /** 2 = egg, 4 = box */ box?: number; gap?: number; /** extra metres anywhere */ bump?: (az: number, r: number) => number }
export class Helm {
  readonly S: number; private e: number; private dim: number[];
  constructor(readonly f: Fit, readonly o: HelmSpec) {
    this.S = f.H * f.b.headScale; this.e = f.elAt(f.joint('eye_l').y); const most = (az: number, a: number, b: number) => { let m = 0; for (let i = 0; i <= 6; i++) { const el = lerp(a, b, i / 6); m = Math.max(m, f.headR(az, el, true) * Math.cos(el)); } return m; };
    this.dim = [Math.max(most(PI / 2, -0.5, 0.5), most(-PI / 2, -0.5, 0.5)) * (o.w ?? 1.04), most(0, -0.6, 0.5) * (o.f ?? 1.04), most(PI, -0.3, 0.6) * (o.b ?? 1.06), f.headR(0, PI / 2) * (o.t ?? 1.06), f.headR(0, -1) * 0.95 * (o.d ?? 1.05)];
  }
  /** elevation of a row value */
  el(r: number) { return r >= 0 ? this.e + (r * (PI / 2 - this.e)) / (PI / 2) : this.e + (r * (0.95 + this.e)) / 0.95; }
  row(az: number, j: number) { const R = this.o.rows, i = Math.min(R.length - 2, Math.max(0, Math.floor(j))), c = Math.cos(az), at = (r: Row) => (c > 0 ? lerp(r[1], r[0], c) : lerp(r[1], r[2], -c)); return lerp(at(R[i]), at(R[i + 1]), j - i); }
  /** point on the helmet, `out` metres off its surface */
  p(az: number, r: number, out = 0): Vector3 {
    const { f, o } = this, el = clamp(this.el(r), -1.5, PI / 2), [W, F, B, T, D] = this.dim, n = o.box ?? 2.6, x = Math.sin(az) * Math.cos(el), y = Math.sin(el), z = Math.cos(az) * Math.cos(el);
    const form = (Math.abs(x / W) ** n + Math.abs(y / (y > 0 ? T : D)) ** n + Math.abs(z / (z > 0 ? F : B)) ** n) ** (-1 / n), R = Math.max(form, f.headR(az, el, true) + (o.gap ?? (f.low ? 0.016 : 0.01)) * this.S) + ((o.bump?.(az, r) ?? 0) + out) * this.S;
    return f.head().c.clone().add(v3(x * R, y * R, z * R));
  }
  /** `cell(k, j)`: k counts from the middle of the face to the back, on both sides */
  shell(skins: Skin[], cell: (k: number, j: number, side: number) => number, x: { thick?: number; inner?: boolean } = {}) {
    const h = this.o.half, keel = h[0] === 0, pos = keel ? h.slice(1) : h, cols = [...[...pos].reverse().map(a => -a), ...(keel ? [0] : []), ...pos], n = pos.length;
    panels(this.f, { cols, nv: this.o.rows.length - 1, closed: true, at: (a, j, l) => this.p(a, this.row(a, j), l), cell: (i, j) => { const right = i >= n; return cell(keel ? (right ? i - n : n - 1 - i) : Math.abs(i - (n - 1)), j, right ? 1 : -1); }, skins, ...x });
  }
  /** run fn in a frame on the helmet: +Z away from it, +Y up, in metres */
  on(g: Builder, az: number, r: number, out: number, fn: () => void, tilt = 0.8) { const q = this.p(az, r, out); g.at(q.x, q.y, q.z, -this.el(r) * tilt, az, 0, fn, this.S); }
  pair(g: Builder, az: number, r: number, out: number, fn: (s: 1 | -1) => void, tilt = 0.8) { for (const s of [1, -1] as const) this.on(g, s * az, r, out, () => fn(s), tilt); }
  /** thin rod along the surface */
  line(g: Builder, pts: [az: number, r: number][], out: number, radius: number, n = 8) { const P = Array.from({ length: n + 1 }, (_, i) => { const x = (i / n) * (pts.length - 1), k = Math.min(pts.length - 2, Math.floor(x)); return this.p(lerp(pts[k][0], pts[k + 1][0], x - k), lerp(pts[k][1], pts[k + 1][1], x - k), out); }); g.tube(P, () => radius * this.S, 6, { keep: true }); }
  /** flexible collar between the lower rim and the shoulders */
  seal(m: MatInst, out = 0.02) {
    const f = this.f, NU = f.low ? 14 : 32, o = Math.max(out, f.wear.torsoMax + 0.006), hd = f.bone('head'), nk = f.bone('neck_01'), sp = f.bone('spine_03');
    f.build('Neck seal', m, g => g.shell(NU, 3, (u, v) => { const az = u * PI * 2, a = f.anchor(5.5, az), low = f.P(a).addScaledVector(f.N(a), o * f.H), top = this.p(az, this.row(az, 0) + 0.05, -0.004); return low.lerp(top, v); }, 0.005 * f.H, { closedU: true, w: (_u, v): W4 => [[hd, v], [sp, (1 - v) * 0.6], [nk, (1 - v) * 0.4]] }), 'neck_01', 50);
  }
}

// ---- visors and masks ----------------------------------------------------------------------
/** a curved sheet in front of the face. Rows are metres above the eyes on a normal head: [in the middle, at the outer edge]; `k` as in Helm.shell */
export class FaceSheet {
  readonly k: number; readonly e: number;
  constructor(readonly f: Fit, readonly o: { half: number[]; rows: [number, number][]; out: number; size?: number; /** extra distance in the middle */ bulge?: number }) { const l = f.joint('eye_l'); this.k = (l.x * (o.size ?? 1)) / 0.031; this.e = f.elAt(l.y); }
  get edge() { return this.o.half[this.o.half.length - 1]; }
  p(az: number, y: number, out = 0): Vector3 { const f = this.f, R = f.headR(0, this.e), el = this.e + (y * this.k) / R, t = Math.min(1, Math.abs(az) / this.edge); return f.headP(az, el, this.o.out + (this.o.bulge ?? 0) * (1 - t * t) + out, Math.abs(az) > 1.25); }
  y(az: number, j: number) { const R = this.o.rows, i = Math.min(R.length - 2, Math.max(0, Math.floor(j))), t = Math.min(1, Math.abs(az) / this.edge), at = (r: [number, number]) => lerp(r[0], r[1], t); return lerp(at(R[i]), at(R[i + 1]), j - i); }
  sheet(skins: Skin[], cell: (k: number, j: number, side: number) => number, thick = 0.004) {
    const h = this.o.half, keel = h[0] === 0, pos = keel ? h.slice(1) : h, cols = [...[...pos].reverse().map(a => -a), ...(keel ? [0] : []), ...pos], n = pos.length;
    panels(this.f, { cols, nv: this.o.rows.length - 1, closed: false, inner: true, thick, at: (a, j, l) => this.p(a, this.y(a, j), l), cell: (i, j) => cell(keel ? (i >= n ? i - n : n - 1 - i) : Math.abs(i - (n - 1)), j, i >= n ? 1 : -1), skins });
  }
  on(g: Builder, az: number, y: number, out: number, fn: () => void) { const q = this.p(az, y, out); g.at(q.x, q.y, q.z, 0, az * 0.9, 0, fn, this.f.H * this.k); }
  /** arms to the ears */
  arms(m: MatInst, y0: number, y1: number) { const f = this.f, W = this.edge; f.build('Side arms', m, g => { for (const s of [-1, 1]) g.shell(3, 1, (u, v) => { const x = s > 0 ? u : 1 - u, az = lerp(W - 0.05, 1.66, x); return this.p(s * az, lerp(y0 + 0.004 * x, y1 - 0.004 * x, v), az > 1.3 ? 0 : -0.001); }, 0.005 * f.H); }, 'head', 40); }
  /** band around the back of the head */
  strap(m: MatInst, y: number, h: number) { const f = this.f, W = this.edge, R = f.headR(0, this.e), n = f.low ? 14 : 30; f.build('Strap', m, g => g.shell(n, 1, (u, v) => { const az = lerp(W - 0.03, 2 * PI - W + 0.03, u); return f.headP(az, this.e + ((y + (v - 0.5) * h) * this.k) / R + 0.12 * Math.sin(u * PI), 0.011, true); }, 0.003 * f.H), 'head', 60); }
}

// ---- hard plates on the torso --------------------------------------------------------------
export class Torso {
  private cz: number; private tris: Float32Array[] = []; private cut = new Map<number, number[]>();
  constructor(readonly f: Fit) {
    const c = f.anchor(4, 0), d = f.anchor(4, PI); this.cz = (f.P(c).z + f.P(d).z) / 2; const skip = new Set(f.b.bones.flatMap((b, i) => (/^(upperarm|lowerarm|hand|thumb|index|middle|ring|pinky|head|jaw|eye)/.test(b.name) ? [i] : []))), h = f.h, P = f.b.pos;
    const add = (A: ArrayLike<number>, a: number, b: number, e: number) => this.tris.push(new Float32Array([a, b, e].flatMap(i => [A[i * 3], A[i * 3 + 1], A[i * 3 + 2]])));
    for (let i = 0; i < h.bodyQuads.length; i += 4) { const q = [0, 1, 2, 3].map(k => h.bodyQuads[i + k]); if (q.some(v => h.fields.armW[v] > 0.45 || h.fields.headW[v] > 0.4)) continue; add(P, q[0], q[1], q[2]); add(P, q[0], q[2], q[3]); }
    for (const p of [...(f.wear.parts ?? []), ...f.parts]) for (let i = 0; i < p.index.length; i += 3) { const v = [p.index[i], p.index[i + 1], p.index[i + 2]]; if (!v.some(x => skip.has(p.skinIndex[x * 4]))) add(p.position, v[0], v[1], v[2]); }
  }
  /** outline of everything at one height, as segments x,z,x,z */
  private slice(y: number) { const key = Math.round(y * 500); let s = this.cut.get(key); if (s) return s; s = []; y = key / 500 + 1e-5; for (const t of this.tris) { const q: number[] = []; for (let k = 0; k < 3; k++) { const a = k * 3, b = ((k + 1) % 3) * 3, ya = t[a + 1] - y, yb = t[b + 1] - y; if (ya * yb < 0) { const w = ya / (ya - yb); q.push(lerp(t[a], t[b], w), lerp(t[a + 2], t[b + 2], w) - this.cz); } } if (q.length === 4) s.push(...q); } this.cut.set(key, s); return s; }
  private ray(az: number, y: number) { const s = this.slice(y), dx = Math.sin(az), dz = Math.cos(az); let m = 0; for (let i = 0; i < s.length; i += 4) { const ex = s[i + 2] - s[i], ez = s[i + 3] - s[i + 1], det = ex * dz - ez * dx; if (Math.abs(det) < 1e-9) continue; const w = (s[i + 1] * dx - s[i] * dz) / det; if (w < -0.001 || w > 1.001) continue; m = Math.max(m, (s[i] + ex * w) * dx + (s[i + 1] + ez * w) * dz); } return m; }
  /** distance from the middle of the body to the outside, with a little margin all around so that facets do not poke through */
  r(az: number, y: number) { const h = 0.012 * this.f.H; let m = 0; for (const a of [-0.1, 0, 0.1]) for (const d of [-h, 0, h]) m = Math.max(m, this.ray(az + a, y + d)); return m; }
  p(az: number, yb: number, out: number) { const y = this.f.yOf(yb), r = this.r(az, y) + out * this.f.H; return v3(Math.sin(az) * r, y, this.cz + Math.cos(az) * r); }
}
/**
 * One thick plate with sloping edges. `at(u, v)` gives azimuth and height (neutral space) for u across, v up; u grows with the azimuth.
 * It moves with one place of the body (`bone` or the height of its middle), as hard things do.
 */
export function plate(f: Fit, T: Torso, name: string, m: MatInst, o: { at: (u: number, v: number) => [az: number, y: number]; out?: number; raise?: number | ((u: number, v: number) => number); nu?: number; nv?: number; bevel?: number; bone?: string }) {
  const b = o.bevel ?? 0.09, nu = (o.nu ?? 4) * (f.low ? 1 : 2), nv = (o.nv ?? 2) * (f.low ? 1 : 2), edge = (x: number, n: number) => { const i = x * (n + 2); return i <= 1 ? b * i : i >= n + 1 ? 1 - b * (n + 2 - i) : lerp(b, 1 - b, (i - 1) / n); }, ramp = (x: number, n: number) => clamp(Math.min(x, 1 - x) * (n + 2), 0, 1), c = o.at(0.5, 0.5), w: W4 = o.bone ? [[f.bone(o.bone), 1]] : f.weights(f.anchor(c[1], c[0]));
  f.build(name, m, g => g.shell(nu + 2, nv + 2, (u, v) => { const x = edge(u, nu), y = edge(v, nv), [az, yb] = o.at(x, y); return T.p(az, yb, (o.out ?? 0.008) + Math.min(ramp(u, nu), ramp(v, nv)) * (typeof o.raise === 'function' ? o.raise(x, y) : o.raise ?? 0.014)); }, 0.006 * f.H, { w: () => w }), 'spine_03', 30);
}
/** run fn on top of everything worn at this place, in metres, +Z outwards; rigid like a plate */
export function onTorso(f: Fit, T: Torso, g: Builder, az: number, yb: number, out: number, fn: () => void, bone?: string) { const q = T.p(az, yb, out), n = g.count, w = bone ? [[f.bone(bone), 1] as [number, number]] : f.weights(f.anchor(yb, az)); g.at(q.x, q.y, q.z, 0, az, 0, fn, f.H); for (let i = n; i < g.count; i++) for (let k = 0; k < 4; k++) { g.si[i * 4 + k] = w[k]?.[0] ?? 0; g.sw[i * 4 + k] = w[k]?.[1] ?? 0; } }

/** both sides at once: `at` describes the left one */
export function plates(f: Fit, T: Torso, name: string, m: MatInst, o: Parameters<typeof plate>[4]) { plate(f, T, name, m, o); plate(f, T, name, m, { ...o, at: (u, v) => { const [a, y] = o.at(1 - u, v); return [-a, y]; }, raise: typeof o.raise === 'function' ? (u, v) => (o.raise as (u: number, v: number) => number)(1 - u, v) : o.raise }); }
/** pouch with a flap and a clip, standing on the ground plane of the current frame */
export function pouch(g: Builder, w: number, h: number, d: number) { g.at(0, 0, d / 2, 0, 0, 0, () => g.box(w, h, d, 0.006)); g.at(0, h * 0.32, d / 2 + 0.004, 0, 0, 0, () => g.box(w * 1.07, h * 0.42, d + 0.004, 0.005)); g.at(0, h * 0.08, d + 0.006, 0, 0, 0, () => g.box(w * 0.26, h * 0.2, 0.006, 0)); }
/** gas bottle or grenade standing upright, centre `d` in front of the surface */
export function canister(g: Builder, r: number, h: number, d = r) { g.at(0, -h / 2, d, 0, 0, 0, () => { g.cyl(r, r, h, 8, r * 0.25); g.at(0, h, 0, 0, 0, 0, () => g.cyl(r * 0.45, r * 0.4, r * 0.7, 6)); }); }

// ---- emblems: cut from thin sheet, so they need no picture and take any colour --------------
export const EMBLEMS = ['None', 'Hazard stripes', 'Cross', 'Skull', 'Wings', 'Chevrons', 'Number', 'Ring'];
const SKULL: [number, number][] = [[0, 0.44], [0.2, 0.41], [0.34, 0.26], [0.36, 0.04], [0.27, -0.14], [0.19, -0.18], [0.19, -0.4], [0.115, -0.4], [0.105, -0.29], [0.065, -0.29], [0.055, -0.4], [0, -0.4], [0, -0.2], [0.05, -0.17], [0, -0.05], [0, 0.015], [0.09, -0.06], [0.2, -0.05], [0.24, 0.05], [0.11, 0.11], [0, 0.045]];
const WING: [number, number][] = [[0.04, 0.2], [0.2, 0.3], [0.62, 0.34], [0.5, 0.2], [0.52, 0.13], [0.38, 0.06], [0.38, -0.02], [0.24, -0.06], [0.22, -0.14], [0.08, -0.12], [0.04, -0.2]];
const SEG = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abfgcd'];
/** `kind` = index in EMBLEMS, `s` = height in metres, drawn on the plane z = 0 of the current frame */
export function emblem(g: Builder, kind: number, s: number, num = 7) {
  const cut = (o: [number, number][]) => { for (const q of [1, -1]) g.extrude(o.map(([x, y]) => [q * x * s, y * s] as [number, number]), 0.006); }, one = (o: [number, number][]) => g.extrude(o.map(([x, y]) => [x * s, y * s] as [number, number]), 0.006);
  switch (Math.round(kind)) {
    case 1: for (const x of [-0.5, -0.12, 0.26]) one([[x - 0.12, -0.4], [x + 0.08, -0.4], [x + 0.4, 0.4], [x + 0.2, 0.4]]); break;
    case 2: one([[-0.14, 0.42], [-0.14, 0.14], [-0.42, 0.14], [-0.42, -0.14], [-0.14, -0.14], [-0.14, -0.42], [0.14, -0.42], [0.14, -0.14], [0.42, -0.14], [0.42, 0.14], [0.14, 0.14], [0.14, 0.42]]); break;
    case 3: cut(SKULL); break;
    case 4: cut(WING); one([[0, 0.34], [-0.07, 0.2], [0, -0.42], [0.07, 0.2]]); break;
    case 5: for (const y of [0.18, -0.14]) one([[0, y + 0.22], [-0.4, y - 0.08], [-0.4, y - 0.26], [0, y + 0.04], [0.4, y - 0.26], [0.4, y - 0.08]]); break;
    case 6: { const n = Math.max(0, Math.min(99, Math.round(num))), t = 0.13; [Math.floor(n / 10), n % 10].forEach((d, k) => { const x0 = k ? 0.32 : -0.32, bar = (x: number, y: number, w: number, h: number) => one([[x0 + x - w / 2, y - h / 2], [x0 + x + w / 2, y - h / 2], [x0 + x + w / 2, y + h / 2], [x0 + x - w / 2, y + h / 2]]); for (const c of SEG[d]) c === 'a' ? bar(0, 0.4, 0.5, t) : c === 'd' ? bar(0, -0.4, 0.5, t) : c === 'g' ? bar(0, 0, 0.24, t) : bar(c === 'b' || c === 'c' ? 0.185 : -0.185, c === 'b' || c === 'f' ? 0.17 : -0.17, t, 0.33); }); break; }
    case 7: for (let i = 0; i < 4; i++) { const a = (i * PI) / 2 + 0.16, P = (x: number, r: number): [number, number] => [Math.cos(x) * r, Math.sin(x) * r]; one([P(a, 0.42), P(a + 0.62, 0.42), P(a + 1.25, 0.42), P(a + 1.25, 0.29), P(a + 0.62, 0.29), P(a, 0.29)]); } one([[-0.09, 0], [0, -0.09], [0.09, 0], [0, 0.09]]); break;
  }
}

// ---- hard plates on arms and legs ----------------------------------------------------------
export type Side = 'l' | 'r'; export type LimbName = 'arm' | 'leg';
export const BOTH: Side[] = ['l', 'r'];
/** the outside of one limb with everything worn on it. `phi`: 0 = front, PI/2 = outside, PI = back, -PI/2 = inside; `t`: 0..1 upper half, 1..2 lower half */
export class Limb {
  private R: ReturnType<typeof wornRing>[]; private n = 7; readonly sg: 1 | -1;
  constructor(readonly f: Fit, readonly s: Side, readonly which: LimbName, readonly t0: number, readonly t1: number) {
    this.sg = s === 'l' ? 1 : -1; const raw = Array.from({ length: this.n + 1 }, (_, i) => wornRing(f, s, which, lerp(t0, t1, i / this.n))), K = raw[0].r.length;
    this.R = raw.map((q, i) => ({ ...q, r: Array.from({ length: K }, (_, k) => Math.max(q.r[k], ...[i - 1, i + 1].filter(j => raw[j]).map(j => raw[j].r[k] * 0.97 + q.r[k] * 0.03), (q.r[(k + 1) % K] + q.r[(k + K - 1) % K]) / 2)) }));
  }
  p(phi: number, t: number, out: number): Vector3 { const x = clamp((t - this.t0) / (this.t1 - this.t0), 0, 1) * this.n, i = Math.min(this.n - 1, Math.floor(x)), a = -this.sg * phi; return around(this.R[i], a, out * this.f.H).lerp(around(this.R[i + 1], a, out * this.f.H), x - i); }
  get bone() { const up = (this.t0 + this.t1) / 2 < 1; return (this.which === 'arm' ? (up ? 'upperarm_' : 'lowerarm_') : up ? 'thigh_' : 'calf_') + this.s; }
  /** frame on the limb: +Z outwards, +Y towards the body, metres; rigid */
  on(g: Builder, phi: number, t: number, out: number, fn: () => void) { const q = this.p(phi, t, out), y = this.p(phi, t - 0.12, out).sub(this.p(phi, t + 0.12, out)).normalize(), c = this.R[0].c.clone().lerp(this.R[this.n].c, (t - this.t0) / (this.t1 - this.t0)), z = q.clone().sub(c); z.addScaledVector(y, -z.dot(y)).normalize(); const M = new Matrix4().makeBasis(y.clone().cross(z), y, z).setPosition(q).scale(v3(this.f.H, this.f.H, this.f.H)), b = g.bone; g.bone = this.f.bone(this.bone); g.push(m => m.multiply(M)); fn(); g.pop(); g.bone = b; }
}
/**
 * A thick plate on a limb with sloping edges. `span` in `phi` (see Limb), `w`: how much of the span is used at the upper and at the lower end,
 * `cut` narrows both ends to cut the corners off, `ring` closes it all the way around.
 */
export function limbArmour(L: Limb, name: string, m: MatInst, o: { t: [number, number]; span: [number, number]; w?: [number, number]; cut?: number; out?: number; raise?: number | ((u: number, v: number) => number); nu?: number; nv?: number; bevel?: number; ring?: boolean }) {
  const { f, sg } = L, k = f.low ? 1 : 2, nu = (o.nu ?? 2) * k, nv = (o.nv ?? 1) * k, b = o.bevel ?? 0.14, edge = (x: number, n: number) => { const i = x * (n + 2); return i <= 1 ? b * i : i >= n + 1 ? 1 - b * (n + 2 - i) : lerp(b, 1 - b, (i - 1) / n); }, ramp = (x: number, n: number) => clamp(Math.min(x, 1 - x) * (n + 2), 0, 1), mid = (o.span[0] + o.span[1]) / 2, half = (o.span[1] - o.span[0]) / 2;
  const point = (u: number, v: number) => { const x = o.ring ? u : edge(u, nu), y = edge(v, nv), wide = o.ring ? 1 : lerp(o.w?.[0] ?? 1, o.w?.[1] ?? 1, y) * (1 - (o.cut ?? 0) * Math.max(0, Math.abs(2 * y - 1) - 0.5) * 2), phi = o.ring ? -sg * x * PI * 2 : mid + (sg > 0 ? 1 - 2 * x : 2 * x - 1) * half * wide; return L.p(phi, lerp(o.t[0], o.t[1], y), (o.out ?? 0.006) + Math.min(o.ring ? 1 : ramp(u, nu), ramp(v, nv)) * (typeof o.raise === 'function' ? o.raise(sg > 0 ? 1 - x : x, y) : o.raise ?? 0.012)); };
  const mine = (u: number, v: number) => { const q = point(u, v); if (L.which === 'leg') q.x = sg * Math.max(q.x * sg, 0.003 * f.H); return q; }; // each leg keeps to its own side
  f.build(name, m, g => g.shell(o.ring ? (f.low ? 8 : 20) : nu + 2, nv + 2, mine, 0.006 * f.H, { closedU: !!o.ring }), L.bone, 30);
}
/** six-sided cap in front of a knee or behind an elbow */
export function jointCap(f: Fit, s: Side, which: LimbName, name: string, m: MatInst, o: { size?: number; h?: number; out?: number; depth?: number; on?: [MatInst, (g: Builder) => void] } = {}) {
  const leg = which === 'leg', a = leg ? 'thigh_' : 'upperarm_', b = leg ? 'calf_' : 'lowerarm_', R = [0.94, 1.04].map(t => wornRing(f, s, which, t)), c = f.joint(b + s), up = f.joint(a + s).sub(c).normalize().lerp(c.clone().sub(f.joint((leg ? 'foot_' : 'hand_') + s)).normalize(), 0.5).normalize(), z = v3((leg ? 0.1 : 0.35) * (s === 'l' ? 1 : -1), 0, leg ? 1 : -1); z.addScaledVector(up, -z.dot(up)).normalize();
  const x = up.clone().cross(z), size = o.size ?? 1, far = Math.max(...R.map(q => Math.max(...Array.from({ length: 5 }, (_, i) => around(q, (leg ? 0 : PI) + (i - 2) * 0.2, 0).sub(c).dot(z))))) + (o.out ?? 0.008) * f.H, w = (Math.max(...Array.from(f.limbRing(s, which, 1, 12, 0).r)) + 0.014 * f.H) * 0.94 * size, h = w * (o.h ?? 1.2), d = (o.depth ?? 0.022) * f.H * size, W: W4 = [[f.bone(a + s), 0.5], [f.bone(b + s), 0.5]];
  const RX = [-1, -0.62, 0.62, 1], at = (u: number, v: number) => { const i = Math.round(u * 3), j = Math.round(v * 3), y = [-1, -0.45, 0.5, 1][j], e = i === 0 || i === 3 || j === 0 || j === 3, wide = j === 0 || j === 3 ? 0.66 : 1; return c.clone().addScaledVector(x, RX[i] * w * wide).addScaledVector(up, y * h).addScaledVector(z, far + (e ? -0.55 * w * (i === 0 || i === 3 ? 1 : 0.35) : d)); };
  f.build(name, m, g => g.shell(3, 3, at, 0.007 * f.H, { w: () => W }), a + s, 30);
  if (o.on) f.build(name + ' mark', o.on[0], g => { const M = new Matrix4().makeBasis(x, up, z).setPosition(c.clone().addScaledVector(z, far + d + 0.001 * f.H)).scale(v3(f.H * size, f.H * size, f.H * size)), n = g.count; g.push(q => q.multiply(M)); o.on![1](g); g.pop(); for (let i = n; i < g.count; i++) W.forEach(([q, k], j) => { g.si[i * 4 + j] = q; g.sw[i * 4 + j] = k; }); }, a + s, 30);
}

// ---- shoulders -----------------------------------------------------------------------------
/**
 * Armour over a shoulder: facets around the upper arm. `rows` go from the neck side to the lower edge: [distance along the arm, radius]; the radius is a share of
 * the arm with everything on it. Skins: 0 shell, 1 rim, 2 middle panel (leave it out for a plain one).
 */
export function pauldron(f: Fit, s: Side, name: string, m: { shell: MatInst; rim: MatInst; panel?: MatInst; mark?: MatInst }, o: { rows: [number, number][]; size: number; half?: number; sq?: number; lift?: number; emblem?: number; num?: number; flat?: number; mark?: number }) {
  const sg = s === 'l' ? 1 : -1, c = f.joint('upperarm_' + s), ax = f.joint('lowerarm_' + s).sub(c).normalize(), side = v3(0, 0, 1).addScaledVector(ax, -ax.z).normalize(), up = side.clone().cross(ax).multiplyScalar(sg).normalize(), base = (Math.max(...wornRing(f, s, 'arm', 0.3).r) + 0.012 * f.H) * (0.6 + 0.4 * o.size), A = o.half ?? 1.65, F = o.flat ?? 0.42, w: W4 = [[f.bone('clavicle_' + s), 0.5], [f.bone('upperarm_' + s), 0.5]], n = o.sq ?? 2.4, last = o.rows.length - 2;
  const at = (a: number, j: number, l: number) => { const i = Math.min(last, Math.floor(j)), q = j - i, t = lerp(o.rows[i][0], o.rows[i + 1][0], q), r = lerp(o.rows[i][1], o.rows[i + 1][1], q), box = (Math.abs(Math.cos(a)) ** n + Math.abs(Math.sin(a)) ** n) ** (-1 / n), R = base * r * box + l * f.H; return c.clone().addScaledVector(ax, t * f.H * o.size).addScaledVector(up, Math.cos(a) * R + (o.lift ?? 0) * f.H).addScaledVector(side, sg * Math.sin(a) * R); };
  const cols = [-A, -lerp(F, A, 0.55), -F, F, lerp(F, A, 0.55), A], skins: Skin[] = [[name, m.shell, 0.002], [name + ' rim', m.rim, 0.009]]; if (m.panel) skins.push([name + ' panel', m.panel, 0.007]);
  panels(f, { cols, nv: last + 1, closed: false, inner: true, thick: 0.006, bone: 'upperarm_' + s, w, crease: 30, at, skins, cell: (i, j) => (j === last || i === 0 || i === 4 ? 1 : m.panel && i === 2 && j === last - 1 ? 2 : 0) });
  if (m.mark && Math.round(o.emblem ?? 0)) f.build('Emblem', m.mark, g => { const j = last - 0.5, q = at(0, j, m.panel ? 0.007 : 0.002), y = at(0, j - 0.3, 0).sub(at(0, j + 0.3, 0)).normalize(), z = up.clone().addScaledVector(y, -up.dot(y)).normalize(), k = g.count; g.push(M => M.multiply(new Matrix4().makeBasis(y.clone().cross(z), y, z).setPosition(q).scale(v3(f.H, f.H, f.H)))); emblem(g, o.emblem!, (o.mark ?? 0.075) * o.size, o.num); g.pop(); for (let i = k; i < g.count; i++) w.forEach(([b, x], e) => { g.si[i * 4 + e] = b; g.sw[i * 4 + e] = x; }); }, 'upperarm_' + s, 30);
}

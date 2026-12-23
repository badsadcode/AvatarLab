/**
 * The "Chunky" base: an original, fully procedural low-poly humanoid.
 * It lives in the same neutral space as the anatomical base (decimetres, crotch y=-0.6, shoulders y=5, neck y=5.9), so every
 * garment, socket and animation works on both. Vertices come in three densities:
 *   level 0  the visible faceted body and every garment cut from it      level 1  in-between      level 2  dense cloud for fitting queries
 */
import type { BoneDef, Fields, SubMesh } from './human';
import type { Recipe } from './types';
import { clamp, lerp, smooth } from './rng';

type V = [number, number, number]; type W = [string, number][];
const add = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const mix = (a: V, b: V, t: number): V => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const nrm = (a: V): V => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

interface Out { p: V[]; w: W[]; quads: [number, number, number, number][]; uvq: [number, number][][]; joints: Record<string, V>; tails: Record<string, V> }
/** everything that shapes the body, resolved from a recipe */
function params(r?: Recipe) {
  const M = r?.morph ?? {}, g = r?.macro.gender ?? 1, m = ((r?.macro.muscle ?? 0.5) - 0.5) * 2, f = ((r?.macro.weight ?? 0.5) - 0.5) * 2, c = ((r?.macro.chest ?? 0.5) - 0.5) * 2, q = (k: string) => M[k] ?? 0;
  const thin = Math.min(0, f), fat = Math.max(0, f), age = clamp(((r?.macro.age ?? 30) - 45) / 45, 0, 1);
  return { g, m, fat, thin, c, q, age, arm: 1 + 0.32 * m + 0.22 * fat + 0.2 * thin, leg: 1 + 0.18 * m + 0.28 * fat + 0.16 * thin, hx: (k: string) => q('b_' + k) };
}
/** torso rings: [y, halfWidth, front, back, frontCentre, backCentre] male / female */
const TM = [[-0.42, 1.52, 0.86, 0.98, 1, 0.92], [0.4, 1.68, 0.96, 1.1, 1, 0.92], [1.2, 1.55, 0.94, 0.9, 1, 1], [2.1, 1.46, 0.9, 0.76, 1.02, 0.9], [2.95, 1.6, 0.95, 0.86, 1.02, 0.84], [3.4, 1.74, 1.02, 0.98, 1.0, 0.82], [3.9, 1.84, 1.2, 1.02, 0.95, 0.82], [4.6, 1.86, 1.22, 1.06, 0.93, 0.84], [5.2, 1.52, 0.84, 0.92, 1, 0.92], [5.62, 0.96, 0.62, 0.72, 1, 1]];
const TF = [[-0.42, 1.6, 0.84, 1.06, 1, 0.9], [0.4, 1.76, 0.92, 1.2, 1, 0.88], [1.2, 1.48, 0.86, 0.86, 1, 1], [2.1, 1.18, 0.74, 0.66, 1.02, 0.9], [2.95, 1.28, 0.82, 0.74, 1.02, 0.86], [3.4, 1.4, 1.0, 0.84, 0.92, 0.86], [3.9, 1.46, 1.36, 0.87, 0.78, 0.86], [4.6, 1.48, 1.14, 0.88, 0.88, 0.86], [5.2, 1.3, 0.72, 0.78, 1, 0.94], [5.62, 0.78, 0.54, 0.62, 1, 1]];
const Z0 = 0.3;

/** `fine`: hands for a camera right behind them, with six-sided fingers and two edge loops at every knuckle */
function build(r?: Recipe, fine = false): Out {
  const P = params(r), o: Out = { p: [], w: [], quads: [], uvq: [], joints: {}, tails: {} };
  const vert = (p: V, w: W) => { o.p.push(p); o.w.push(w); return o.p.length - 1; };
  const quad = (a: number, b: number, c: number, d: number, uv: [number, number][]) => { o.quads.push([a, b, c, d]); o.uvq.push(uv); };
  const dist = (a: number, b: number) => Math.hypot(o.p[a][0] - o.p[b][0], o.p[a][1] - o.p[b][1], o.p[a][2] - o.p[b][2]) * 0.1;
  /** connect two closed rings (same count). Rings run counter-clockwise seen from the end the tube grows towards. */
  const bridge = (A: number[], B: number[], v0: number, skip?: (i: number) => boolean) => { const n = A.length; let u = 0; const h = dist(A[0], B[0]); for (let i = 0; i < n; i++) { const j = (i + 1) % n, du = dist(A[i], A[j]); if (!skip?.(i)) quad(A[i], A[j], B[j], B[i], [[u, v0], [u + du, v0], [u + du, v0 + h], [u, v0 + h]]); u += du; } return v0 + h; };
  const cap = (A: number[], flip = false) => { const n = A.length; for (let i = 0; i < n / 2 - 1; i++) { const q: [number, number, number, number] = [A[i], A[i + 1], A[n - 2 - i], A[n - 1 - i]]; const uv = q.map(k => [o.p[k][0] * 0.1, o.p[k][2] * 0.1 + o.p[k][1] * 0.05] as [number, number]); if (flip) { q.reverse(); uv.reverse(); } quad(q[0], q[1], q[2], q[3], uv); } };

  // ---- torso ---------------------------------------------------------------------------------
  const sh = 1 + 0.12 * P.q('shoulders'), N = 12;
  const tors: W[] = [[['pelvis', 1]], [['pelvis', 1]], [['pelvis', 0.6], ['spine_01', 0.4]], [['spine_01', 0.6], ['spine_02', 0.4]], [['spine_02', 0.75], ['spine_03', 0.25]], [['spine_03', 1]], [['spine_03', 1]], [['spine_03', 1]], [['spine_03', 1]], [['spine_03', 0.75], ['neck_01', 0.25]]];
  const rings: number[][] = TM.map((a, i) => { const b = TF[i], v = a.map((x, k) => lerp(b[k], x, P.g)); const [y, w0, f0, b0, cf, cb] = v, belly = Math.exp(-(((y - 1.9) / 1.25) ** 2)), hip = Math.exp(-(((y - 0.2) / 0.9) ** 2)), chest = smooth(3.2, 4.2, y) * smooth(5.7, 5.0, y);
    const w = w0 * (1 + 0.075 * P.m * (0.4 + chest) + (0.14 + 0.34 * belly + 0.1 * hip) * P.fat + 0.1 * P.thin + 0.12 * P.q('waist') * belly + 0.14 * P.q('hips') * hip) * lerp(1, sh, smooth(3, 4.6, y)) * (1 + 0.07 * P.q('lats') * chest) * (1 + 0.1 * P.q('vshape') * (chest - belly));
    let df = f0 * (1 + 0.1 * P.m * chest + (0.1 + 0.75 * belly) * P.fat + 0.1 * P.thin) + 0.75 * Math.max(-0.2, P.q('belly')) * belly + 0.12 * P.q('pecs') * chest; const bust = (i === 6 ? 1 : i === 7 ? 0.55 : i === 5 ? 0.45 : 0) * (1 - P.g); df += bust * 0.3 * P.c;
    const db = b0 * (1 + 0.1 * P.m * chest + 0.14 * P.fat + 0.1 * P.thin) + 0.22 * P.q('glutes') * hip + 0.1 * P.q('lats') * chest;
    const h: V[] = [[0, y, df * cf], [w * 0.44, y, df], [w * 0.84, y, df * 0.66], [w, y, 0], [w * 0.86, y, -db * 0.68], [w * 0.44, y, -db], [0, y, -db * cb]]; if (i === 6 && P.g < 0.6) h[0][1] += 0.12;
    const pts = [...h, ...[5, 4, 3, 2, 1].map(k => [-h[k][0], h[k][1], h[k][2]] as V)];
    return pts.map((p, k) => { const s = p[0] > 0 ? 'l' : 'r', side = Math.abs(p[0]) / w; let wt = tors[i]; if (i === 0) wt = [['pelvis', 1 - 0.45 * side], ['thigh_' + s, 0.45 * side]]; if (i === 1) wt = [['pelvis', 1 - 0.12 * side], ['thigh_' + s, 0.12 * side]]; if (i >= 6 && i <= 8 && (k === 2 || k === 3 || k === 4 || k === 8 || k === 9 || k === 10)) { const u = k % 6 === 3 ? 0.5 : 0.25; wt = [['spine_03', 1 - u - 0.25], ['clavicle_' + s, 0.25], ['upperarm_' + s, u]]; } return vert([p[0], p[1], p[2] + Z0], wt); }); });
  let v = 0; for (let i = 0; i + 1 < rings.length; i++) v = bridge(rings[i], rings[i + 1], v, k => (i === 6 || i === 7) && (k === 2 || k === 3 || k === 8 || k === 9));
  const nk = lerp(0.52, 0.72, P.g) * (1 + 0.16 * P.m + 0.14 * P.fat + 0.22 * P.q('neckC')); let prev = rings[rings.length - 1];
  { const R = Array.from({ length: N }, (_, i) => { const a = (i / N) * Math.PI * 2; return vert([Math.sin(a) * nk, 6.04, Z0 + Math.cos(a) * nk * 0.95 - 0.02], [['neck_01', 0.6], ['head', 0.4]]); }); v = bridge(prev, R, v); prev = R; }

  const J = o.joints, T = o.tails; Object.assign(J, { Root: [0, -8.17, Z0], root: [0, -8.17, Z0], pelvis: [0, 0.75, Z0], spine_01: [0, 1.5, Z0 - 0.1], spine_02: [0, 2.6, Z0 - 0.12], spine_03: [0, 3.5, Z0 - 0.12], neck_01: [0, 5.75, Z0 - 0.05], head: [0, 6.5, Z0] });

  for (const [s, sg] of [['l', 1], ['r', -1]] as const) {
    // ---- arm ---------------------------------------------------------------------------------
    const M = (p: V): V => [p[0] * sg, p[1], p[2]], sw = lerp(TF[7][1], TM[7][1], P.g) * sh * (1 + 0.08 * P.m + 0.14 * P.fat + 0.1 * P.thin); const S: V = [sw * 0.96, 4.72, Z0], d: V = nrm([1, -1.02, 0]), up: V = [0.714, 0.7, 0], E = add(S, d, 2.15), H = add(E, nrm([1, -1.04, 0.1]), 2.2);
    J['clavicle_' + s] = M([0.22, 4.95, Z0 + 0.25]); J['upperarm_' + s] = M(S); J['lowerarm_' + s] = M(E); J['hand_' + s] = M(H);
    const uM = P.arm * (1 + 0.16 * P.q('uarmM') + 0.12 * P.q('uarmF')), lM = P.arm * (1 + 0.18 * P.q('larmM')), dl = 1 + 0.16 * P.m + 0.16 * P.q('deltM'), gs = lerp(0.8, 1, P.g);
    // [t along arm 0..2, up, down, depth, weights upper]
    const A: [number, number, number, number, W][] = [[0.16, 0.62 * dl, 0.26, 0.7 * dl, [['upperarm_', 0.75], ['clavicle_', 0.25]]], [0.36, 0.6 * dl, 0.45, 0.66 * dl, [['upperarm_', 1]]], [0.62, 0.48, 0.52, 0.56, [['upperarm_', 1]]], [0.88, 0.42, 0.42, 0.47, [['upperarm_', 0.85], ['lowerarm_', 0.15]]], [1.0, 0.45, 0.38, 0.46, [['upperarm_', 0.5], ['lowerarm_', 0.5]]], [1.14, 0.5, 0.46, 0.53, [['lowerarm_', 0.9], ['upperarm_', 0.1]]], [1.38, 0.53, 0.5, 0.58, [['lowerarm_', 1]]], [1.72, 0.41, 0.4, 0.46, [['lowerarm_', 1]]], [2.03, 0.33, 0.31, 0.4, [['lowerarm_', 0.55], ['hand_', 0.45]]]];
    const col = sg > 0 ? [2, 3, 4] : [10, 9, 8], [a, b, c] = col, hole = [rings[6][a], rings[6][b], rings[6][c], rings[7][c], rings[8][c], rings[8][b], rings[8][a], rings[7][a]];
    const dirs: [number, number][] = [[-0.72, 0.72], [-1, 0], [-0.72, -0.72], [0, -1], [0.72, -0.72], [1, 0], [0.72, 0.72], [0, 1]]; // [up, z]
    let pr = sg > 0 ? hole : hole; let av = 0; const br = (x: number[], y: number[], v0: number) => (sg < 0 ? bridge([...x].reverse(), [...y].reverse(), v0) : bridge(x, y, v0));
    for (const [t, ru, rd, rz, w] of A) { const k = (t < 1 ? uM : lM) * gs, base = t <= 1 ? mix(S, E, t) : mix(E, H, t - 1); const sq = t < 0.2 ? 1.45 : t < 0.4 ? 1.22 : 1; /* square armpit corners: they continue the chest instead of folding behind it */ const R = dirs.map(([u, z]) => { const q = u < 0 && z ? sq : 1; return [u * q, z * q]; }).map(([u, z]) => vert(M(add(add(base, up, u * (u > 0 ? ru : rd) * k), [0, 0, 1], z * rz * k)), w.map(([n, x]) => [n + s, x]))); av = br(pr, R, av); pr = R; }
    // ---- hand: everything is one welded surface -------------------------------------------------
    // Palm rings have 10 points: 5 along the palm side (+z..-z), 5 along the back (-z..+z), so the far edge splits into four finger openings.
    const fin = (A: number[]) => (sg < 0 ? cap([...A].reverse()) : cap(A)), wts = (w: W): W => w.map(([n, x]) => [n + s, x]);
    const strip = (A: number[], B: number[], v0: number, skip: number[] = []) => { const n = A.length; return sg < 0 ? bridge([...A].reverse(), [...B].reverse(), v0, i => skip.includes((2 * n - 2 - i) % n)) : bridge(A, B, v0, i => skip.includes(i)); };
    const grow = (open: number[], secs: { p: V[]; w: W }[]) => { let q = open, vv = 0; for (const e of secs) { const R = e.p.map(x => vert(M(x), wts(e.w))); vv = strip(q, R, vv); q = R; } fin(q); };
    const hd = nrm([1, -1.04, 0.02]) as V, pn: V = nrm([-0.72, -0.69, 0]), hs = lerp(0.88, 1, P.g), wv = 0.52 * hs * (1 + 0.1 * P.m), th = 0.27 * hs * (1 + 0.1 * P.m), pl = 0.92 * hs, Zv: V = [0, 0, 1], M9 = fine ? 9 : 5, MN = M9 * 2; // points across the palm, and around it
    const perp = (a: V, d: V): V => nrm(add(a, d, -(a[0] * d[0] + a[1] * d[1] + a[2] * d[2]))), pc = (t: number, dn = 0): V => add(add(H, hd, t), pn, dn), SP = Array.from({ length: M9 }, (_, i) => 1 - (2 * i) / (M9 - 1));
    const palm = (t: number, w: number, h: number, bulge: number, wt: W) => [...SP.map(k => [k, 1]), ...[...SP].reverse().map(k => [k, -1])].map(([k, q]) => vert(M(add(add(pc(t), Zv, k * w), pn, q * h * (1 - bulge * k * k))), wts(wt)));
    const a10 = (fine ? [7, 7, 0, 1, 1, 1, 2, 3, 3, 3, 3, 4, 5, 5, 5, 6, 7, 7] : [7, 0, 1, 2, 3, 3, 4, 5, 6, 7]).map(i => pr[i]), pA = palm(0.24, wv * 0.84, th * 1.2, 0.3, [['hand_', 1]]), pM = fine ? palm(0.42, wv * 0.95, th * 1.2, 0.28, [['hand_', 1]]) : null, pB = palm(0.6, wv * 1.05, th * 1.16, 0.24, [['hand_', 1]]), pC = palm(pl, wv * 1.06, th, 0.1, [['hand_', 1]]);
    av = strip(a10, pA, av); av = pM ? strip(pM, pB, strip(pA, pM, av, [MN - 1]), [MN - 1]) : strip(pA, pB, av, [MN - 1]); strip(pB, pC, av);
    const fd = hs * (1 + 0.16 * P.q('fingDia')), fl = hs * (1 + 0.28 * P.q('fingLen')), names = ['index', 'middle', 'ring', 'pinky'], lens = [0.92, 1.0, 0.94, 0.78];
    names.forEach((n, i) => { const z = (1.5 - i) * wv * 0.53, L = lens[i] * fl, w = wv * 0.25 * (fd / hs), h = th * 0.86 * (i === 3 ? 0.9 : 1), bend = 0.25; const d1 = nrm(add(hd, pn, bend * 0.5)), d2 = nrm(add(hd, pn, bend * 1.5)), d3 = nrm(add(hd, pn, bend * 2.6)); const r1 = add(pc(pl, 0.0), Zv, z), j2 = add(r1, d1, L * 0.42), j3 = add(j2, d2, L * 0.32), tp = add(j3, d3, L * 0.3); J[`${n}_01_${s}`] = M(r1); J[`${n}_02_${s}`] = M(j2); J[`${n}_03_${s}`] = M(j3); T[`${n}_03_${s}`] = M(tp); const B = (k: string, x = 1): [string, number] => [`${n}_0${k}_`, x];
      const sec = (c: V, d: V, a: number, b: number, wt: W) => { const e = perp(pn, d); return { p: ([[1, 1], [-1, 1], [-1, -1], [1, -1]] as const).map(([x, y]) => add(add(c, Zv, x * w * a), e, y * h * b)), w: wt }; };
      if (fine) { const a = i * 2, hex = (c: V, d: V, x: number, y: number, wt: W) => { const e = perp(pn, d); return { p: ([[0.94, 0.72], [0, 1.1], [-0.94, 0.72], [-0.94, -0.72], [0, -1.06], [0.94, -0.72]] as const).map(([u, v]) => add(add(c, Zv, u * w * x), e, v * h * y)), w: wt }; }, near = (j: V, d: V, k: number) => add(j, d, k * L * 0.1), m2 = nrm(add(d1, d2)), m3 = nrm(add(d2, d3));
        grow([pC[a], pC[a + 1], pC[a + 2], pC[MN - 3 - a], pC[MN - 2 - a], pC[MN - 1 - a]], [hex(add(r1, d1, 0.09), d1, 1, 1.04, [B('1')]), hex(add(r1, d1, L * 0.24), d1, 0.95, 0.94, [B('1')]), hex(near(j2, d1, -1), m2, 1, 0.98, [B('1', 0.8), B('2', 0.2)]), hex(near(j2, d2, 1), m2, 0.97, 0.95, [B('1', 0.2), B('2', 0.8)]), hex(near(j3, d2, -0.8), m3, 0.95, 0.9, [B('2', 0.8), B('3', 0.2)]), hex(near(j3, d3, 0.8), m3, 0.93, 0.87, [B('2', 0.2), B('3', 0.8)]), hex(add(j3, d3, L * 0.22), d3, 0.86, 0.78, [B('3')]), hex(tp, d3, 0.6, 0.46, [B('3')])]); return; }
      grow([pC[i], pC[i + 1], pC[8 - i], pC[9 - i]], [sec(add(r1, d1, 0.1), d1, 1, 1, [B('1')]), sec(j2, nrm(add(d1, d2)), 0.98, 0.95, [B('1', 0.5), B('2', 0.5)]), sec(j3, nrm(add(d2, d3)), 0.95, 0.88, [B('2', 0.5), B('3', 0.5)]), sec(tp, d3, 0.82, 0.66, [B('3')])]); });
    { const t0 = add(pc(0.3, 0.08), Zv, wv * 0.8), t1 = add(t0, nrm([0.32, -0.46, 0.8]), 0.42 * fl), t2 = add(t1, nrm([0.45, -0.78, 0.26]), 0.34 * fl), t3 = add(t2, nrm([0.42, -0.92, 0.04]), 0.3 * fl); J['thumb_01_' + s] = M(t0); J['thumb_02_' + s] = M(t1); J['thumb_03_' + s] = M(t2); T['thumb_03_' + s] = M(t3);
      const sec = (c: V, d: V, k: number, wt: W) => { const e = perp(pn, d), f = perp(add(hd, e, -(hd[0] * e[0] + hd[1] * e[1] + hd[2] * e[2])), d), w = wv * 0.25 * k * (fd / hs), h = th * 0.8 * k; return { p: ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([x, y]) => add(add(c, e, x * h), f, y * w)), w: wt }; };
      const D1 = nrm(add(t1, t0, -1)), D2 = nrm(add(t2, t1, -1)), D3 = nrm(add(t3, t2, -1));
      if (pM) { const hex = (c: V, d: V, k: number, wt: W) => { const e = perp(pn, d), f = perp(add(hd, e, -(hd[0] * e[0] + hd[1] * e[1] + hd[2] * e[2])), d), w = wv * 0.25 * k * (fd / hs), h = th * 0.8 * k; return { p: ([[-0.72, -0.96], [0.72, -0.96], [1.08, 0], [0.72, 0.96], [-0.72, 0.96], [-1.08, 0]] as const).map(([x, y]) => add(add(c, e, x * h), f, y * w)), w: wt }; }, len = 0.05 * fl, m2 = nrm(add(D1, D2)), m3 = nrm(add(D2, D3)), T = (a: number, b: number): W => [['thumb_01_', a], ['thumb_02_', b]].filter(x => x[1]) as W, U = (a: number, b: number): W => [['thumb_02_', a], ['thumb_03_', b]];
        grow([pA[MN - 1], pA[0], pM[0], pB[0], pB[MN - 1], pM[MN - 1]], [hex(add(pc(0.4, 0.03), Zv, wv * 0.95 + 0.11), nrm(add(D1, Zv, 1.6)), 1.12, T(1, 0)), hex(add(t1, D1, -len), m2, 1.06, T(0.8, 0.2)), hex(add(t1, D2, len), m2, 1.03, T(0.2, 0.8)), hex(add(t2, D2, -len), m3, 1, U(0.8, 0.2)), hex(add(t2, D3, len), m3, 0.98, U(0.2, 0.8)), hex(add(t3, D3, -0.09 * fl), D3, 0.9, [['thumb_03_', 1]]), hex(t3, D3, 0.55, [['thumb_03_', 1]])]); }
      else grow([pA[9], pA[0], pB[0], pB[9]], [sec(add(pc(0.4, 0.03), Zv, wv * 0.95 + 0.11), nrm(add(D1, Zv, 1.6)), 1.06, [['thumb_01_', 1]]), sec(t1, nrm(add(D1, D2)), 1, [['thumb_01_', 0.5], ['thumb_02_', 0.5]]), sec(t2, nrm(add(D2, D3)), 0.95, [['thumb_02_', 0.5], ['thumb_03_', 0.5]]), sec(t3, D3, 0.76, [['thumb_03_', 1]])]); }
    // ---- leg ---------------------------------------------------------------------------------
    const lk = P.leg, hw = lerp(TF[0][1], TM[0][1], P.g); const hip: V = [hw * 0.56, 0.35, Z0], kn: V = [hw * 0.56 + 0.18, -3.65, Z0 + 0.08], an: V = [hw * 0.56 + 0.34, -7.3, Z0 - 0.12]; J['thigh_' + s] = M(hip); J['calf_' + s] = M(kn); J['foot_' + s] = M(an);
    const tk = lk * (1 + 0.14 * P.q('ulegM') + 0.14 * P.q('ulegF')) * lerp(1.04, 1, P.g), ck = lk * (1 + 0.18 * P.q('llegM')) * lerp(0.94, 1, P.g);
    if (s === 'l') { vert([0, -0.72, Z0 + 0.0], [['pelvis', 1]]); } const crotch = s === 'l' ? o.p.length - 1 : (o as any).crotch; (o as any).crotch = crotch; const b0 = rings[0], lr = s === 'l' ? [0, 1, 2, 3, 4, 5, 6].map(k => b0[k]) : [6, 7, 8, 9, 10, 11, 0].map(k => b0[k]); const start = [...lr, crotch]; // CCW from above; the leg grows downwards so it is walked reversed
    // [t: 0 hip..1 knee..2 ankle, outer, inner, front, back]
    const L: [number, number, number, number, number, W][] = [[0.3, 0.75, 0.7, 0.88, 0.95, [['thigh_', 0.92], ['pelvis', 0.08]]], [0.6, 0.74, 0.62, 0.82, 0.78, [['thigh_', 1]]], [0.87, 0.6, 0.54, 0.66, 0.6, [['thigh_', 0.88], ['calf_', 0.12]]], [0.95, 0.56, 0.5, 0.78, 0.55, [['thigh_', 0.68], ['calf_', 0.32]]], [1.05, 0.55, 0.5, 0.78, 0.54, [['thigh_', 0.32], ['calf_', 0.68]]], [1.13, 0.58, 0.53, 0.6, 0.66, [['calf_', 0.9], ['thigh_', 0.1]]], [1.36, 0.66, 0.58, 0.56, 0.86, [['calf_', 1]]], [1.68, 0.5, 0.45, 0.48, 0.62, [['calf_', 1]]], [1.9, 0.42, 0.4, 0.44, 0.48, [['calf_', 0.8], ['foot_', 0.2]]]];
    // ring vertex directions matching `start`: front-centre, front, front-out, out, back-out, back, back-centre, inner
    const ld = s === 'l' ? [[-0.8, 0.72], [0.18, 1], [0.8, 0.7], [1, 0], [0.8, -0.72], [0.18, -1], [-0.8, -0.72], [-1, 0]] : [[-0.8, -0.72], [0.18, -1], [0.8, -0.72], [1, 0], [0.8, 0.7], [0.18, 1], [-0.8, 0.72], [-1, 0]];
    let lp = start, lv = 0; for (const [t, ro, ri, zf, zb, w] of L) { const k = t < 1 ? tk : ck, c = t <= 1 ? mix(hip, kn, t) : mix(kn, an, t - 1); const R = ld.map(([x, z]) => vert(M([c[0] + x * (x > 0 ? ro : ri) * k, c[1], c[2] + z * (z > 0 ? zf : zb) * k]), w.map(([n, q]) => [n === 'pelvis' ? n : n + s, q]))); lv = bridge([...lp].reverse(), [...R].reverse(), lv); lp = R; }
    // ---- foot --------------------------------------------------------------------------------
    const fw = 0.6 * (1 + 0.14 * P.q('footW')) * lerp(0.88, 1, P.g), flg = (1 + 0.2 * P.q('footL')) * lerp(0.93, 1, P.g), fx = an[0] + 0.02, gy = -8.17, fz = an[2]; J['ball_' + s] = M([fx, gy + 0.28, fz + 1.12 * flg]); T['ball_' + s] = M([fx, gy + 0.2, fz + 1.9 * flg]); T['foot_' + s] = J['ball_' + s];
    // Same 10-point ring as the palm: sole inner..outer, then top outer..inner. The ankle grows out of a 2x2 opening on top, toes out of the front.
    const fk = fw / 0.6, tb = [0.54, 0.17, -0.12, -0.375, -0.62], fr = ([[-0.72, 0.42, 0.34, 0.6, 1], [-0.46, 0.52, 0.5, 1.0, 1], [-0.06, 0.53, 0.52, 1.02, 1], [0.36, 0.55, 0.5, 0.94, 1], [0.8, 0.61, 0.52, 0.66, 1], [1.12, 0.62, 0.6, 0.46, 0.5]] as number[][]).map(([z, wb, wt, h, f], i) => { const col = (j: number, w: number, top: boolean) => (i === 5 ? -tb[j] : [-1, -0.62, 0, 0.62, 1][j] * w) * (top && i === 5 ? 0.97 : 1), wq: W = f < 1 ? [['foot_', f], ['ball_', 1 - f]] : [['foot_', 1]];
      return [...[0, 1, 2, 3, 4].map(j => [col(j, wb, false), 0]), ...[4, 3, 2, 1, 0].map(j => [col(j, wt, true), h * (j % 4 ? 1 : 0.8)])].map(([x, y]) => vert(M([fx + x * fk, gy + y, fz + z * flg]), wts(wq))); });
    let fv = 0; fin([...fr[0]].reverse()); fr.forEach((R, i) => { if (i) fv = strip(fr[i - 1], R, fv, i === 2 || i === 3 ? [6, 7] : []); });
    const [ra, rb, rc] = [fr[1], fr[2], fr[3]], ank = s === 'l' ? [rc[8], rc[7], rc[6], rb[6], ra[6], ra[7], ra[8], rb[8]] : [ra[8], ra[7], ra[6], rb[6], rc[6], rc[7], rc[8], rb[8]]; bridge([...lp].reverse(), [...ank].reverse(), lv);
    [0.62, 0.6, 0.52, 0.42].forEach((l, i) => { const x0 = -tb[i], x1 = -tb[i + 1], m = (x0 + x1) / 2, h = [0.44, 0.38, 0.34, 0.31][i], at = (z: number, a: number, b: number) => ({ p: [[x0, 0], [x1, 0], [x1, h * b], [x0, h * b]].map(([x, y]) => [fx + (m + (x - m) * a) * fk, gy + y, fz + (1.12 + z) * flg] as V), w: [['ball_', 1]] as W }); grow([fr[5][i], fr[5][i + 1], fr[5][8 - i], fr[5][9 - i]], [at(0.12, 0.9, 1), at(l, 0.78, 0.7)]); });
  }
  head(P, vert, bridge, cap, o, prev); return o;
}

/** Chamfered block head. Rings from chin to crown; every measurement is a slider. */
export interface HeadDims { w: number; d: number; y0: number; y1: number; eyeY: number; eyeX: number; front: number; mouthY: number; noseY: number; jawW: number; topW: number }
export function headDims(P: ReturnType<typeof params>): HeadDims { const w = 0.98 * (1 + 0.2 * P.hx('headW')) * lerp(0.95, 1, P.g), h = 2.3 * (1 + 0.2 * P.hx('headH')), d = 1.0 * (1 + 0.2 * P.hx('headD')) * lerp(0.96, 1, P.g), y0 = 6.05, y1 = y0 + h; return { w, d, y0, y1, eyeY: y0 + h * (0.5 + 0.12 * P.hx('eyeY')), eyeX: w * (0.42 + 0.16 * P.hx('eyeX')), front: Z0 + 0.15 + d, mouthY: y0 + h * 0.2, noseY: y0 + h * (0.37 + 0.1 * P.hx('noseY')), jawW: w * (0.9 + 0.28 * P.hx('jaw')) * lerp(0.93, 1, P.g), topW: w * (0.94 + 0.2 * P.hx('crown')) }; }
export const blockHead = (r: Recipe) => { const P = params(r), D = headDims(P), R = headRows(P, D); return { ...D, /** depth of the face plane at a height */ faceZ: (y: number) => { const t = (y - D.y0) / (D.y1 - D.y0); let i = 0; while (i < R.length - 2 && R[i + 1][0] < t) i++; const k = clamp((t - R[i][0]) / (R[i + 1][0] - R[i][0]), 0, 1); return Z0 + 0.15 + lerp(R[i][2], R[i + 1][2], k); }, sideX: (y: number) => { const t = (y - D.y0) / (D.y1 - D.y0); let i = 0; while (i < R.length - 2 && R[i + 1][0] < t) i++; return lerp(R[i][1], R[i + 1][1], clamp((t - R[i][0]) / (R[i + 1][0] - R[i][0]), 0, 1)); } }; };
type HeadRow = [number, number, number, number, number, number]; // height 0..1, half width, front, back, bevel, jaw weight
function headRows(P: ReturnType<typeof params>, D: HeadDims): HeadRow[] {
  const bev = 0.24 * (1 + 0.75 * P.hx('bevel')), brow = 0.12 * P.hx('brow'), slope = P.hx('slope'), chin = P.hx('chin'), under = Math.max(0, P.hx('under'));
  return [[0, D.jawW * 0.74, D.d * (0.78 + 0.16 * chin) + under * 0.16, D.d * 0.62, bev * 0.7, 1], [0.09, D.jawW * 0.93, D.d * (0.95 + 0.14 * chin) + under * 0.2, D.d * 0.8, bev, 1], [0.26, D.jawW, D.d * (1.0 + 0.04 * chin) + under * 0.14, D.d * 0.95, bev, 0.6], [0.36, lerp(D.jawW, D.w, 0.6), D.d, D.d * 1.02, bev, 0], [0.5, D.w, D.d - brow * 0.6, D.d * 1.05, bev, 0], [0.6, D.w * 1.0, D.d + brow * 1.3, D.d * 1.05, bev, 0], [0.78, lerp(D.w, D.topW, 0.6), D.d * (0.97 - 0.12 * slope), D.d * 1.03, bev * 1.05, 0], [0.92, D.topW * 0.9, D.d * (0.86 - 0.3 * slope), D.d * 0.92, bev * 1.1, 0], [1, D.topW * 0.64, D.d * (0.56 - 0.3 * slope), D.d * 0.62, bev * 0.8, 0]];
}
function head(P: ReturnType<typeof params>, vert: (p: V, w: W) => number, bridge: (A: number[], B: number[], v: number) => number, cap: (A: number[], f?: boolean) => void, o: Out, neck: number[]) {
  const D = headDims(P), h = D.y1 - D.y0, zc = Z0 + 0.15;
  const R = headRows(P, D);
  let pr = neck, v = 0;
  R.forEach(([t, w, f, b, bv, j], i) => { const y = D.y0 + h * t, hf: V[] = [[0, y, f], [w - bv * 1.05, y, f * 0.985], [w - bv * 0.12, y, f - bv * 1.0], [w, y, -0.05], [w - bv * 0.12, y, -b + bv * 1.0], [w - bv * 1.05, y, -b], [0, y, -b]]; const pts = [...hf, ...[5, 4, 3, 2, 1].map(k => [-hf[k][0], hf[k][1], hf[k][2]] as V)]; const ring = pts.map(p => { const fr = smooth(-0.1, 0.5, p[2]) * j; return vert([p[0], p[1], p[2] + zc], [['head', 1 - fr], ['jaw', fr]]); }); v = bridge(pr, ring, v); pr = ring; if (i === R.length - 1) cap(ring); });
  const J = o.joints; J.jaw = [0, D.y0 + h * 0.4, zc - 0.1]; J.eye_l = [D.eyeX, D.eyeY, D.front - 0.02]; J.eye_r = [-D.eyeX, D.eyeY, D.front - 0.02]; o.tails.head = [0, D.y1, Z0];
}

/** Presents the block body through the same surface API as the anatomical Human. */
export class BlockHuman {
  readonly kind = 'block' as const;
  readonly n: number; readonly bodyVerts: number; readonly base: Float32Array; readonly boneIndex: Record<string, number> = {};
  readonly skinIndex: Uint8Array; readonly skinWeight: Float32Array; readonly mesh: Record<'body' | 'cloth', SubMesh>; readonly bodyQuads: Uint16Array; readonly fields!: Fields;
  private n0: number; private combo: Uint16Array; // 4 level-0 parents and weights per vertex, exact for bilinear subdivision up to 16 -> stored recursively
  private jc: Record<string, V> = {}; private jt: Record<string, V> = {};
  private close?: BlockHuman;
  /** the same body with hands made for first person */
  get fine(): BlockHuman { return this.detailed ? this : (this.close ??= new BlockHuman(this.bones, this.fieldsOf, true)); }
  constructor(public readonly bones: BoneDef[], private fieldsOf: (h: any, joints: (b: string) => number[]) => Fields, private detailed = false) {
    bones.forEach((b, i) => (this.boneIndex[b.name] = i)); const o = build(undefined, detailed); this.n0 = o.p.length;
    const parents: number[][] = o.p.map((_, i) => [i, i, i, i]);
    const sub = (Q: number[][], U: [number, number][][]) => { const em = new Map<number, number>(), q2: number[][] = [], u2: [number, number][][] = []; const mid = (a: number, b: number) => { const k = Math.min(a, b) * 70000 + Math.max(a, b); let m = em.get(k); if (m === undefined) { m = parents.length; parents.push([a, a, b, b]); em.set(k, m); } return m; }; Q.forEach((q, i) => { const c = parents.length; parents.push([...q]); const m = [0, 1, 2, 3].map(k => mid(q[k], q[(k + 1) % 4])), u = U[i], h = (a: [number, number], b: [number, number]): [number, number] => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], um = [0, 1, 2, 3].map(k => h(u[k], u[(k + 1) % 4])), uc = h(um[0], um[2]); for (let k = 0; k < 4; k++) { const p = (k + 3) % 4; const nq = [q[k], m[k], c, m[p]], nu = [u[k], um[k], uc, um[p]]; const r = (4 - k) % 4; q2.push([0, 1, 2, 3].map(x => nq[(x + r) % 4])); u2.push([0, 1, 2, 3].map(x => nu[(x + r) % 4])); } }); return [q2, u2] as [number[][], [number, number][][]]; };
    const [q1, u1] = sub(o.quads, o.uvq), [q2] = sub(q1, u1); this.n = this.bodyVerts = parents.length; this.combo = new Uint16Array(parents.flat());
    const mk = (Q: number[][], U: [number, number][][]): SubMesh => { const m = new Map<string, number>(), src: number[] = [], uv: number[] = [], quads: number[] = []; Q.forEach((q, i) => q.forEach((v, k) => { const [a, b] = U[i][k], key = `${v}|${a.toFixed(4)}|${b.toFixed(4)}`; let r = m.get(key); if (r === undefined) { r = src.length; m.set(key, r); src.push(v); uv.push(a, b); } quads.push(r); })); return { src: new Uint16Array(src), uv: new Float32Array(uv), quads: new Uint16Array(quads) }; };
    void u1; const surf = mk(o.quads, o.uvq); this.mesh = { body: surf, cloth: surf } /* cloth is cut from the visible surface: same edge loops, same weights, so it bends exactly like the body */; this.bodyQuads = new Uint16Array(q2.flat());
    const W: Map<number, number>[] = []; for (let i = 0; i < this.n; i++) { if (i < this.n0) { const mm = new Map<number, number>(); for (const [b, w] of o.w[i]) { const k = this.boneIndex[b]; if (k === undefined) throw new Error('bone ' + b); if (w) mm.set(k, (mm.get(k) || 0) + w); } W.push(mm); } else { const mm = new Map<number, number>(); for (let k = 0; k < 4; k++) for (const [b, w] of W[parents[i][k]]) mm.set(b, (mm.get(b) || 0) + w / 4); W.push(mm); } }
    this.skinIndex = new Uint8Array(this.n * 4); this.skinWeight = new Float32Array(this.n * 4); W.forEach((m, i) => { const l = [...m].sort((a, b) => b[1] - a[1]).slice(0, 4), t = l.reduce((a, b) => a + b[1], 0); l.forEach(([b, w], k) => { this.skinIndex[i * 4 + k] = b; this.skinWeight[i * 4 + k] = w / t; }); });
    this.jc = o.joints; this.jt = o.tails; this.base = this.expand(o.p); this.fields = fieldsOf(this, b => (b === 'middle_tip_l' || b === 'middle_tip_r' ? this.jt['middle_03_' + b.slice(-1)] : b.startsWith('toe') ? this.jt['ball_' + b.slice(-1)] : this.jc[b]));
  }
  private expand(p: V[]) { const a = new Float32Array(this.n * 3), c = this.combo; for (let i = 0; i < this.n; i++) for (let k = 0; k < 3; k++) a[i * 3 + k] = i < this.n0 ? p[i][k] : (a[c[i * 4] * 3 + k] + a[c[i * 4 + 1] * 3 + k] + a[c[i * 4 + 2] * 3 + k] + a[c[i * 4 + 3] * 3 + k]) / 4; return a; }
  shape(r: Recipe) { const o = build(r, this.detailed); return { pos: this.expand(o.p), joint: (n: string) => o.joints[n], tail: (n: string) => o.tails[n] as V | undefined }; }
  targetMask() { return new Float32Array(this.n); }
}
/** proportions that make the style: big head, mitts and boots on compact legs. Added to the recipe's own sliders. */
export const BLOCK_PROPS: Record<string, number> = { headSize: 0.5, neckLen: -0.5, handSize: 0.55, footSize: 0.45, legLen: -0.36, armLen: -0.14, torsoLen: -0.1, armThick: 0.2, foreThick: 0.4, calfThick: 0.3, thighThick: 0.1, chestW: 0.22, chestD: 0.15, waistW: 0.12, hipW: 0.1, shoulderW: 0.12 };

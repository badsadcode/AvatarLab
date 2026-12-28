/**
 * What the bodies of nightmares.ts and aliens.ts are made of: limbs, hands, feet and trunks on the ordinary bones, legs that stand by themselves, teeth, thorns and rags.
 */
import { Vector3 } from 'three';
import { addChain } from './chains';
import { loft } from './face';
import type { Fit } from './fit';
import { v3, type Builder, type W4 } from './geo';
import { mat, shade } from './materials';
import { clamp, lerp, Rng, smooth } from './rng';
import { headBox, hull, type Shape } from './shapes';
import type { FeatureInst, MatInst } from './types';

export const PI = Math.PI, SIDES = ['l', 'r'] as const, FINGERS = ['index', 'middle', 'ring', 'pinky', 'thumb'], sign = (s: string) => (s === 'l' ? 1 : -1);
export type Row = [t: number, r: number];
export const at = (rows: Row[], t: number) => { let i = 0; while (i < rows.length - 2 && rows[i + 1][0] < t) i++; return lerp(rows[i][1], rows[i + 1][1], clamp((t - rows[i][0]) / (rows[i + 1][0] - rows[i][0]), 0, 1)); };
/** a spike that ends in a point */
export const thorn = (g: Builder, p: Vector3, d: Vector3, len: number, r: number, o: { n?: number; bow?: Vector3; w?: W4; flat?: number } = {}) => g.tube([p, p.clone().addScaledVector(d, len * 0.5).addScaledVector(o.bow ?? v3(), len * 0.12), p.clone().addScaledVector(d, len).addScaledVector(o.bow ?? v3(), len * 0.45)], t => r * (1 - t) ** 0.75 + 0.0004, o.n ?? 4, { w: o.w ? () => o.w! : undefined, flat: o.flat });

// ---- flesh on the ordinary bones ----------------------------------------------------------------
export interface Limb { /** thickness from the root (0) over elbow or knee (1) to wrist or ankle (2), in metres for a person of 1.75 m */ r: Row[]; /** 0..1 knotty like old wood */ rough?: number; sides?: number }
/** a point of an arm or a leg and who moves it */
export function along(f: Fit, s: 'l' | 'r', which: 'arm' | 'leg') {
  const n = which === 'arm' ? ['clavicle_', 'upperarm_', 'lowerarm_', 'hand_'] : ['pelvis', 'thigh_', 'calf_', 'foot_'], name = (i: number) => (n[i] === 'pelvis' ? n[i] : n[i] + s), J = [1, 2, 3].map(i => f.joint(name(i))), B = [0, 1, 2, 3].map(i => f.bone(name(i)));
  return { J, p: (t: number) => (t < 1 ? J[0].clone().lerp(J[1], t) : J[1].clone().lerp(J[2], t - 1)), w: (t: number): W4 => { const near = Math.round(t), k = clamp((t - near) / 0.18, -1, 1) / 2 + 0.5; /* shared around a joint, whole in between */ return [[B[near], 1 - k], [B[Math.min(3, near + 1)], k]]; } };
}
export function limb(f: Fit, g: Builder, s: 'l' | 'r', which: 'arm' | 'leg', o: Limb, k: number, seed = 1) {
  const L = along(f, s, which), R = new Rng(seed), ts = o.r.map(q => q[0]), rad = o.r.map(q => q[1] * f.H * k * (1 + (o.rough ?? 0) * R.range(-0.35, 0.35))), out = L.J[2].clone().sub(L.J[0]).normalize();
  const pts = ts.map((t, i) => { const p = L.p(t); if (o.rough && i && i < ts.length - 1 && Math.abs(t - 1) > 0.05) p.add(v3(R.range(-1, 1), 0, R.range(-1, 1)).multiplyScalar(rad[i] * o.rough * 0.6)); return p; });
  g.tube(pts, t => rad[Math.round(t * (ts.length - 1))], o.sides ?? 7, { w: t => L.w(ts[Math.round(t * (ts.length - 1))]), keep: true, normal: Math.abs(out.y) > 0.8 ? v3(0, 0, 1) : v3(0, 0, -1) });
  return L;
}
/** a hand with claws. `r`: thickness of a finger, `claw`: length of a claw as a share of the finger */
export function hand(f: Fit, g: Builder, claws: Builder, s: 'l' | 'r', o: { r: number; claw: number; palm?: number; rough?: number }, k: number) {
  const w = f.joint('hand_' + s), F = FINGERS.map(n => { const p = ['01', '02', '03'].map(q => f.joint(`${n}_${q}_${s}`)); p.push(p[2].clone().addScaledVector(p[2].clone().sub(p[1]), 0.9)); return p; }), across = F[0][0].clone().sub(F[3][0]), dir = F[1][0].clone().sub(w), n = dir.clone().cross(across).normalize(), th = o.r * f.H * k, H = f.H;
  g.bone = f.bone('hand_' + s); const q = across.clone().normalize(), wide = across.length() / 2 + th * 0.7, d = dir.clone().normalize(), c = F[1][0].clone().add(F[2][0]).multiplyScalar(0.5), t = th * (o.palm ?? 1.25);
  // a thin hand shows its bones, a heavy one is a slab
  const bony = o.r < 0.025; if (bony) F.slice(0, 4).forEach(p => g.tube([w.clone().lerp(p[0], 0.12), w.clone().lerp(p[0], 0.6), p[0].clone()], u => th * [0.8, 0.72, 1.08][Math.round(u * 2)], 5, { keep: true })); if (bony) c.lerp(w, 0.42);
  hull(g, [[w.clone().addScaledVector(d, -0.012 * H), 0.4, 0.85], [w.clone().lerp(c, 0.45), 0.66, 1.05], [c.clone().addScaledVector(d, th * 0.5), bony ? 0.62 : 1, bony ? 0.6 : 0.8]].flatMap(([p, a, b]) => [[-1, 0.6], [1, 0.6], [-0.6, 1], [0.6, 1], [-1, -0.6], [1, -0.6], [-0.6, -1], [0.6, -1]].map(([x, y]) => (p as Vector3).clone().addScaledVector(q, x * wide * (a as number)).addScaledVector(n, y * t * (b as number)))));
  F.forEach((p, i) => { const big = i === 4 ? 1.12 : i === 3 ? 0.86 : 1; for (let j = 0; j < 3; j++) { g.bone = f.bone(`${FINGERS[i]}_0${j + 1}_${s}`); g.tube([p[j].clone().lerp(p[j + 1], -0.06), p[j].clone().lerp(p[j + 1], 0.5), p[j + 1]], u => th * big * (u === 0.5 ? 0.82 : 1) * (1 - j * 0.12), 5, { keep: true }); }
    claws.bone = f.bone(`${FINGERS[i]}_03_${s}`); const e = p[3].clone().sub(p[2]).normalize(), len = p[0].distanceTo(p[3]) * o.claw; thorn(claws, p[3].clone().addScaledVector(e, -0.18 * len), e, len, th * big * 0.72, { bow: n.clone().multiplyScalar(n.y > 0 ? -1 : 1) }); });
}
/** a long foot with claws in front. `toes`: how many, `r`: thickness of the middle foot */
export function foot(f: Fit, g: Builder, claws: Builder, s: 'l' | 'r', o: { toes: number; w: number; claw: number; r: number; heel?: number }, k: number) {
  const H = f.H, a = f.joint('foot_' + s), b = f.joint('ball_' + s), y = f.b.ground, sg = sign(s), fw = b.clone().sub(a).setY(0), len = fw.length(), z = fw.normalize(), x = v3(z.z, 0, -z.x), w = o.w * H * k, P = (u: number, h: number, l: number) => a.clone().setY(y + h).addScaledVector(x, u * w).addScaledVector(z, l), h = (a.y - y), r = o.r * H * k;
  g.bone = f.bone('foot_' + s); const hl = o.heel ?? 0.5, heel = hl * r * 2.2, an = Math.min(0.5, (r * 0.85) / w), hy = h * (hl < 0.5 ? 0.6 : 0.55);
  hull(g, [P(-an, hl < 0.5 ? h * 0.42 : 0, -heel), P(an, hl < 0.5 ? h * 0.42 : 0, -heel), P(-0.6, 0, len * 0.55), P(0.6, 0, len * 0.55), P(-an, hy, -heel), P(an, hy, -heel), P(-an, h + r * 0.3, -r * 0.75), P(an, h + r * 0.3, -r * 0.75), P(-an, h + r * 0.3, r * 0.75), P(an, h + r * 0.3, r * 0.75), P(-0.85, 0, len), P(0.85, 0, len), P(-0.72, h * 0.42, len * 0.94), P(0.72, h * 0.42, len * 0.94)]);
  for (let i = 0; i < o.toes; i++) { const u = o.toes > 1 ? (i / (o.toes - 1)) * 2 - 1 : 0, tw = (w * 1.0) / o.toes, long = len * 0.62 * (1 - 0.18 * Math.abs(u)) + 0.02 * H, base = P(u * 0.74, tw * 0.85, len * 0.96), d = z.clone().addScaledVector(x, u * 0.3 + sg * 0.02).normalize(), e = base.clone().addScaledVector(d, long).setY(y + tw * 0.6); g.bone = claws.bone = f.bone('ball_' + s);
    g.tube([base, base.clone().lerp(e, 0.55).add(v3(0, tw * 0.55, 0)), e], t => tw * lerp(1.05, 0.72, t), 5, { keep: true }); thorn(claws, e.clone().addScaledVector(d, -tw * 0.4), d, o.claw * H * k, tw * 0.62, { bow: v3(0, -0.35, 0) }); }
}
/** who moves a point of the trunk, by its height as modelled */
export function spineOf(f: Fit) {
  const S = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head'].map(n => ({ i: f.bone(n), p: f.joint(n) })), mid = S.map((s, i) => (i < 5 ? (s.p.y + S[i + 1].p.y) / 2 : s.p.y + 0.02 * f.H));
  const w = (y: number): W4 => { if (y <= mid[0]) return [[S[0].i, 1]]; for (let i = 0; i < 5; i++) if (y < mid[i + 1]) { const t = smooth(0, 1, (y - mid[i]) / (mid[i + 1] - mid[i])); return [[S[i].i, 1 - t], [S[i + 1].i, t]]; } return [[S[5].i, 1]]; };
  const lo = S[0].p, hi = S[4].p; return { w, /** 0 at the hips, 1 where the neck begins; the head joint is a little above */ p: (t: number) => { const y = lerp(lo.y, hi.y, t); let i = 0; while (i < 4 && S[i + 1].p.y < y) i++; return S[i].p.clone().lerp(S[i + 1].p, clamp((y - S[i].p.y) / (S[i + 1].p.y - S[i].p.y), 0, t > 1 ? 1.2 : 1)).setY(y); }, len: hi.y - lo.y };
}
export interface Slice { /** 0 hips .. 1 neck */ t: number; /** half width, how far it reaches to the front and to the back, in metres for 1.75 m */ w: number; f: number; b: number; /** moves the whole slice to the front */ z?: number }
/** the trunk as slices along the spine */
export function trunk(f: Fit, g: Builder, rows: Slice[], k: number, o: { sides?: number; rough?: number; seed?: number; square?: number } = {}) {
  const S = spineOf(f), n = o.sides ?? 10, R = new Rng(o.seed ?? 5), H = f.H * k, bump = Array.from({ length: rows.length * n }, () => 1 + (o.rough ?? 0) * R.range(-0.5, 0.5)), q = o.square ?? 0.86, e = (x: number) => Math.sign(x) * Math.abs(x) ** q;
  const point = (j: number, a: number, i = 0) => { const s = rows[j], c = S.p(s.t), r = o.rough ? bump[j * n + (i % n)] : 1, z = e(Math.cos(a)); return v3(e(Math.sin(a)) * s.w * H * r, c.y, c.z + (s.z ?? 0) * H + z * (z > 0 ? s.f : s.b) * H * r); };
  const ring = (j: number) => Array.from({ length: n }, (_, i) => point(j, ((i + 0.5) / n) * PI * 2, i)), last = rows.length - 1;
  g.grid(n, last, (u, v) => { const i = Math.round(u * n) % n; return point(Math.round(v * last), ((i + 0.5) / n) * PI * 2, i); }, { w: (_u, _v, p) => S.w(p.y) });
  for (const j of [0, last]) { const l = ring(j), c = l.reduce((a, p) => a.add(p), v3()).multiplyScalar(1 / n), w = S.w(c.y), m = g.vert(c, 0, 0, w), id = l.map(p => g.vert(p, p.x, p.z, w)); for (let i = 0; i < n; i++) j ? g.tri(m, id[i], id[(i + 1) % n]) : g.tri(m, id[(i + 1) % n], id[i]); }
  /** a place on the skin: t up the spine, a around it (0 = front) */
  return { S, on: (t: number, a: number, out = 0) => { let j = 0; while (j < last - 1 && rows[j + 1].t < t) j++; const x = clamp((t - rows[j].t) / (rows[j + 1].t - rows[j].t), 0, 1), p = point(j, a).lerp(point(j + 1, a), x), c = S.p(t); return { p: p.add(v3(Math.sin(a), 0, Math.cos(a)).multiplyScalar(out * H)), d: v3(Math.sin(a), 0, Math.cos(a)), w: S.w(c.y) }; } };
}
export type Skull = [y: number, w: number, front: number, back: number][];
/** a head from slices, measured in the box the ordinary head fills: y 0 chin .. 1 crown, the rest in half widths and half depths */
export function headLoft(f: Fit, g: Builder, rows: Skull, cut = 0.34) { const B = headBox(f); loft(g, rows.map(([y, w, a, b]) => [[-w + cut * w, a], [w - cut * w, a], [w, a - cut], [w, -b + cut], [w - cut * w, -b], [-w + cut * w, -b], [-w, -b + cut], [-w, a - cut]].map(([x, z]) => B.at(x, y, z)))); return B; }
/** wet, torn or overgrown: rags hanging from the underside of arms, chest and chin */
export function drips(f: Fit, g: Builder, spots: [string, Vector3, number][], seed: number, w = 0.011) { const R = new Rng(seed); for (const [b, p, len] of spots) { g.bone = f.bone(b); const l = len * f.H * R.range(0.6, 1.2); g.tube([p, p.clone().add(v3(R.range(-0.1, 0.1) * l, -l * 0.55, R.range(-0.1, 0.1) * l)), p.clone().add(v3(R.range(-0.14, 0.14) * l, -l, R.range(-0.14, 0.14) * l))], t => w * f.H * (1 - 0.94 * t), 4, { flat: 0.5 }); } }
export const armSpots = (f: Fit, ts: number[], len: number, drop: number): [string, Vector3, number][] => SIDES.flatMap(s => { const L = along(f, s, 'arm'); return ts.map((t, i) => [(t < 1 ? 'upperarm_' : 'lowerarm_') + s, L.p(t).add(v3(0, -drop * f.H, 0)), len * (i % 2 ? 0.7 : 1)] as [string, Vector3, number]); });
export const ink = () => mat('flesh', '#2a0a0c', { color2: '#160506' }), ivory = (c = '#d8c9a4') => mat('bone', c, { color2: shade(c, 0.6) });
/** two burning eyes on the ordinary head. x in half widths, y from chin to crown, z in half depths */
export const eyes = (f: Fit, x: number, y: number, z: number, r: number, squint = 0.62) => { const E = f.b.recipe.eyes; if (f.b.recipe.face.eyes === 'none') return; f.build('Eyes', mat('glow', E.color, { emissive: 0.35 + 0.5 * E.glow }), g => { const B = headBox(f); for (const s of [-1, 1]) hull(g, [[-1, 0.2, 0], [0, 1, 0], [1, 0.5, 0], [0.6, -0.8, 0], [-0.6, -0.8, 0], [0, 0, 1]].map(([a, b, c]) => B.at(s * x, y, z).add(v3(s * a, b * squint, c * 0.6).multiplyScalar(r * B.w)))); }, 'head'); };
/** a row of teeth round an arc. `up`: they stand on the lower jaw */
export function teeth(g: Builder, P: (u: number) => Vector3, n: number, len: (u: number) => number, r: number, up: boolean, lean = 0.12) { for (let i = 0; i < n; i++) { const u = (i / (n - 1)) * 2 - 1; thorn(g, P(u), v3(0, up ? 1 : -1, lean).normalize(), len(u), r); } }
/** builds flesh and its claws, spikes or teeth side by side */
export const pair = (f: Fit, a: [string, MatInst], b: [string, MatInst], bone: string, fn: (g: Builder, h: Builder) => void, sheet = false) => f.build(a[0], a[1], g => f.build(b[0], b[1], h => fn(g, h), bone, 42, { doubleSided: sheet }), bone, 62);
export const hide = (x: FeatureInst, type = 'skin', k = 0.6): MatInst => mat(type, x.color, { color2: shade(x.color, k), rough: 0.75 });

// ---- legs that stand by themselves -----------------------------------------------------------------
export interface CrawlLeg { s: 'l' | 'r'; i: number; /** outwards along the ground */ d: Vector3; pts: Vector3[]; ids: number[] }
/** one leg of a body that hangs on its hips. az: 0 ahead .. PI behind; far: reach; out: where it leaves the body [sideways, along]; knee and shin: [share of the reach, height], the knee above the hips and the shin as a share of their height */
export function crawlLeg(f: Fit, id: string, s: 'l' | 'r', i: number, o: { az: number; far: number; out: [number, number]; knee: [number, number]; shin: [number, number]; front: boolean }): CrawlLeg {
  const H = f.H, hip = f.joint('pelvis'), y = f.b.ground, h = hip.y - y, d = v3(sign(s) * Math.sin(o.az), 0, Math.cos(o.az)), a = hip.clone().add(v3(d.x * o.out[0], 0.02, -0.01 + d.z * o.out[1]).multiplyScalar(H)), pt = (r: number, up: number) => a.clone().addScaledVector(d, r * o.far * H).setY(y + up), pts = [a, pt(o.knee[0], h + o.knee[1] * H), pt(o.shin[0], h * o.shin[1]), pt(1, 0)];
  // neighbours step in turns, and so do the two sides
  return { s, i, d, pts, ids: addChain(f.b, `${id}_${i + 1}_${s}`, 'pelvis', pts, { toward: v3(0, 1, 0), leg: { half: (i % 2 ? (s === 'l' ? 'r' : 'l') : s) as 'l' | 'r', front: o.front } }) };
}
/** three pieces of leg, thickness as [share of the piece, radius] */
export function legFlesh(g: Builder, l: CrawlLeg, prof: Row[][], k: number) {
  const W = (j: number, t: number): W4 => (t < 0.12 && j ? [[l.ids[j], 0.5 + t * 4], [l.ids[j - 1], 0.5 - t * 4]] : t > 0.88 && j < 2 ? [[l.ids[j], 0.5 + (1 - t) * 4], [l.ids[j + 1], 0.5 - (1 - t) * 4]] : [[l.ids[j], 1]]);
  prof.forEach((q, j) => { const a = l.pts[j], e = l.pts[j + 1], n = q.length - 1; g.tube(q.map(([t]) => a.clone().lerp(e, t)), t => q[Math.round(t * n)][1] * k, 7, { w: t => W(j, q[Math.round(t * n)][0]), keep: true, normal: v3(-l.d.z, 0, l.d.x) }); });
}
/** two mandibles that open with the jaw. Places as shares of the height from the hips, measured by `P` */
export function fangs(f: Fit, m: MatInst, P: (a: number, b: number, c: number) => Vector3, o: { at: [number, number, number]; to: [number, number, number]; r: number; len: number }) {
  const u = P(0, 1, 0).distanceTo(P(0, 0, 0)); pair(f, ['Mandibles', m], ['Fangs', mat('horn', '#1c1412', { rough: 0.3 })], 'pelvis', (g, t) => { for (const s of [-1, 1]) { const p = P(s * o.at[0], o.at[1], o.at[2]), q = P(s * o.to[0], o.to[1], o.to[2]), id = addChain(f.b, `fang_${s > 0 ? 'l' : 'r'}`, 'pelvis', [p, q], { toward: v3(s * 0.6, 0.2, 1), hang: 0, wave: [1.5, 1], jaw: 1.1 }); g.tube([p, p.clone().lerp(q, 0.55).add(v3(s * 0.012 * f.H, 0, 0.02 * f.H)), q], k => u * o.r * [0.78, 1, 0.65][Math.round(k * 2)], 7, { w: () => [[id[0], 1]] }); thorn(t, q.clone().add(v3(0, 0.01 * f.H, 0)), v3(-s * 0.12, -1, 0.05).normalize(), o.len * u, o.r * 0.48 * u, { n: 5, bow: v3(-s * 0.4, 0, -0.5), w: [[id[0], 1]] }); } });
}
export const body = (label: string, color: string, fn: Shape['fn'], tone = true): Shape => ({ label, color, whole: {}, tone, fn });

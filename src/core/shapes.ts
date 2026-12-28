/**
 * Bodies that are not flesh: bare bones, golems of stone, ice or logs, and vegetables with a grudge.
 *
 * They stand on the same skeleton as everyone else, so all animations, crowds, ragdolls and exports work without knowing about them. Each one is a creature
 * feature marked `whole`: character.ts then leaves the skin away (apart from what `keep` names), and the pieces built here take its place as the body.
 * Bones and rocks are rigid: every piece hangs on exactly one bone. Vegetables are one skin, bent along the spine.
 */
import { Vector3 } from 'three';
import { ConvexHull } from 'three/examples/jsm/math/ConvexHull.js';
import { blockHead } from './block';
import { headMatrix, loft, skinMat } from './face';
import type { Fit } from './fit';
import { spline, v3, type Builder, type W4 } from './geo';
import { mat, mixHex, shade } from './materials';
import { clamp, lerp, noise3, Rng, smooth } from './rng';
import type { FeatureInst, MatInst } from './types';

const PI = Math.PI, SIDES = ['l', 'r'] as const, FINGERS = ['index', 'middle', 'ring', 'pinky', 'thumb'];
export interface Whole { /** bones whose skin stays: vegetables keep their arms and legs */ keep?: RegExp }
export type Shape = { label: string; color: string; whole: Whole; /** takes the skin colour of the character unless a type names one */ tone?: boolean; fn: (f: Fit, x: FeatureInst) => void };

// ---- tools -----------------------------------------------------------------------------------
/** closed convex shape around some points, flat sides */
export function hull(g: Builder, pts: Vector3[], w?: (p: Vector3) => W4) {
  for (const face of new ConvexHull().setFromPoints(pts).faces) {
    const loop: Vector3[] = []; let e = face.edge; do { loop.push(e.head().point); e = e.next; } while (e !== face.edge);
    const n = face.normal, ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z), uv = (p: Vector3): [number, number] => (ay > ax && ay > az ? [p.x, p.z] : ax > az ? [p.z, p.y] : [p.x, p.y]);
    const id = loop.map(p => g.vert(p, ...uv(p), w?.(p))); for (let i = 1; i + 1 < id.length; i++) g.tri(id[0], id[i], id[i + 1]);
  }
}
interface RockLook { /** corners */ n: number; /** 0..1 how uneven */ rough: number; /** 2 = round, 6 = nearly a box */ square: number }
/** a boulder. x, y, z: its three half axes */
export function rock(g: Builder, R: Rng, c: Vector3, x: Vector3, y: Vector3, z: Vector3, o: RockLook) {
  const pts: Vector3[] = [], turn = R.range(0, 6.28);
  for (let i = 0; i < o.n; i++) { const h = 1 - (2 * (i + 0.5)) / o.n, r = Math.sqrt(1 - h * h), a = turn + i * 2.39996, d = [Math.cos(a) * r, h, Math.sin(a) * r], k = (1 - o.rough * R.next()) / Math.pow(d.reduce((s, q) => s + Math.abs(q) ** o.square, 0), 1 / o.square); pts.push(c.clone().addScaledVector(x, d[0] * k).addScaledVector(y, d[1] * k).addScaledVector(z, d[2] * k)); }
  hull(g, pts);
}
/** the head as a box: x -1..1 across, y 0 at the chin and 1 at the crown, z -1..1 from back to face. Works for every art style */
export function headBox(f: Fit) {
  if (f.h.kind === 'block') { const D = blockHead(f.b.recipe), M = headMatrix(f.b), k = f.b.scale * f.b.headScale; return { at: (x: number, y: number, z: number) => v3(x * D.w, D.y0 + y * (D.y1 - D.y0), 0.45 + z * D.d).applyMatrix4(M), w: D.w * k, h: (D.y1 - D.y0) * k, d: D.d * k, eyeY: (D.eyeY - D.y0) / (D.y1 - D.y0), eyeX: D.eyeX / D.w }; }
  const eye = f.joint('eye_l'), hd = f.joint('head'), W = f.h.fields.headW; let top = -9, chin = 9, w = 0, z0 = 9, z1 = -9;
  for (let i = 0; i < f.h.bodyVerts; i++) { if (W[i] < 0.6) continue; const p = f.P(i); top = Math.max(top, p.y); if (p.z > hd.z + 0.04 * f.H) chin = Math.min(chin, p.y); if (Math.abs(p.y - eye.y) < 0.02 * f.H) { w = Math.max(w, Math.abs(p.x)); z0 = Math.min(z0, p.z); } if (Math.abs(p.y - eye.y - 0.03 * f.H) < 0.02 * f.H) z1 = Math.max(z1, p.z); }
  const zc = (z0 + z1) / 2, d = (z1 - z0) / 2, h = top - chin; w *= 0.94; return { at: (x: number, y: number, z: number) => v3(x * w, chin + y * h, zc + z * d), w, h, d, eyeY: (eye.y - chin) / h, eyeX: eye.x / w };
}
/** half width and depth of the torso at a height of the neutral body (hips 0, chest 4, shoulders 5) */
function trunk(f: Fit, yb: number) { const p = (a: number) => f.P(f.anchor(yb, a)), front = p(0).z, back = p(PI).z; return { y: f.yOf(yb), x: Math.max(p(PI / 2).x, 0.02), front, back, z: (front + back) / 2, d: (front - back) / 2 }; }
/** the space a foot takes up */
function footBox(f: Fit, s: 'l' | 'r') {
  const T = f.h.fields.legT, sg = s === 'l' ? 1 : -1; let x0 = 9, x1 = -9, z0 = 9, z1 = -9;
  for (let i = 0; i < f.h.bodyVerts; i++) if (T[i] > 1.95 && f.h.base[i * 3] * sg > 0 && f.arm(i) < 0.4) { const p = f.P(i); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
  return { cx: (x0 + x1) / 2, w: (x1 - x0) / 2, z0, z1, ground: f.b.ground, ankle: f.joint('foot_' + s), ball: f.joint('ball_' + s) };
}
/** the joints of a finger, tip included */
function finger(f: Fit, n: string, s: string) { const p = ['01', '02', '03'].map(k => f.joint(`${n}_${k}_${s}`)); p.push(p[2].clone().addScaledVector(p[2].clone().sub(p[1]), 0.85)); return p; }
const mean = (a: Float32Array) => a.reduce((x, y) => x + y, 0) / a.length;

// ---- bare bones --------------------------------------------------------------------------------
/** a long bone with thick ends */
function shaft(g: Builder, a: Vector3, b: Vector3, r: number, ends = 1.65, sides = 6) {
  const k = [0.85, ends, 1.05, 0.88, 1, ends * 0.95, 0.8], t = [0, 0.07, 0.22, 0.5, 0.8, 0.94, 1];
  g.tube(t.map(x => a.clone().lerp(b, x)), x => r * k[Math.round(x * 6)], sides, { keep: true });
}
function skeleton(f: Fit, x: FeatureInst) {
  const H = f.H, r = f.b.recipe, k = x.size, bone = mat('bone', x.color, { color2: shade(x.color, 0.55), wear: r.skin.dirt * 0.8 }), dark = mat('eye', '#0c0a09'), on = (g: Builder, n: string) => { g.bone = f.bone(n); };
  f.build('Bones', bone, g => {
    // ---- spine: one knob per vertebra, each on the nearest bone of the rig
    const J = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head'].map(n => ({ n, p: f.joint(n) })), back = trunk(f, 3.6).back, y0 = J[0].p.y - 0.01 * H, y1 = J[5].p.y + 0.01 * H, N = 11;
    const column = (y: number) => { let i = 0; while (i < 4 && J[i + 1].p.y < y) i++; const q = J[i].p.clone().lerp(J[i + 1].p, clamp((y - J[i].p.y) / (J[i + 1].p.y - J[i].p.y), 0, 1)); q.z = lerp(q.z, back + 0.045 * H, smooth(y0, y0 + 0.12 * H, y) * smooth(y1, y1 - 0.12 * H, y)); return q; };
    for (let i = 0; i < N; i++) { const y = lerp(y0, y1, (i + 0.5) / N), p = column(y), h = ((y1 - y0) / N) * 0.42, w = lerp(0.03, 0.019, i / N) * H * k; let b = 0; while (b < 4 && J[b + 1].p.y < y) b++; on(g, J[b].n); g.tube([-1, -0.55, 0.55, 1].map(q => p.clone().add(v3(0, q * h, 0))), t => w * (t < 0.1 || t > 0.9 ? 0.8 : 1), 6); if (i > 0 && i < N - 1) g.tube([p.clone().add(v3(0, 0, -w * 0.7)), p.clone().add(v3(0, -h * 0.7, -w * 1.9))], t => w * 0.42 * (1 - 0.6 * t), 4); }
    // ---- pelvis: two blades, the tail bone and the arch in front
    const hip = f.joint('thigh_l'), P = trunk(f, 0.9), top = P.y + 0.035 * H, hx = P.x * 0.86; on(g, 'pelvis');
    for (const s of [-1, 1]) { hull(g, [[0.3, top - 0.02 * H, P.back + 0.03 * H], [0.95, top + 0.004 * H, P.z - 0.01 * H], [1, top - 0.02 * H, P.z + 0.4 * P.d], [0.82, hip.y + 0.01 * H, P.z + 0.45 * P.d], [0.62, hip.y - 0.02 * H, P.z - 0.1 * P.d], [0.25, hip.y + 0.02 * H, P.back + 0.045 * H], [0.7, top - 0.005 * H, P.z - 0.55 * P.d]].map(([a, y, z]) => v3(s * a * hx, y, z)));
      g.tube(spline([v3(s * hx * 0.72, hip.y + 0.005 * H, P.z + 0.3 * P.d), v3(s * hx * 0.4, hip.y - 0.03 * H, P.z + 0.62 * P.d), v3(0, hip.y - 0.025 * H, P.z + 0.72 * P.d)], 4), () => 0.017 * H * k, 5); }
    hull(g, [[-0.3, top - 0.01 * H, 0.03], [0.3, top - 0.01 * H, 0.03], [-0.22, top - 0.015 * H, 0.065], [0.22, top - 0.015 * H, 0.065], [0, hip.y - 0.02 * H, 0.03], [0, hip.y - 0.01 * H, 0.052]].map(([a, y, z]) => v3(a * hx, y, P.back + z * H)));
    // ---- ribs, from the spine round to the breastbone
    const ribs = 6, front: Vector3[] = [];
    for (let i = 0; i < ribs; i++) { const u = i / (ribs - 1), yb = lerp(5.0, 2.75, u), T = trunk(f, yb), sx = T.x * lerp(0.7, 0.92, Math.sin(Math.min(1, u * 1.3 + 0.12) * PI * 0.62)), drop = lerp(0.03, 0.075, u) * H, open = i === ribs - 1 ? 1.0 : i === ribs - 2 ? 0.55 : 0.2; on(g, yb > 3.4 ? 'spine_03' : 'spine_02');
      for (const s of [-1, 1]) { const pts = Array.from({ length: 8 }, (_, j) => { const a = lerp(PI - 0.12, open, j / 7); return v3(s * Math.sin(a) * sx, T.y + 0.02 * H - drop * smooth(PI, 0.3, a), T.z + Math.cos(a) * T.d * (Math.cos(a) > 0 ? 0.86 : 0.8)); }); g.tube(pts, t => lerp(0.0125, 0.0105, t) * H * k, 4, { keep: true, flat: 1.35 }); if (s > 0 && i < 4) front.push(pts[7].clone().setX(0)); } }
    on(g, 'spine_03'); hull(g, [front[0].clone().add(v3(0, 0.025 * H, 0)), front[1], front[3].clone().add(v3(0, -0.02 * H, 0))].flatMap((p, i) => [-1, 1].flatMap(s => [0.002, 0.018].map(z => p.clone().add(v3(s * [0.034, 0.022, 0.013][i] * H * k, 0, z * H))))));
    for (const s of SIDES) {
      const j = (n: string) => f.joint(`${n}_${s}`), sg = s === 'l' ? 1 : -1, ring = (w: 'arm' | 'leg', t: number) => mean(f.limbRing(s, w, t, 8, 0).r);
      // ---- collar bone, shoulder blade, arm
      const sh = j('upperarm'), C = trunk(f, 4.4); on(g, 'clavicle_' + s); g.tube(spline([front[0].clone().add(v3(sg * 0.03 * H, 0.03 * H, 0)), sh.clone().lerp(front[0], 0.45).add(v3(0, 0.035 * H, 0.012 * H)), sh.clone().add(v3(-sg * 0.005 * H, 0.035 * H, 0))], 4), () => 0.0135 * H * k, 5);
      hull(g, [[0.98, 0.03, 0.045], [0.4, 0.015, 0.012], [0.36, -0.02, 0.03], [0.56, -0.13, 0.015], [0.66, -0.12, 0.03], [0.98, -0.02, 0.05]].flatMap(([a, y, z]) => [0, 0.012].map(d => v3(sh.x * a, sh.y + y * H, C.back + (z + d) * H))));
      const el = j('lowerarm'), wr = j('hand'), ru = Math.min(ring('arm', 0.6) * 0.42, 0.026 * H) * k, along = wr.clone().sub(el).normalize(), side = along.clone().cross(v3(0, 0, 1)).normalize().cross(along).normalize(); on(g, 'upperarm_' + s); shaft(g, sh, el, ru, 1.7);
      on(g, 'lowerarm_' + s); for (const q of [-1, 1]) shaft(g, el.clone().addScaledVector(side, q * ru * 0.75), wr.clone().addScaledVector(side, q * ru * 0.95).addScaledVector(along, -0.008 * H), ru * (q > 0 ? 0.72 : 0.62), 1.45, 5);
      // ---- hand
      const F = FINGERS.map(n => finger(f, n, s)), gap = F[0][0].distanceTo(F[1][0]), rf = Math.min(gap * 0.36, 0.013 * H) * k; on(g, 'hand_' + s); g.tube([wr.clone().addScaledVector(along, -0.004 * H), wr.clone().lerp(F[1][0], 0.32)], () => gap * 1.05, 6, { flat: 0.5, normal: F[0][0].clone().sub(F[3][0]).cross(along).normalize() });
      F.forEach((p, i) => { if (i < 4) { on(g, 'hand_' + s); g.tube([wr.clone().lerp(p[0], 0.25), p[0]], t => rf * (t < 0.5 ? 0.85 : 1.1), 4); } for (let q = 0; q < 3; q++) { on(g, `${FINGERS[i]}_0${q + 1}_${s}`); g.tube([p[q], p[q].clone().lerp(p[q + 1], 0.94)], t => rf * lerp(1.12, 0.8, t) * (1 - q * 0.08), 4); } });
      // ---- leg
      const th = j('thigh'), kn = j('calf'), an = j('foot'), rl = Math.min(ring('leg', 0.6) * 0.36, 0.034 * H) * k, B = footBox(f, s); on(g, 'thigh_' + s); shaft(g, th.clone().add(v3(sg * 0.012 * H, 0, 0)), kn, rl, 1.6); g.tube([th.clone().add(v3(sg * 0.012 * H, -0.01 * H, 0)), th.clone().add(v3(-sg * 0.03 * H, 0.014 * H, 0))], () => rl * 1.05, 5);
      on(g, 'calf_' + s); shaft(g, kn, an, rl * 0.88, 1.7); shaft(g, kn.clone().add(v3(sg * rl * 1.5, -0.03 * H, -rl * 0.5)), an.clone().add(v3(sg * rl * 1.1, 0, -rl * 0.2)), rl * 0.42, 1.5, 4); hull(g, [[0, 1.4, 1.2], [1, 0.3, 1.2], [-1, 0.3, 1.2], [0, -1.1, 1.3], [0, 0.2, 2]].map(([a, y, z]) => v3(kn.x + a * rl, kn.y + y * rl, kn.z + z * rl)));
      // ---- foot: heel, arch, toes
      const gy = B.ground, w = B.w * 0.8, bz = B.ball.z; on(g, 'foot_' + s); hull(g, [[-0.45, 0, B.z0 + 0.01 * H], [0.45, 0, B.z0 + 0.01 * H], [-0.4, 0.05 * H, B.z0 + 0.012 * H], [0.4, 0.05 * H, B.z0 + 0.012 * H], [-0.5, an.y - gy, an.z], [0.5, an.y - gy, an.z], [0.45, 0, an.z + 0.03 * H], [-0.45, 0, an.z + 0.03 * H], [0.4, (an.y - gy) * 0.8, an.z + 0.04 * H], [-0.4, (an.y - gy) * 0.8, an.z + 0.04 * H]].map(([a, y, z]) => v3(B.cx + a * w, gy + y, z)));
      for (let i = 0; i < 4; i++) { const u = (i / 3) * 2 - 1, tx = B.cx + sg * u * w * -0.78, big = i === 0 ? 1.35 : 1, len = (B.z1 - bz) * [0.95, 0.98, 0.9, 0.78][i], q = w * 0.24; on(g, 'foot_' + s); g.tube([v3(lerp(B.cx, tx, 0.5), gy + (an.y - gy) * 0.55, an.z + 0.02 * H), v3(tx, gy + q * 1.15, bz)], t => q * lerp(0.95, 1.12, t), 4); on(g, 'ball_' + s); g.tube([v3(tx, gy + q * 1.1, bz), v3(tx, gy + q * 0.95, bz + len)], t => q * big * lerp(1.05, 0.72, t), 4); }
    }
  }, 'pelvis', 14);
  skull(f, bone, dark, r.eyes.glow > 0.05 ? mat('glow', r.eyes.color, { emissive: 0.5 + 0.35 * r.eyes.glow }) : null);
}
/** a skull that fits inside the head it replaces, so every helmet sits right. The jaw is a piece of its own and opens */
export function skull(f: Fit, bone: MatInst, dark: MatInst, glow: MatInst | null) {
  const B = headBox(f), at = B.at, e = B.eyeY, ex = clamp(B.eyeX, 0.36, 0.52), quad = (a: number[], b: number[], c: number[], d: number[]) => [a, b, c, d].map(q => at(q[0], q[1], q[2]));
  const slab = (g: Builder, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, pinch = 1) => loft(g, [quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]), (() => { const c = (x0 + x1) / 2, h = ((x1 - x0) / 2) * pinch; return quad([c - h, y0, z1], [c + h, y0, z1], [c + h, y1, z1], [c - h, y1, z1]); })()]);
  f.build('Skull', bone, g => {
    // brain case: deep behind the eyes, overhanging above them
    const row = (y: number, w: number, front: number, back: number, cut = 0.3) => [[-w + cut * w, front], [w - cut * w, front], [w, front - cut * 1.2], [w, -back + cut], [w - cut * w, -back], [-w + cut * w, -back], [-w, -back + cut], [-w, front - cut * 1.2]].map(([x, z]) => at(x, y, z));
    loft(g, [row(e - 0.2, 0.5, 0.4, 0.42), row(e - 0.13, 0.68, 0.58, 0.78), row(e + 0.02, 0.88, 0.6, 0.98), row(e + 0.105, 0.93, 0.62, 1.02), row(e + 0.11, 0.93, 0.96, 1.02), row(e + 0.2, 0.99, 1.0, 1.02), row(e + 0.36, 0.94, 0.88, 0.92), row(0.995, 0.6, 0.5, 0.58)]);
    loft(g, [quad([-0.09, e + 0.13, 0.55], [0.09, e + 0.13, 0.55], [0.09, e + 0.13, 0.97], [-0.09, e + 0.13, 0.97]), quad([-0.11, e, 0.55], [0.11, e, 0.55], [0.08, e, 0.99], [-0.08, e, 0.99]), quad([-0.15, e - 0.09, 0.55], [0.15, e - 0.09, 0.55], [0.1, e - 0.08, 1.04], [-0.1, e - 0.08, 1.04])]);
    for (const s of [-1, 1]) g.tube([at(s * 0.9, e - 0.04, -0.15), at(s * 0.88, e - 0.08, 0.3), at(s * 0.68, e - 0.12, 0.76), at(s * 0.3, e - 0.17, 0.9)], t => B.w * lerp(0.12, 0.17, t), 5); // cheek bones
    loft(g, [quad([-0.42, e - 0.14, 0.3], [0.42, e - 0.14, 0.3], [0.32, e - 0.14, 0.9], [-0.32, e - 0.14, 0.9]), quad([-0.52, e - 0.27, 0.3], [0.52, e - 0.27, 0.3], [0.44, e - 0.27, 0.94], [-0.44, e - 0.27, 0.94])]);
    for (let i = 0; i < 6; i++) { const u = (i - 2.5) / 2.5; slab(g, u * 0.4 - 0.066, u * 0.4 + 0.066, e - 0.335, e - 0.265, 0.7 - Math.abs(u) * 0.1, 0.94 - 0.13 * u * u, 0.9); }
  }, 'head', 14);
  f.build('Jaw', bone, g => {
    const y = e - 0.44; for (const s of [-1, 1]) g.tube([at(s * 0.84, e - 0.08, -0.12), at(s * 0.82, y + 0.12, -0.06), at(s * 0.7, y + 0.03, 0.12), at(s * 0.46, y + 0.01, 0.66), at(s * 0.14, y, 0.86)], t => B.w * lerp(0.1, 0.17, t), 5);
    slab(g, -0.32, 0.32, y - 0.05, y + 0.07, 0.55, 0.96, 0.8);
    for (let i = 0; i < 6; i++) { const u = (i - 2.5) / 2.5; slab(g, u * 0.37 - 0.06, u * 0.37 + 0.06, y + 0.05, y + 0.105, 0.6 - Math.abs(u) * 0.1, 0.9 - 0.15 * u * u, 0.9); }
  }, 'jaw', 14);
  f.build('Hollows', dark, g => { for (const s of [-1, 1]) slab(g, s * ex - 0.3, s * ex + 0.3, e - 0.1, e + 0.108, 0.5, 0.63, 0.94); loft(g, [quad([-0.13, e - 0.17, 0.8], [0.13, e - 0.17, 0.8], [0.03, e - 0.06, 0.95], [-0.03, e - 0.06, 0.95]), quad([-0.12, e - 0.17, 0.945], [0.12, e - 0.17, 0.945], [0.02, e - 0.065, 1.055], [-0.02, e - 0.065, 1.055])]); slab(g, -0.36, 0.36, e - 0.36, e - 0.27, 0.2, 0.62); }, 'head', 14);
  if (glow) f.build('Eye lights', glow, g => { for (const s of [-1, 1]) { const p = at(s * ex, e + 0.005, 0.68); g.at(p.x, p.y, p.z, 0, 0, 0, () => g.sphere(B.w * 0.12, 6, 4)); } }, 'head', 14);
}

// ---- golems --------------------------------------------------------------------------------------
interface GolemLook extends RockLook { mat: string; dark: number; /** glows between the pieces */ core?: string; /** share of the size of the flesh it replaces */ bulk: number; extra?: 'moss' | 'shards' | 'rivets' | 'rune' | 'snowman' | 'branches' | 'embers'; /** arms and legs are logs with cut ends */ logs?: boolean }
const GOLEMS: Record<string, [label: string, color: string, look: GolemLook]> = {
  stonegolem: ['Stone body', '#8a877e', { n: 20, rough: 0.2, square: 4, mat: 'stone', dark: 0.35, bulk: 1.18 }],
  mossgolem: ['Mossy stone body', '#7b7a6c', { n: 20, rough: 0.22, square: 3.4, mat: 'stone', dark: 0.35, bulk: 1.18, extra: 'moss' }],
  claygolem: ['Clay body', '#a8674a', { n: 34, rough: 0.05, square: 3, mat: 'ceramic', dark: 0.6, bulk: 1.08, extra: 'rune' }],
  irongolem: ['Iron body', '#6f7276', { n: 26, rough: 0.03, square: 7, mat: 'iron', dark: 0.35, core: '#ff8a2a', bulk: 1.06, extra: 'rivets' }],
  icegolem: ['Ice body', '#a9d8ee', { n: 16, rough: 0.24, square: 3, mat: 'crystal', dark: 0.7, bulk: 1.14, extra: 'shards' }],
  lavagolem: ['Lava body', '#3a302e', { n: 18, rough: 0.26, square: 3.6, mat: 'stone', dark: 0.5, core: '#ff5a14', bulk: 1.12, extra: 'embers' }],
  crystalgolem: ['Crystal body', '#8a5ad8', { n: 13, rough: 0.28, square: 2.6, mat: 'crystal', dark: 0.5, core: '#d8a8ff', bulk: 1.1, extra: 'shards' }],
  woodgolem: ['Log body', '#7a5a3a', { n: 22, rough: 0.14, square: 3.4, mat: 'barkskin', dark: 0.5, bulk: 1.0, extra: 'branches', logs: true }],
  snowgolem: ['Snow body', '#eef3f6', { n: 40, rough: 0.03, square: 2.1, mat: 'ceramic', dark: 0.85, bulk: 1.2, extra: 'snowman' }],
};
function golem(f: Fit, x: FeatureInst, o: GolemLook) {
  const H = f.H, r = f.b.recipe, R = new Rng(r.seed * 31 + 7), K = o.bulk * x.size, c1 = x.color, skin = mat(o.mat, c1, { color2: shade(c1, 0.66), wear: r.skin.dirt * 0.6 }), joint = o.core ? mat('glow', o.core, { emissive: 0.5 }) : mat(o.mat === 'crystal' || o.mat === 'ceramic' ? o.mat : 'stone', shade(c1, o.dark)), X = v3(1, 0, 0), Y = v3(0, 1, 0), Z = v3(0, 0, 1), on = (g: Builder, n: string) => { g.bone = f.bone(n); };
  const T = { hips: trunk(f, 0.5), belly: trunk(f, 2.1), chest: trunk(f, 4.1) }, sh = f.joint('upperarm_l'), neck = f.joint('neck_01'), HB = headBox(f), e = HB.eyeY;
  const box = (g: Builder, c: Vector3, w: number, h: number, d: number, tilt = 0, look: RockLook = o) => rock(g, R, c, X.clone().multiplyScalar(w), Y.clone().applyAxisAngle(X, tilt).multiplyScalar(h), Z.clone().applyAxisAngle(X, tilt).multiplyScalar(d), look);
  f.build('Pieces', skin, g => {
    on(g, 'pelvis'); box(g, v3(0, T.hips.y + 0.03 * H, T.hips.z), T.hips.x * 1.0 * K, 0.1 * H, T.hips.d * 1.05 * K);
    on(g, 'spine_01'); box(g, v3(0, T.belly.y, T.belly.z), T.belly.x * 0.98 * K, 0.105 * H, T.belly.d * 1.1 * K);
    on(g, 'spine_03'); { const y0 = T.belly.y + 0.05 * H, y1 = neck.y + 0.005 * H; box(g, v3(0, (y0 + y1) / 2, T.chest.z), Math.max(T.chest.x, sh.x * 0.86) * K, (y1 - y0) / 2, T.chest.d * 1.15 * K, 0.05); }
    on(g, 'head'); { const c = HB.at(0, 0.56, 0); box(g, c, HB.w * 0.98 * Math.sqrt(K), HB.h * 0.47, HB.d * 0.98); const b = HB.at(0, e + 0.15, 0.86); box(g, b, HB.w * 0.86, HB.h * 0.085, HB.d * 0.26, 0.15); }
    on(g, 'jaw'); { const c = HB.at(0, e - 0.36, 0.32); box(g, c, HB.w * 0.82, HB.h * 0.11, HB.d * 0.74); }
    for (const s of SIDES) {
      const sg = s === 'l' ? 1 : -1, piece = (which: 'arm' | 'leg', t0: number, t1: number, k: number) => { const m = f.limbRing(s, which, (t0 + t1) / 2, 8, 0), a = f.limbRing(s, which, t0, 8, 0).c, b = f.limbRing(s, which, t1, 8, 0).c, rad = mean(m.r) * k * K, half = a.distanceTo(b) / 2;
        if (o.logs) { const d = b.clone().sub(a).normalize(); g.tube([a.clone().addScaledVector(d, -half * 0.12), a.clone().lerp(b, 0.12), a.clone().lerp(b, 0.85), b.clone().addScaledVector(d, half * 0.1)], q => rad * (q < 0.1 ? 0.8 : q > 0.9 ? 0.86 : 1), 7); return; }
        rock(g, R, m.c, m.x.clone().multiplyScalar(rad), m.y.clone().multiplyScalar(half * 1.08), m.z.clone().multiplyScalar(rad), o); };
      on(g, 'upperarm_' + s); { const q = f.joint('upperarm_' + s), rad = mean(f.limbRing(s, 'arm', 0.35, 8, 0).r) * 1.35 * K; box(g, q.clone().add(v3(sg * 0.01 * H, 0.004 * H, 0)), rad, rad * 0.95, rad); } piece('arm', 0.3, 0.9, 1.02);
      on(g, 'lowerarm_' + s); piece('arm', 1.08, 1.92, 1.32);
      { const w = f.joint('hand_' + s), F = FINGERS.map(n => finger(f, n, s)), across = F[0][0].clone().sub(F[3][0]), along = F[1][0].clone().sub(w), n = along.clone().cross(across).normalize(), gap = across.length() / 3; on(g, 'hand_' + s); rock(g, R, w.clone().lerp(F[1][0], 0.56), across.clone().normalize().multiplyScalar(gap * 2.15), along.clone().multiplyScalar(0.52), n.clone().multiplyScalar(gap * 1.0), o);
        F.forEach((p, i) => { for (let q = 0; q < 3; q++) { on(g, `${FINGERS[i]}_0${q + 1}_${s}`); g.tube([p[q], p[q + 1]], t => gap * 0.56 * lerp(1.06, 0.92, t) * (1 - q * 0.05) * (i === 4 ? 1.1 : 1), o.square < 3.2 ? 5 : 4); } }); }
      on(g, 'thigh_' + s); piece('leg', 0.18, 0.9, 1.06); on(g, 'calf_' + s); piece('leg', 1.08, 1.86, 1.24); { const q = f.joint('calf_' + s), rad = mean(f.limbRing(s, 'leg', 1, 8, 0).r) * 0.7 * K; box(g, q.clone().add(v3(0, 0, rad * 1.0)), rad, rad * 1.05, rad * 0.7); }
      { const B = footBox(f, s), h = Math.max(0.05 * H, B.ankle.y - B.ground), mid = B.ball.z - 0.005 * H; const slab = (z0: number, z1: number, w: number, h0: number, h1: number) => hull(g, [[-1, 0, z0], [1, 0, z0], [-1, 0, z1], [1, 0, z1], [-0.86, h0, z0 + 0.012 * H], [0.86, h0, z0 + 0.012 * H], [-0.8, h1, z1 - 0.01 * H], [0.8, h1, z1 - 0.01 * H], [-1.06, h0 * 0.45, (z0 + z1) / 2], [1.06, h0 * 0.45, (z0 + z1) / 2]].map(([a, y, z]) => v3(B.cx + a * w, B.ground + y, z))); on(g, 'foot_' + s); slab(B.z0 - 0.008 * H, mid, B.w * 1.04 * Math.sqrt(K), h * 1.12, h * 0.95); on(g, 'ball_' + s); slab(mid + 0.004 * H, B.z1 + 0.004 * H, B.w * 1.0 * Math.sqrt(K), h * 0.72, h * 0.42); }
    }
  }, 'pelvis', o.n > 30 ? 26 : 12);
  // what holds the pieces together: seen in the gaps and when a joint bends
  f.build('Joints', joint, g => { const ball = (p: Vector3, rad: number) => g.at(p.x, p.y, p.z, 0, 0, 0, () => g.sphere(rad, 7, 5)), way = (a: Vector3, b: Vector3, rad: number) => g.tube([a, b], () => rad, 6);
    on(g, 'spine_02'); way(v3(0, T.hips.y, T.hips.z), v3(0, neck.y - 0.05 * H, T.chest.z), T.belly.x * 0.72); on(g, 'neck_01'); way(v3(0, neck.y - 0.04 * H, neck.z), HB.at(0, 0.2, -0.05), HB.w * 0.55);
    for (const s of SIDES) { const rad = (w: 'arm' | 'leg', t: number) => mean(f.limbRing(s, w, t, 8, 0).r); on(g, 'upperarm_' + s); way(f.joint('upperarm_' + s), f.joint('lowerarm_' + s), rad('arm', 0.6) * 0.72); on(g, 'lowerarm_' + s); ball(f.joint('lowerarm_' + s), rad('arm', 1) * 0.92); way(f.joint('lowerarm_' + s), f.joint('hand_' + s), rad('arm', 1.9) * 0.8); on(g, 'thigh_' + s); ball(f.joint('thigh_' + s), rad('leg', 0.3) * 0.85); way(f.joint('thigh_' + s), f.joint('calf_' + s), rad('leg', 0.9) * 0.72); on(g, 'calf_' + s); ball(f.joint('calf_' + s), rad('leg', 1) * 0.9); way(f.joint('calf_' + s), f.joint('foot_' + s), rad('leg', 1.9) * 0.8); } }, 'pelvis', 14);
  // ---- face
  const snow = o.extra === 'snowman', eyes = snow ? mat('stone', '#1c1a19') : mat('glow', r.eyes.color, { emissive: 0.5 + 0.35 * r.eyes.glow }), zE = 0.965, dot = (g: Builder, a: number, y: number, z: number, s: number) => { const p = HB.at(a, y, z); box(g, p, s, s, s * 0.6, 0, { n: 12, rough: 0.1, square: 2.4 }); };
  if (r.face.eyes !== 'none') f.build('Eyes', eyes, g => { if (snow) for (const s of [-1, 1]) dot(g, s * 0.38, e + 0.02, 0.98, HB.w * 0.15); else for (const s of [-1, 1]) loft(g, [0.7, zE + 0.05].map(z => [[-0.17, -0.055], [0.15, -0.055], [0.17, 0.055], [-0.17, 0.0]].map(([a, y]) => HB.at(s * (0.42 + a), e - 0.01 + y, z)))); }, 'head', 14);
  f.build('Mouth', snow ? eyes : joint, g => { if (snow) for (let i = -2; i <= 2; i++) dot(g, i * 0.17, e - 0.26 - 0.022 * (2 - Math.abs(i)) * (r.face.mouth === 'frown' ? -1 : 1), 0.92 - 0.04 * Math.abs(i), HB.w * 0.085); else hull(g, [-1, 1].flatMap(s => [HB.at(s * 0.62, e - 0.2, 0.3), HB.at(s * 0.5, e - 0.2, 0.86), HB.at(s * 0.62, e - 0.27, 0.3), HB.at(s * 0.5, e - 0.27, 0.86)])); }, 'head', 14);
  // ---- what makes each kind its own
  if (snow) f.build('Carrot nose', mat('skin', '#e07a24', { color2: '#b8541a' }), g => g.tube([HB.at(0, e - 0.07, 0.8), HB.at(0.02, e - 0.08, 1.35), HB.at(0.05, e - 0.12, 1.95)], t => HB.w * 0.15 * (1 - t * 0.92), 6), 'head', 14);
  if (o.extra === 'rune') f.build('Word of life', mat('glow', '#ffd27a', { emissive: 1 }), g => { const line = (a: number, y: number, w: number, h: number, t = 0) => loft(g, [0.9, 1.075].map(z => [[-w, -h], [w, -h], [w, h], [-w, h]].map(([p, q]) => HB.at(a + p + q * t, e + 0.29 + q, z)))); line(-0.24, 0, 0.026, 0.06); line(-0.12, 0, 0.026, 0.06, 1.2); line(0.05, 0, 0.026, 0.06); line(0.24, 0, 0.026, 0.06, -1.2); }, 'head', 14);
  if (o.extra === 'rivets') f.build('Rivets', mat('bronze'), g => { on(g, 'spine_03'); for (const y of [3.4, 4.9]) for (const a of [-0.75, -0.3, 0.3, 0.75]) f.mount(g, y, a, 0.022 + (K - 1) * 0.1, () => g.at(0, 0, 0, PI / 2, 0, 0, () => g.cyl(0.013, 0.009, 0.02, 6))); for (const s of [-1, 1]) { const p = HB.at(s * 0.98, e + 0.02, 0); g.bone = f.bone('head'); g.tube([p, p.clone().add(v3(s * 0.035 * H, 0, 0))], () => HB.w * 0.2, 6); } }, 'spine_03', 14);
  if (o.extra === 'moss') f.build('Moss', mat('fur', '#5f7a34', { color2: '#3f5a26' }), g => { const pad = (c: Vector3, w: number, h: number, d: number) => box(g, c, w, h, d, 0, { n: 16, rough: 0.22, square: 2.2 }); on(g, 'head'); pad(HB.at(0.12, 1.0, -0.1), HB.w * 0.8, HB.h * 0.1, HB.d * 0.8); on(g, 'spine_03'); pad(v3(0.01 * H, neck.y - 0.012 * H, T.chest.z - T.chest.d * 0.9), sh.x * 0.75, 0.05 * H, 0.06 * H); for (const s of SIDES) { on(g, 'upperarm_' + s); const q = f.joint('upperarm_' + s); pad(q.clone().add(v3(0, 0.062 * H * K, 0)), 0.07 * H, 0.028 * H, 0.075 * H); } }, 'spine_03', 14);
  if (o.extra === 'shards' || o.extra === 'embers') f.build(o.extra === 'shards' ? 'Shards' : 'Vents', o.extra === 'shards' ? mat('crystal', mixHex(c1, '#ffffff', 0.35)) : joint, g => { const shard = (b: string, p: Vector3, d: Vector3, len: number, rad: number) => { on(g, b); const n = d.normalize(); g.tube([p.clone().addScaledVector(n, -0.03 * H), p.clone().addScaledVector(n, len * 0.6), p.clone().addScaledVector(n, len)], t => (o.extra === 'embers' ? rad * (1 - t * 0.55) : t > 0.9 ? 0.0006 : rad * (1 - 0.15 * t)), 5); };
    for (const s of SIDES) { const sg = s === 'l' ? 1 : -1, q = f.joint('upperarm_' + s), top = q.y + 0.055 * H; shard('upperarm_' + s, v3(q.x + sg * 0.01 * H, top, q.z), v3(sg * 0.5, 1, 0), 0.12 * H, 0.026 * H); shard('upperarm_' + s, v3(q.x - sg * 0.03 * H, top, q.z - 0.02 * H), v3(sg * 0.1, 1, -0.4), 0.16 * H, 0.022 * H); const l = f.limbRing(s, 'arm', 1.3, 8, 0), out = l.x.clone().multiplyScalar(sg).addScaledVector(l.z, -0.5).normalize(); shard('lowerarm_' + s, l.c.clone().addScaledVector(out, mean(l.r) * 1.1), out.clone().addScaledVector(l.y, -0.7), 0.1 * H, 0.018 * H); }
    for (const [a, y, l] of [[0, 4.9, 0.17], [-0.05, 4.2, 0.13], [0.06, 3.5, 0.1]]) { const t = trunk(f, y); shard('spine_03', v3(a * H, t.y, t.back - 0.01 * H), v3(a * 3, 0.9, -0.8), l * H, 0.028 * H); } }, 'spine_03', 14);
  if (o.extra === 'branches') { const twig = (g: Builder, p: Vector3, d: Vector3, len: number, rad: number) => { const q = p.clone().addScaledVector(d, len * 0.55), t = p.clone().addScaledVector(d, len).add(v3(0, len * 0.25, 0)); g.tube([p.clone().addScaledVector(d, -0.03 * H), q, t], u => rad * (1 - 0.7 * u), 5); g.tube([q, q.clone().addScaledVector(d, len * 0.25).add(v3(0, len * 0.3, len * 0.25))], u => rad * 0.55 * (1 - 0.6 * u), 4); return t; }, tips: [string, Vector3][] = [];
    f.build('Branches', skin, g => { for (const s of SIDES) { const sg = s === 'l' ? 1 : -1, q = f.joint('upperarm_' + s); on(g, 'upperarm_' + s); tips.push(['upperarm_' + s, twig(g, q.clone().add(v3(sg * 0.01 * H, 0.05 * H, -0.01 * H)), v3(sg * 0.45, 0.9, -0.15).normalize(), 0.16 * H, 0.016 * H)]); on(g, 'head'); tips.push(['head', twig(g, HB.at(sg * 0.5, 0.94, -0.1), v3(sg * 0.5, 0.85, -0.05).normalize(), 0.13 * H, 0.013 * H)]); } }, 'head', 14);
    f.build('Leaves', mat('fur', '#6a7f33', { color2: '#46591f' }), g => tips.forEach(([b, p]) => { on(g, b); box(g, p, 0.045 * H, 0.032 * H, 0.045 * H, 0, { n: 14, rough: 0.25, square: 2.2 }); }), 'head', 14);
    f.build('Cut ends', mat('wood', '#c9a26a', { color2: '#9a7440' }), g => { on(g, 'spine_03'); for (const s of [-1, 1]) f.mount(g, 3.7, s * 0.5, 0.026, () => g.at(0, 0, 0, PI / 2, 0, 0, () => g.cyl(0.03, 0.026, 0.02, 7))); }, 'spine_03', 14); }
}

// ---- vegetables with a grudge ----------------------------------------------------------------------
type Top = 'fronds' | 'shoots' | 'calyx' | 'rosette' | 'stalk' | 'husk' | 'florets' | 'cap' | 'scales' | 'sprouts' | 'wraps' | 'spears' | 'none';
interface VegLook { /** half width at heights 0 (between the legs) to 1 (top of the head), in shoulder widths */ p: [y: number, r: number][]; lobes?: number; cut?: number; /** lumpy like a potato */ lumps?: number; mat?: string; color2?: string; /** colour of the lower part, and where it ends */ foot?: [string, number]; /** rings round the body, like a carrot */ rings?: boolean; top: Top; green?: string; /** height of the eyes */ eye?: number; sides?: number; /** depth compared with the width */ deep?: number }
const VEG: Record<string, [label: string, color: string, look: VegLook]> = {
  carrot: ['Carrot', '#e8792a', { p: [[-0.06, 0.34], [0.02, 0.62], [0.2, 0.84], [0.45, 1.06], [0.7, 1.22], [0.88, 1.2], [0.97, 0.86], [1, 0.3]], rings: true, top: 'fronds', green: '#4f8a34' }],
  onion: ['Onion', '#c98a3f', { p: [[-0.05, 0.5], [0.04, 0.95], [0.2, 1.4], [0.42, 1.62], [0.62, 1.52], [0.8, 1.08], [0.92, 0.6], [1.04, 0.3], [1.1, 0.16]], lobes: 12, cut: 0.05, top: 'shoots', green: '#9ab04a', eye: 0.62 }],
  redonion: ['Red onion', '#8a2f5a', { p: [[-0.05, 0.5], [0.04, 0.95], [0.2, 1.36], [0.42, 1.56], [0.62, 1.46], [0.8, 1.04], [0.92, 0.6], [1.04, 0.3], [1.1, 0.16]], lobes: 12, cut: 0.05, top: 'shoots', green: '#8aa04a', eye: 0.62 }],
  potato: ['Potato', '#b08a56', { p: [[-0.06, 0.55], [0.04, 0.98], [0.22, 1.22], [0.48, 1.26], [0.72, 1.18], [0.9, 0.92], [0.99, 0.4]], lumps: 0.13, top: 'sprouts', green: '#c9b27a' }],
  tomato: ['Tomato', '#d0331f', { p: [[-0.05, 0.7], [0.05, 1.2], [0.22, 1.62], [0.45, 1.82], [0.68, 1.74], [0.86, 1.36], [0.96, 0.8], [0.94, 0.25]], lobes: 6, cut: 0.07, mat: 'ceramic', top: 'calyx', green: '#3f7a2f', eye: 0.6 }],
  pumpkin: ['Pumpkin', '#e07a1c', { p: [[-0.05, 0.75], [0.03, 1.3], [0.2, 1.82], [0.42, 2.02], [0.64, 1.94], [0.82, 1.5], [0.93, 0.85], [0.9, 0.25]], lobes: 8, cut: 0.16, sides: 16, top: 'stalk', green: '#5a7a34', eye: 0.58 }],
  turnip: ['Turnip', '#ece4d6', { p: [[-0.06, 0.42], [0.03, 0.85], [0.2, 1.3], [0.42, 1.56], [0.66, 1.56], [0.84, 1.24], [0.95, 0.72], [1, 0.3]], foot: ['#8f3f7a', -0.62], top: 'rosette', green: '#5a8f3a', eye: 0.62 }],
  beet: ['Beetroot', '#7a1f3f', { p: [[-0.06, 0.42], [0.03, 0.85], [0.2, 1.28], [0.42, 1.5], [0.66, 1.48], [0.84, 1.16], [0.95, 0.66], [1, 0.3]], rings: true, top: 'rosette', green: '#4a7a2f', eye: 0.62 }],
  radish: ['Radish', '#d0304f', { p: [[-0.06, 0.34], [0.03, 0.72], [0.2, 1.16], [0.42, 1.42], [0.66, 1.42], [0.84, 1.12], [0.95, 0.62], [1, 0.28]], foot: ['#f2e6e0', 0.2], mat: 'ceramic', top: 'rosette', green: '#5f9a3a', eye: 0.62 }],
  aubergine: ['Aubergine', '#3f1f4a', { p: [[-0.06, 0.6], [0.04, 1.12], [0.2, 1.42], [0.4, 1.42], [0.62, 1.18], [0.82, 0.98], [0.95, 0.66], [1, 0.3]], mat: 'ceramic', top: 'calyx', green: '#5a7a3a' }],
  broccoli: ['Broccoli', '#8aa85a', { p: [[-0.05, 0.62], [0.04, 0.86], [0.3, 0.94], [0.55, 1.0], [0.75, 1.1], [0.9, 1.05]], top: 'florets', green: '#3f6f2f', eye: 0.6 }],
  cauliflower: ['Cauliflower', '#cfd8a8', { p: [[-0.05, 0.62], [0.04, 0.9], [0.3, 1.0], [0.55, 1.04], [0.75, 1.12], [0.9, 1.05]], top: 'florets', green: '#efe6cf', eye: 0.6 }],
  chili: ['Chili pepper', '#c4201a', { p: [[-0.08, 0.3], [0.02, 0.6], [0.2, 0.86], [0.45, 1.02], [0.7, 1.04], [0.88, 0.94], [0.97, 0.66], [1, 0.3]], mat: 'ceramic', top: 'calyx', green: '#4a7a2f' }],
  pepper: ['Bell pepper', '#e0b01f', { p: [[-0.05, 0.66], [0.03, 1.02], [0.2, 1.26], [0.45, 1.42], [0.7, 1.46], [0.88, 1.22], [0.95, 0.74], [0.91, 0.25]], lobes: 4, cut: 0.13, mat: 'ceramic', top: 'stalk', green: '#4a7a2f' }],
  garlic: ['Garlic', '#efe8da', { p: [[-0.05, 0.62], [0.04, 1.12], [0.2, 1.48], [0.4, 1.56], [0.6, 1.26], [0.76, 0.8], [0.9, 0.42], [1.05, 0.28], [1.14, 0.2]], lobes: 7, cut: 0.12, sides: 14, color2: '#b89ab0', top: 'none', green: '#d8cfae', eye: 0.5 }],
  corn: ['Corn cob', '#f0c23a', { p: [[-0.05, 0.7], [0.04, 0.96], [0.25, 1.08], [0.5, 1.1], [0.72, 1.02], [0.9, 0.78], [1.0, 0.4], [1.04, 0.15]], mat: 'scaleskin', color2: '#b8861f', top: 'husk', green: '#7a9a3a', sides: 14, eye: 0.68 }],
  cabbage: ['Cabbage', '#9cc06a', { p: [[-0.05, 0.75], [0.04, 1.28], [0.2, 1.7], [0.45, 1.86], [0.68, 1.74], [0.86, 1.3], [0.97, 0.7], [1, 0.25]], top: 'wraps', green: '#6a9a44', eye: 0.62 }],
  leek: ['Leek', '#eef0dc', { p: [[-0.05, 0.6], [0.04, 0.84], [0.25, 0.9], [0.5, 0.94], [0.75, 0.96], [0.95, 1.0]], foot: ['#7fa24a', -0.72], top: 'spears', green: '#5a8a3a', eye: 0.62 }],
  mushroom: ['Mushroom', '#e8dcc4', { p: [[-0.05, 0.72], [0.04, 1.08], [0.25, 1.06], [0.5, 0.94], [0.72, 0.92], [0.84, 0.98]], top: 'cap', green: '#b8321f', eye: 0.58 }],
  artichoke: ['Artichoke', '#7a9a5a', { p: [[-0.05, 0.6], [0.04, 1.05], [0.2, 1.4], [0.42, 1.5], [0.64, 1.3], [0.82, 0.92], [0.94, 0.5], [1, 0.2]], top: 'scales', green: '#6a8a4a', eye: 0.6 }],
  cucumber: ['Cucumber', '#4f8a3a', { p: [[-0.06, 0.56], [0.02, 0.86], [0.2, 1.0], [0.5, 1.06], [0.78, 1.0], [0.92, 0.78], [1, 0.36]], lumps: 0.035, color2: '#2f5a24', top: 'none', green: '#e8c84a' }],
};
function veggie(f: Fit, x: FeatureInst, o: VegLook) {
  const H = f.H, r = f.b.recipe, k = x.size, rnd = new Rng(r.seed * 17 + 3), skin = mat(o.mat ?? 'skin', x.color, { color2: o.color2 ?? shade(x.color, 0.74), rough: o.mat === 'ceramic' ? 0.35 : 0.75 }), green = o.green ?? '#5a8a3a', leafy = mat('skin', green, { color2: shade(green, 0.7), rough: 0.8 }), NS = o.sides ?? 12;
  const S = f.joint('upperarm_l').x, y0 = f.joint('thigh_l').y - 0.02 * H, y1 = f.joint('head_socket').y, zc = (f.joint('pelvis').z + f.joint('head').z) / 2, Yw = (y: number) => lerp(y0, y1, y);
  // ---- bends along the spine, the top half belongs to the head
  const spine = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head'].map(n => ({ i: f.bone(n), y: f.joint(n).y })), mid = spine.map((s, i) => (i < 5 ? (s.y + spine[i + 1].y) / 2 : s.y + 0.03 * H));
  const W = (y: number): W4 => { if (y <= mid[0]) return [[spine[0].i, 1]]; for (let i = 0; i < 5; i++) if (y < mid[i + 1]) { const t = smooth(0, 1, (y - mid[i]) / (mid[i + 1] - mid[i])); return [[spine[i].i, 1 - t], [spine[i + 1].i, t]]; } return [[spine[5].i, 1]]; };
  const P = o.p, radius = (y: number) => { let i = 0; while (i < P.length - 2 && P[i + 1][0] < y) i++; return lerp(P[i][1], P[i + 1][1], clamp((y - P[i][0]) / (P[i + 1][0] - P[i][0] || 1), 0, 1)); };
  const shape = (a: number, y: number, rr = radius(y)) => { let q = rr * S * k; if (o.lobes) q *= 1 - (o.cut ?? 0.1) * (1 - Math.abs(Math.cos((a * o.lobes) / 2)) ** 0.7); if (o.lumps) q *= 1 + o.lumps * noise3(Math.sin(a) * 1.7 + r.seed % 97, y * 4.2, Math.cos(a) * 1.7); return q; };
  const point = (a: number, y: number, out = 0, rr?: number) => { const q = shape(a, y, rr) + out * S; return v3(Math.sin(a) * q, Yw(y), zc + Math.cos(a) * q * (o.deep ?? 1)); };
  // ---- the body: one row per entry of the profile, some more in between where it bends
  const rows: [number, number][] = [[P[0][0], 0.001]]; P.forEach((q, i) => { rows.push([q[0], q[1]]); const n = P[i + 1]; if (n && n[0] - q[0] > 0.12) { const m = (q[0] + n[0]) / 2, a = P[i - 1] ?? q, b = P[i + 2] ?? n; rows.push([m, (q[1] + n[1]) * 0.5625 - (a[1] + b[1]) * 0.0625]); } }); rows.push([P[P.length - 1][0], 0.001]);
  const skinPart = (name: string, m: MatInst, a: number, b: number) => f.build(name, m, g => g.grid(NS, b - a, (u, v) => { const [y, q] = rows[a + Math.round(v * (b - a))]; return point(u * PI * 2, y, 0, q); }, { w: (_u, _v, p) => W(p.y) }), 'spine_03', o.lobes || o.lumps ? 18 : 14);
  if (o.foot) { const cut = Math.abs(o.foot[1]), at = rows.findIndex(q => q[0] >= cut), tint = { ...skin, color: o.foot[0], color2: shade(o.foot[0], 0.8) }; skinPart('Lower half', o.foot[1] < 0 ? skin : tint, 0, at); skinPart('Upper half', o.foot[1] < 0 ? tint : skin, at, rows.length - 1); } else skinPart('Vegetable', skin, 0, rows.length - 1);
  if (o.rings) f.build('Creases', { ...skin, color: shade(x.color, 0.72), color2: shade(x.color, 0.6) }, g => { for (let i = 0; i < 7; i++) { const y = [0.12, 0.24, 0.3, 0.42, 0.2, 0.86, 0.36][i], a0 = [2.4, 0.5, 4.2, 5.2, 1.4, 2.6, 3.0][i], n = 3; g.tube(Array.from({ length: n + 1 }, (_, j) => point(a0 + j * 0.22, y, -0.012)), t => S * 0.042 * Math.sin(PI * (0.12 + 0.76 * t)), 4, { w: (_t, p) => W(p.y), keep: true }); } }, 'spine_03', 14);
  // ---- where the arms and legs come out
  f.build('Limb roots', skinMat(r), g => { for (const s of SIDES) { g.bone = f.bone('upperarm_' + s); const a = f.limbRing(s, 'arm', 0.3, 8, 0), q = f.joint('upperarm_' + s); g.at(q.x, q.y, q.z, 0, 0, 0, () => g.sphere(mean(a.r) * 1.12, 8, 6)); g.bone = f.bone('thigh_' + s); const l = f.limbRing(s, 'leg', 0.3, 8, 0), h = f.joint('thigh_' + s); g.at(h.x, h.y - 0.01 * H, h.z, 0, 0, 0, () => g.sphere(mean(l.r) * 1.08, 8, 6)); } }, 'pelvis', 14);

  // ---- face: flat pieces laid on the curve of the body. u runs sideways and v up, in shoulder widths around the middle of the face
  const ey = o.eye ?? 0.66, high = S / (y1 - y0), HEAD = f.bone('head'), JAW = f.bone('jaw'), on = (u: number, v: number, out: number) => { const y = ey + v * high, q = Math.max(0.3, radius(y)) * k; return point(clamp(u / q, -1.35, 1.35), y, out); };
  /** a plate with thickness; `poly` runs counter-clockwise */
  const plate = (g: Builder, poly: [number, number][], out: number, b: W4 | null = null) => { const n = poly.length, cu = poly.reduce((a, p) => a + p[0], 0) / n, cv = poly.reduce((a, p) => a + p[1], 0) / n, w = (p: Vector3) => b ?? W(p.y), V = (u: number, v: number, o2: number) => { const p = on(u, v, o2); return g.vert(p, u * 0.1, v * 0.1, w(p)); }; const c = V(cu, cv, out + 0.012), top = poly.map(([u, v]) => V(u, v, out)), low = poly.map(([u, v]) => V(u, v, -0.1)); for (let i = 0; i < n; i++) { const j = (i + 1) % n; g.tri(c, top[i], top[j]); g.quad(low[i], low[j], top[j], top[i]); } };
  const F = r.face, blob = (cx: number, cy: number, a: number, b: number, n = 8): [number, number][] => Array.from({ length: n }, (_, i) => { const t = ((i + 0.5) / n) * PI * 2; return [cx + Math.cos(t) * a, cy + Math.sin(t) * b]; }), ex = 0.36, es = F.eyes === 'big' ? 0.36 : F.eyes === 'sleepy' || F.eyes === 'slits' ? 0.24 : 0.3, look = rnd.range(-0.03, 0.03), one = rnd.chance(0.35) ? 0.82 : 1; // one eye often a little smaller
  const eyes: [number, number][] = [[-1, es], [1, es * one]], browC = r.skin.accent, lid = F.brows === 'worried' ? -0.35 : F.brows === 'none' ? 0 : F.brows === 'angry' || F.brows === 'thick' ? 0.55 : 0.4;
  if (F.eyes !== 'none') {
    if (F.eyes === 'glow') f.build('Eyes', mat('glow', r.eyes.color, { emissive: 0.7 }), g => eyes.forEach(([s, q]) => plate(g, s > 0 ? [[ex - q * 0.9, -q * 0.6], [ex + q * 0.8, -q * 0.5], [ex + q, q * 0.75], [ex - q * 0.9, 0]] : [[-ex - q * 0.8, -q * 0.5], [-ex + q * 0.9, -q * 0.6], [-ex + q * 0.9, 0], [-ex - q, q * 0.75]], 0.05)), 'head', 14);
    else { f.build('Eyes', mat('eye', r.eyes.sclera), g => eyes.forEach(([s, q]) => plate(g, blob(s * ex, 0, q, q * 1.08), 0.05)), 'head', 14);
      f.build('Irises', mat('eye', r.eyes.color, { emissive: r.eyes.glow }), g => eyes.forEach(([s, q]) => plate(g, blob(s * (ex - q * 0.2) + look, -q * 0.14, q * 0.5, q * 0.56), 0.078)), 'head', 14); f.build('Pupils', mat('eye', '#0c0a09'), g => eyes.forEach(([s, q]) => plate(g, blob(s * (ex - q * 0.24) + look, -q * 0.14, q * 0.24, q * (r.eyes.pupil === 'slit' ? 0.5 : 0.3), 6), 0.098)), 'head', 14); }
    if (F.brows !== 'none') f.build('Brows', mat('skin', browC, { color2: shade(browC, 0.7) }), g => eyes.forEach(([s, q]) => { const t = (u: number) => q * 0.62 + (u - ex) * lid, h = F.brows === 'thick' ? 0.2 : 0.14, a = ex - q * 1.12, b = ex + q * 1.15, m: [number, number][] = [[a, t(a)], [(a + b) / 2, t((a + b) / 2)], [b, t(b)], [b, t(b) + h * 0.75], [(a + b) / 2, t((a + b) / 2) + h * 1.12], [a, t(a) + h]]; plate(g, s > 0 ? m : m.map(([u, v]) => [-u, v] as [number, number]).reverse(), 0.15); }), 'head', 14);
  }
  // mouth: a band of columns between an upper and a lower edge; the lower edge hangs on the jaw
  const my = -es - 0.42, mw = 0.56, kind = F.mouth === 'none' || F.mouth === 'line' ? 'frown' : F.mouth, bend = kind === 'smile' || kind === 'grin' ? 0.2 : kind === 'open' ? -0.04 : -0.17, tall = kind === 'open' ? 0.24 : kind === 'smile' ? 0.05 : 0.15, up = (u: number) => my + bend * ((u / mw) ** 2) + tall * (1 - (u / mw) ** 4) * 0.75, dn = (u: number) => my + bend * ((u / mw) ** 2) - tall * (1 - (u / mw) ** 4);
  const jaw = (v: number): W4 => [[JAW, v < 0.5 ? 0.85 : 0.1], [HEAD, v < 0.5 ? 0.15 : 0.9]], cols = 8, col = (i: number) => lerp(-mw, mw, i / cols);
  f.build('Mouth', mat('skin', mixHex(shade(x.color, 0.25), '#3a0f12', 0.6)), g => { for (let i = 0; i < cols; i++) { const [a, b] = [col(i), col(i + 1)]; const V = (u: number, v: number, w: number, out: number) => { const p = on(u, v, out); return g.vert(p, u * 0.1, v * 0.1, jaw(w)); }; const q = [V(a, dn(a) - 0.012, 0, 0.03), V(b, dn(b) - 0.012, 0, 0.03), V(b, up(b) + 0.012, 1, 0.03), V(a, up(a) + 0.012, 1, 0.03)]; g.quad(q[0], q[1], q[2], q[3]); const e = [V(a, dn(a) - 0.012, 0, -0.1), V(b, dn(b) - 0.012, 0, -0.1), V(b, up(b) + 0.012, 1, -0.1), V(a, up(a) + 0.012, 1, -0.1)]; g.quad(e[0], e[1], q[1], q[0]); g.quad(q[3], q[2], e[2], e[3]); } }, 'head', 14);
  if (kind !== 'smile') f.build('Teeth', mat('bone', '#efe6cc'), g => { const n = 6, tw = (mw * 1.62) / n; for (let i = 0; i < n; i++) { const c = (i - (n - 1) / 2) * tw, fang = kind === 'tusks' || kind === 'underbite' ? i === 0 || i === n - 1 : false, broken = !fang && rnd.chance(0.12) ? 0.5 : 1, h = Math.min(tall * 0.72, 0.13); if (kind === 'stitched') { plate(g, [[c - 0.022, dn(c) - 0.06], [c + 0.022, dn(c) - 0.06], [c + 0.022, up(c) + 0.06], [c - 0.022, up(c) + 0.06]], 0.07, [[HEAD, 1]]); continue; } if (kind !== 'tusks' && kind !== 'underbite') plate(g, [[c - tw * 0.4, up(c) - h * broken], [c + tw * 0.4, up(c) - h * broken], [c + tw * 0.44, up(c)], [c - tw * 0.44, up(c)]], 0.055, [[HEAD, 1]]); const l = fang ? tall * 2.2 : h * 0.85; plate(g, [[c - tw * 0.42, dn(c)], [c + tw * 0.42, dn(c)], [c + tw * (fang ? 0.08 : 0.38), dn(c) + l], [c - tw * (fang ? 0.08 : 0.38), dn(c) + l]], fang ? 0.1 : 0.05, [[JAW, 0.85], [HEAD, 0.15]]); } }, 'head', 14);

  // ---- greenery
  const crown = P[P.length - 1][0], C = v3(0, Yw(crown), zc), top = (dx: number, dy: number, dz: number) => C.clone().add(v3(dx, dy, dz).multiplyScalar(S * k)), headW = (): W4 => [[HEAD, 1]], ring = (n: number, fn: (a: number, i: number) => void, off = 0) => { for (let i = 0; i < n; i++) fn(off + (i / n) * PI * 2, i); };
  /** a broad leaf along some points, thin and closed */
  const leaf = (g: Builder, pts: Vector3[], w: number, n: Vector3, wt: (t: number, p: Vector3) => W4 = headW) => g.tube(spline(pts, 5), t => S * k * w * Math.sin(PI * (0.1 + 0.88 * t)) ** 0.8 + 0.0008, 6, { flat: 0.16, normal: n, w: wt, keep: true });
  const G = (name: string, fn: (g: Builder) => void, m: MatInst = leafy) => f.build(name, m, fn, 'head', 14), L = (0.7 + 0.6 * r.hair.length);
  switch (o.top) {
    case 'fronds': G('Leaves', g => ring(6, (a, i) => { const s = Math.sin(a) * 0.5, c = Math.cos(a) * 0.5, h = (i % 2 ? 1.15 : 0.9) * L, pts = [top(s * 0.2, -0.08, c * 0.2), top(s * 0.55, h * 0.55, c * 0.55), top(s * 1.7, h, c * 1.7)]; g.tube(pts, t => S * 0.05 * (1 - 0.6 * t), 4, { w: headW }); for (const t of [0.45, 0.7, 1]) { const q = spline(pts, 10)[Math.round(t * 10)], side = v3(c, 0, -s).normalize(); for (const d of t === 1 ? [0] : [-1, 1]) leaf(g, [q, q.clone().addScaledVector(side, d * S * 0.13).add(v3(s, 0.35, c).multiplyScalar(S * 0.25)), q.clone().addScaledVector(side, d * S * 0.3).add(v3(s * 1.2, 0.5, c * 1.2).multiplyScalar(S * 0.42))], 0.085, v3(s, -0.3, c).normalize()); } })); break;
    case 'shoots': G('Shoots', g => ring(4, (a, i) => { const s = Math.sin(a), c = Math.cos(a), h = [1.1, 0.75, 0.95, 0.6][i] * L; g.tube(spline([top(s * 0.06, -0.15, c * 0.06), top(s * 0.12, h * 0.6, c * 0.12), top(s * 0.45, h, c * 0.45)], 4), t => S * 0.085 * (1 - 0.85 * t), 5, { w: headW }); }, 0.4)); break;
    case 'calyx': G('Stalk', g => { ring(5, a => { const q = (t: number, out: number) => point(a, crown - t, out), l = 0.13 + 0.03 * L; leaf(g, [top(Math.sin(a) * 0.05, 0.02, Math.cos(a) * 0.05), q(0.02, 0.08), q(l * 0.6, 0.1), q(l, 0.2)], 0.2, v3(0, 1, 0)); }, 0.3); g.tube(spline([top(0, -0.08, 0), top(0.02, 0.22, 0), top(0.14, 0.42 * L + 0.1, -0.05)], 3), t => S * 0.12 * (1 - 0.25 * t), 6, { w: headW }); }); break;
    case 'rosette': G('Leaves', g => ring(6, (a, i) => { const s = Math.sin(a), c = Math.cos(a), h = (i % 2 ? 1.25 : 0.95) * L; g.tube([top(s * 0.1, -0.08, c * 0.1), top(s * 0.2, h * 0.4, c * 0.2)], () => S * 0.05, 4, { w: headW }); leaf(g, [top(s * 0.17, h * 0.3, c * 0.17), top(s * 0.36, h * 0.8, c * 0.36), top(s * 0.75, h * 1.05, c * 0.75), top(s * 1.05, h * 0.92, c * 1.05)], 0.27, v3(s, 0, c)); }, 0.2)); break;
    case 'stalk': G('Stalk', g => { g.tube(spline([top(0, -0.1, 0), top(0.02, 0.25, 0), top(0.18, 0.5, -0.04)], 3), t => S * lerp(0.24, 0.17, t), 5, { w: headW }); g.tube(Array.from({ length: 9 }, (_, i) => { const t = i / 8; return top(-0.15 - t * 0.6 + Math.sin(t * 11) * 0.08, 0.08 + Math.cos(t * 11) * 0.09 - t * 0.12, 0.1 + t * 0.35); }), t => S * 0.035 * (1 - 0.5 * t), 4, { w: headW, keep: true }); leaf(g, [top(0.1, 0.05, 0.05), top(0.5, 0.2, 0.15), top(0.95, 0.02, 0.25)], 0.26, v3(0, 1, 0)); }); break;
    case 'husk': f.build('Husk', leafy, g => { ring(6, (a, i) => { const h = 0.44 + 0.1 * (i % 2), q = (y: number, out: number) => point(a, y, out); if (Math.cos(a) > 0.8) return; leaf(g, [q(-0.03, -0.05), q(0.14, 0.07), q(h * 0.75, 0.1), q(h, 0.42)], 0.52, v3(Math.sin(a), 0, Math.cos(a)), (_t, p) => W(p.y)); }, PI / 6); }, 'spine_03', 14); G('Silk', g => ring(7, a => { const s = Math.sin(a), c = Math.cos(a); g.tube([top(s * 0.05, -0.05, c * 0.05), top(s * 0.18, 0.28 * L + 0.1, c * 0.18), top(s * 0.6, 0.2 * L, c * 0.6)], t => S * 0.045 * (1 - 0.6 * t), 4, { w: headW }); }), mat('hairsolid', '#c98a4a')); break;
    case 'florets': f.build('Florets', mat('fur', green, { color2: shade(green, 0.72) }), g => { const ball = (p: Vector3, q: number) => rock(g, rnd, p, v3(q, 0, 0), v3(0, q * 0.82, 0), v3(0, 0, q), { n: 18, rough: 0.14, square: 2.2 }), u = S * k; g.bone = HEAD; ball(top(0, 0.42, 0), u * 0.95); ring(7, (a, i) => ball(top(Math.sin(a) * 1.05, 0.1 + 0.12 * (i % 2), Math.cos(a) * 1.05), u * 0.62), 0.2); ring(4, a => ball(top(Math.sin(a) * 0.6, 0.78, Math.cos(a) * 0.6), u * 0.5), 0.6); }, 'head', 14); break;
    case 'cap': f.build('Cap', mat('ceramic', green, { color2: shade(green, 0.7) }), g => { const c: [number, number][] = [[0.7, -0.1], [1.75, -0.32], [2.15, -0.24], [2.1, 0.06], [1.7, 0.56], [1.0, 0.92], [0.001, 1.06]]; g.grid(12, c.length - 1, (u, v) => { const [q, y] = c[Math.round(v * (c.length - 1))], a = u * PI * 2; return top(Math.sin(a) * q, y, Math.cos(a) * q); }, { w: headW }); }, 'head', 14);
      f.build('Gills', mat('skin', '#e8dcc4', { color2: '#b8a484' }), g => g.grid(12, 1, (u, v) => { const a = u * PI * 2, q = v ? 2.0 : 0.7; return top(Math.sin(a) * q, v ? -0.345 : -0.16, Math.cos(a) * q); }, { w: headW, flip: true }), 'head', 14);
      f.build('Spots', mat('ceramic', '#f2ead8'), g => { g.bone = HEAD; for (const [a, q, y, w] of [[0.3, 1.5, 0.66, 0.3], [-0.7, 1.72, 0.48, 0.22], [1.3, 1.66, 0.54, 0.34], [2.5, 1.5, 0.66, 0.3], [-2.2, 1.7, 0.5, 0.26], [-1.4, 1.2, 0.82, 0.26], [1.9, 0.7, 0.98, 0.2], [0.1, 0.45, 1.0, 0.2]]) { const p = top(Math.sin(a) * q, y, Math.cos(a) * q); rock(g, rnd, p, v3(S * w, 0, 0), v3(0, S * w * 0.42, 0), v3(0, 0, S * w), { n: 12, rough: 0.05, square: 2 }); } }, 'head', 14); break;
    case 'scales': f.build('Scales', leafy, g => { for (const [y, n, l, out] of [[0.02, 8, 0.2, 0.04], [0.16, 8, 0.2, 0.05], [0.3, 8, 0.2, 0.05], [0.8, 7, 0.2, 0.02], [0.9, 5, 0.2, 0.02]] as const) ring(n, a => { if (y > 0.2 && y < 0.7 && Math.cos(a) > 0.4) return; const q = (t: number, w: number) => point(a, y + t * l, w); leaf(g, [q(0, -0.08), q(0.45, out + 0.05), q(1, out + 0.16)], 0.42, v3(Math.sin(a), 0, Math.cos(a)), (_t, p) => W(p.y)); }, y * 9); }, 'spine_03', 14); break;
    case 'sprouts': f.build('Sprouts', leafy, g => { for (const [a, y] of [[0.7, 0.93], [-1.2, 0.86], [2.3, 0.7], [-2.6, 0.45], [1.9, 0.3], [-1.7, 0.25]]) { const p = point(a, y, -0.04), d = point(a, y, 0.5).sub(p).normalize().add(v3(0, 0.6, 0)).normalize(); g.tube([p, p.clone().addScaledVector(d, S * 0.16), p.clone().addScaledVector(d, S * 0.24).add(v3(0, S * 0.1, 0))], t => S * 0.075 * (1 - 0.55 * t), 5, { w: () => W(p.y) }); } }, 'head', 14); break;
    case 'wraps': f.build('Outer leaves', leafy, g => { ring(7, (a, i) => { if (Math.cos(a) > 0.72) return; const h = 0.78 + 0.12 * (i % 2), q = (y: number, out: number) => point(a, y, out); leaf(g, [q(-0.02, -0.08), q(0.2, 0.1), q(0.52, 0.14), q(h, 0.42)], 0.85, v3(Math.sin(a), 0, Math.cos(a)), (_t, p) => W(p.y)); }, PI / 7); leaf(g, [point(0.75, 0.86, -0.02), point(0.2, 1.0, 0.08), point(-0.8, 0.93, 0.12)], 0.5, v3(0, 1, 0.3)); }, 'spine_03', 14); break;
    case 'spears': G('Leaves', g => ring(6, (a, i) => { const s = Math.sin(a), c = Math.cos(a), h = [1.7, 1.2, 1.5, 1.1, 1.6, 1.3][i] * L; leaf(g, [top(s * 0.55, -0.25, c * 0.55), top(s * 0.6, h * 0.5, c * 0.6), top(s * 1.0, h, c * 1.0), top(s * 1.6, h * (i % 2 ? 0.75 : 0.95), c * 1.6)], 0.42, v3(s, 0, c)); })); break;
  }
}

const FLESH = /^(upperarm|lowerarm|hand|thumb|index|middle|ring|pinky|thigh|calf|foot|ball)/;
export const SHAPES: Record<string, Shape> = {
  skeleton: { label: 'Bare bones', color: '#d9ceb0', whole: {}, fn: skeleton },
  ...Object.fromEntries(Object.entries(GOLEMS).map(([id, [label, color, look]]) => [id, { label, color, whole: {}, fn: (f: Fit, x: FeatureInst) => golem(f, x, look) }])),
  ...Object.fromEntries(Object.entries(VEG).map(([id, [label, color, look]]) => ['veg_' + id, { label, color, whole: { keep: FLESH }, fn: (f: Fit, x: FeatureInst) => veggie(f, x, look) }])),
};
/** ids of the vegetables, as features */
export const VEGGIES = Object.keys(VEG).map(k => 'veg_' + k);

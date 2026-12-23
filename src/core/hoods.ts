/**
 * Hoods, raised and lowered. A raised hood is a sleeve of cloth between two rims: the opening around the face and the hem on the shoulders.
 * Its rings start upright in front of the ears, tip backwards over the crown and end level around the neck, pivoting under the chin.
 */
import type { Vector3 } from 'three';
import type { MatInst } from './types';
import type { Fit } from './fit';
import { v3, type W4 } from './geo';
import { lerp, smooth } from './rng';

const PI = Math.PI;
export interface HoodShape { /** 0 snug, 1 roomy, 2 huge */ bulk?: number; /** how far the rim reaches past the face, in metres */ depth?: number; /** pointed tip at the back, 0..1 */ peak?: number; /** height of the shoulder hem: 5.3 neck, 4.2 short cape */ hem?: number; /** width of the face opening, 1 = as wide as the head */ open?: number; thick?: number }
/** hem height of a shoulder cape: hangs to yb in front and behind, stays up on the shoulders so the arms can move */
export const capeEdge = (f: Fit, yb: number, az: number) => lerp(yb - 0.25 * Math.max(0, Math.cos(az)), Math.max(yb, f.low ? 5.1 : 5.5), smooth(0.2, 0.95, Math.abs(Math.sin(az))));
export function hoodUp(f: Fit, m: MatInst, o: HoodShape = {}) {
  const H = f.H, bulk = o.bulk ?? 1, k = H * f.b.headScale, c = f.head().c, chin = f.headP(0, -0.85, 0), pivot = v3(0, chin.y - 0.012 * k, lerp(c.z, chin.z, 0.3)), gap = ((f.low ? 0.018 : 0.012) + 0.014 * bulk) * k, NU = f.low ? 14 : 40;
  const inside = (p: Vector3) => { const d = p.clone().sub(c), l = d.length(); return l < f.headR(Math.atan2(d.x, d.z), Math.asin(d.y / (l || 1)), true); };
  /** distance from q along d to the last point inside the head */
  const exit = (q: Vector3, d: Vector3) => { let r = 0; for (let s = 0.01; s < 0.32; s += 0.006) if (inside(q.clone().addScaledVector(d, s * k))) r = s * k; return r; };
  /** below its widest point the cloth hangs straight down from the back of the head instead of following the skull into the neck */
  const hang = (p: Vector3) => { const dx = p.x - c.x, dz = p.z - c.z, l = Math.hypot(dx, dz) || 1, w = smooth(0.25, -0.35, dz / l) * smooth(0.02 * k, -0.02 * k, p.y - c.y), need = f.headR(Math.atan2(dx, dz), 0, true) + gap + 0.012 * k; return l < need ? p.setX(c.x + dx * lerp(1, need / l, w)).setZ(c.z + dz * lerp(1, need / l, w)) : p; };
  /** cloth bridges the hollows of the body: average each ring with its neighbours, but never move a point closer to the neck */
  const soften = (r: Vector3[]) => { for (let it = 0; it < (f.low ? 0 : 6); it++) r = r.map((p, i) => { const q = r[(i + 1) % NU].clone().add(r[(i + NU - 1) % NU]).multiplyScalar(0.5); return p.clone().lerp(q, 0.5).setY(Math.max(p.y, lerp(p.y, q.y, 0.5))); }); return r; };
  const X = v3(1, 0, 0), phi = (i: number) => (i / NU) * PI * 2; // 0 = crown, PI = under the chin
  const ring = (tilt: number, slack: number): Vector3[] => { const up = v3(0, Math.cos(tilt), -Math.sin(tilt)), T = exit(pivot, up), q = pivot.clone().addScaledVector(up, T / 2), dir = (i: number) => X.clone().multiplyScalar(Math.sin(phi(i))).addScaledVector(up, Math.cos(phi(i))); let r = Array.from({ length: NU }, (_, i) => exit(q, dir(i)));
    for (let it = 0; it < (f.low ? 1 : 5); it++) r = r.map((x, i) => Math.max(x, (r[(i + 1) % NU] + r[(i + NU - 1) % NU]) / 2)); return r.map((x, i) => { const top = Math.max(0, Math.cos(phi(i))); return hang(q.clone().addScaledVector(dir(i), x + gap + slack * k * top * top)); }); };
  const face = ring(0, 0.006 * bulk), mid = face.reduce((a, p) => a.add(p), v3()).divideScalar(NU), open = o.open ?? 0.94, depth = (o.depth ?? 0.035) * k + Math.max(0, f.headP(0, 0.45, 0).z - pivot.z) * 0.72, rim = (s: number, z: number) => face.map((p, i) => { const top = Math.max(0, Math.cos(phi(i))); return p.clone().sub(mid).multiplyScalar(s).add(mid).add(v3(0, -0.006 * k * top, z * (0.72 + 0.28 * top))); });
  const tip = (o.peak ?? 0) * 0.09 * k, back = ring(PI * 0.31, (f.low ? 0 : 0.03) * bulk).map((p, i) => { const t = Math.max(0, Math.cos(phi(i))) ** 4; return p.add(v3(0, tip * 0.35 * t, -tip * t)); });
  const neck = ring(PI * 0.47, 0.01 * bulk), hem = (yb: number, out: number) => soften(Array.from({ length: NU }, (_, i) => { const az = PI - phi(i), a = f.anchor(capeEdge(f, yb, az), az); return f.P(a).addScaledVector(f.N(a), (f.wear.torsoMax + out) * H); })), yb = o.hem ?? 5.1, end = hem(yb, 0.022 + 0.006 * bulk), shoulder = hem(Math.min(5.45, yb + 0.55), 0.03 + 0.012 * bulk);
  if (f.low) neck.forEach((p, i) => p.lerp(back[i].clone().setY(p.y), smooth(-0.1, 0.3, Math.cos(phi(i))))); // few, big facets: drop straight down, or neighbouring rings cross at the corners
  // a wide low-poly head overhangs a narrow back: let the cape fall from the hood instead of tucking in under it
  if (f.low) for (const [K, r] of [[shoulder, 0.97], [end, 0.92]] as const) K.forEach((p, i) => { const q = neck[i], w = smooth(0.2, -0.4, Math.cos(PI - phi(i))), l = Math.hypot(p.x - c.x, p.z - c.z), need = Math.hypot(q.x - c.x, q.z - c.z) * r; if (l < need) { const s = lerp(1, need / l, w); p.x = c.x + (p.x - c.x) * s; p.z = c.z + (p.z - c.z) * s; } });
  const gather = neck.map((p, i) => p.clone().lerp(shoulder[i], f.low ? 0.2 : 0.42).add(v3(0, -0.012 * H * bulk, 0)));
  const crown = ring(PI * 0.16, 0.012 * bulk);
  const keys = [rim(open * 0.9, depth * 0.72), rim(open, depth), face, crown, back, neck, gather, shoulder, end], NK = keys.length - 1;
  // folds: more of them where the cloth is gathered around the neck
  const fold = [0, 0, 0.002, 0.003, 0.005, 0.006, 0.008, 0.006, 0.004]; keys.forEach((K, j) => K.forEach((p, i) => { const a = phi(i), w = Math.sin(a * 5 + j * 1.7) * 0.6 + Math.sin(a * 9 - j) * 0.4, n = v3(p.x, 0, p.z - c.z).normalize(); p.addScaledVector(n, fold[j] * bulk * H * (f.low ? 0.25 : 1) * w); }));
  const NV = f.low ? NK : 32, at = (j: number, i: number) => keys[Math.max(0, Math.min(NK, j))][((i % NU) + NU) % NU], pt = (u: number, v: number) => { const x = u * NU, i = Math.floor(x), fx = x - i, y = v * NK, j = Math.min(NK - 1, Math.floor(y)), t = y - j, q = (jj: number) => at(jj, i).clone().lerp(at(jj, i + 1), fx); if (f.low) return q(j).lerp(q(j + 1), t); const [a, b, d, e] = [q(j - 1), q(j), q(j + 1), q(j + 2)], t2 = t * t, t3 = t2 * t; return a.multiplyScalar(-0.5 * t3 + t2 - 0.5 * t).addScaledVector(b, 1.5 * t3 - 2.5 * t2 + 1).addScaledVector(d, -1.5 * t3 + 2 * t2 + 0.5 * t).addScaledVector(e, 0.5 * t3 - 0.5 * t2); };
  const [hd, nk, sp] = ['head', 'neck_01', 'spine_03'].map(b => f.bone(b)), w = (_u: number, v: number): W4 => { const y = v * NK, a = 1 - smooth(4.4, 6, y), s = smooth(5, 7, y); return [[hd, a], [sp, s], [nk, Math.max(0, 1 - a - s)]]; };
  return f.build('Hood', m, g => g.shell(NU, NV, pt, (o.thick ?? 0.006) * H, { closedU: true, w }), 'head', 50);
}
/** the same hood resting on the back: a roll around the neck that grows into a pouch behind it */
export function hoodLowered(f: Fit, m: MatInst, bulk = 1) {
  const H = f.H, c = f.joint('neck_01'), o = f.wear.torsoMax; f.build('Lowered hood', m, g => g.shell(f.low ? 14 : 40, f.low ? 7 : 14, (u, v) => { const az = u * PI * 2, bk = smooth(-0.35, -1, Math.cos(az)), fr = smooth(0.3, 1, Math.cos(az)), r = (0.017 + 0.017 * bulk * (1 - fr) + 0.014 * bulk * bk) * H, R = (f.low ? 0.112 : 0.078) * H + o * 0.4 * H, t = lerp(PI * 0.95, -PI * 0.42, v), n = v3(Math.sin(az), 0, Math.cos(az)), drop = Math.max(0, -Math.sin(t)), y0 = c.y + (0.004 - 0.05 * fr + 0.012 * bk) * H;
    const p = v3(c.x, y0, c.z + 0.008 * H).addScaledVector(n, R + r * (0.6 + Math.cos(t) * (1 + 0.5 * bk)) + drop * 0.02 * H + 0.004 * Math.sin(az * 6 + v * 5) * H * bulk); p.y += Math.sin(t) * r * (Math.sin(t) > 0 ? 1.15 : 1.2 + 2.0 * bk * bulk) ; return p; }, 0.006 * H, { closedU: true, w: () => [[f.bone('spine_03'), 0.8], [f.bone('neck_01'), 0.2]] }), 'spine_03', 50);
}

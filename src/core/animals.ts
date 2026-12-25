/**
 * Stand-in animals for the scenes in props-animals.ts: a four-legged one, a bird and a snake, each shaped by a short table of numbers.
 * The tables are measured on the animals BadWildlife makes (seed 1), in metres for a person of 1.75 m, so a hand that lies on the back of one of these lies on the back of a real one too.
 * They are deliberately plain: a game replaces them with the exported animal. Heads look along +Z, feet stand on y = 0.
 */
import { Matrix4, Quaternion, Vector3 } from 'three';
import { v3, type Builder } from './geo';
import { mat } from './materials';
import { along, M, span, type At, type Paint, type Sock, type Stage } from './props-kit';
import { lerp } from './rng';

const PI = Math.PI, D = PI / 180, SIDES = [1, -1] as const;
type P2 = [number, number];
/** a cross-section: middle (y, z), half width and half height */
type Ring = [number, number, number, number];
/** same place, same bump: noise that needs no seed */
const rough = (i: number, j: number) => { const q = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return q - Math.floor(q); };

/** skin stretched over cross-sections that follow each other in the plane x = 0. `keep` picks faces by their place around (0 left, 0.25 top) and along, so two colours can share one skin */
function loft(g: Builder, rings: Ring[], n: number, o: { bump?: number; square?: number; /** close both ends */ cap?: boolean; keep?: (u: number, v: number) => boolean } = {}) {
  const q = o.square ?? 0.86, e = (x: number) => Math.sign(x) * Math.abs(x) ** q, last = rings.length - 1;
  g.grid(n, last, (u, v) => {
    const j = Math.round(v * last), i = Math.round(u * n) % n, [y, z, w, h] = rings[j], a = rings[Math.max(0, j - 1)], b = rings[Math.min(last, j + 1)], ty = b[0] - a[0], tz = b[1] - a[1], l = Math.hypot(ty, tz) || 1, k = 1 + (o.bump ?? 0) * (rough(i, j) - 0.5), c = e(Math.cos(u * 2 * PI)) * w * k, s = e(Math.sin(u * 2 * PI)) * h * k;
    return v3(c, y + (tz / l) * s, z - (ty / l) * s);
  }, { keep: o.keep });
  if (o.cap) for (const j of [0, last]) { const [y, z, w, h] = rings[j], b = rings[j ? last - 1 : 1], ty = j ? y - b[0] : b[0] - y, tz = j ? z - b[1] : b[1] - z, l = Math.hypot(ty, tz) || 1; g.grid(n, 1, (u, v) => { const a = u * 2 * PI * (j ? 1 : -1), q = j ? 1 - v : 1 - v, c = e(Math.cos(a)) * w * q, s = e(Math.sin(a)) * h * q; return v3(c, y + (tz / l) * s, z - (ty / l) * s); }); }
}

export interface Shape {
  label: string; back: number; low: number; half: number; rump: number; chest: number;
  /** where the neck leaves the body, y z and half width, half height there */ neck: Ring; /** the same behind the ears */ poll: Ring; nose: P2; /** half width and height of the muzzle */ muzzle: P2; /** half width and height of the skull */ skull: P2;
  /** legs: distance from the middle, front and hind z, radius on top and below */ leg: [number, number, number, number, number]; paw?: boolean;
  ear: [length: number, width: number, /** 0 up .. 90 sideways .. beyond: hanging */ lean: number]; tail: { len: number; r: number; /** degrees above level */ up: number; tuft?: number };
  coat: string; dark: string; pale: string; hoof: string; /** colour of the lower legs and the face, if they differ */ points?: string; wool?: boolean; shaggy?: boolean; /** how far the mane stands up */ mane?: number; /** a mane that stands and does not hang */ brush?: boolean; horns?: [len: number, spread: number, back: number]; antlers?: boolean; beard?: boolean; udder?: boolean; patches?: boolean; snout?: boolean; eye?: string;
}
export const BEASTS: Record<string, Shape> = {
  horse: { label: 'Horse', back: 1.63, low: 0.88, half: 0.31, rump: -1.0, chest: 0.88, neck: [1.36, 0.62, 0.17, 0.3], poll: [2.04, 1.27, 0.085, 0.14], nose: [1.58, 1.76], muzzle: [0.06, 0.075], skull: [0.105, 0.15], leg: [0.17, 0.66, -0.7, 0.115, 0.045], ear: [0.16, 0.05, 14], tail: { len: 0.95, r: 0.07, up: -76, tuft: 1.5 }, coat: '#8a4e2a', dark: '#2a1d17', pale: '#efe6da', hoof: '#2b2422', mane: 0.15 },
  donkey: { label: 'Donkey', back: 1.23, low: 0.63, half: 0.22, rump: -0.76, chest: 0.6, neck: [1.02, 0.44, 0.12, 0.2], poll: [1.42, 0.92, 0.07, 0.11], nose: [1.04, 1.3], muzzle: [0.055, 0.065], skull: [0.085, 0.12], leg: [0.12, 0.44, -0.52, 0.085, 0.034], ear: [0.29, 0.055, 24], tail: { len: 0.62, r: 0.026, up: -80, tuft: 2.2 }, coat: '#8d847a', dark: '#3b332e', pale: '#ddd5c8', hoof: '#2b2422', mane: 0.07, brush: true },
  cow: { label: 'Cow', back: 1.51, low: 0.62, half: 0.35, rump: -1.08, chest: 0.86, neck: [1.18, 0.66, 0.17, 0.28], poll: [1.5, 1.2, 0.11, 0.16], nose: [1.12, 1.66], muzzle: [0.095, 0.085], skull: [0.125, 0.15], leg: [0.2, 0.62, -0.74, 0.12, 0.055], ear: [0.17, 0.055, 92], tail: { len: 1.0, r: 0.024, up: -84, tuft: 2.6 }, coat: '#ece6da', dark: '#2c2523', pale: '#d8a091', hoof: '#3a302b', horns: [0.2, 0.75, -0.2], udder: true, patches: true },
  ox: { label: 'Ox', back: 1.55, low: 0.62, half: 0.38, rump: -1.08, chest: 0.9, neck: [1.24, 0.68, 0.2, 0.32], poll: [1.46, 1.22, 0.13, 0.18], nose: [1.06, 1.64], muzzle: [0.1, 0.09], skull: [0.14, 0.16], leg: [0.21, 0.64, -0.74, 0.13, 0.06], ear: [0.17, 0.055, 95], tail: { len: 1.0, r: 0.026, up: -84, tuft: 2.6 }, coat: '#8a5232', dark: '#3a2419', pale: '#d9b79a', hoof: '#2b2422', horns: [0.42, 0.9, 0.0] },
  sheep: { label: 'Sheep', back: 0.8, low: 0.31, half: 0.21, rump: -0.5, chest: 0.42, neck: [0.64, 0.32, 0.12, 0.17], poll: [0.86, 0.54, 0.09, 0.11], nose: [0.67, 0.78], muzzle: [0.04, 0.045], skull: [0.065, 0.075], leg: [0.1, 0.31, -0.33, 0.045, 0.024], ear: [0.12, 0.03, 100], tail: { len: 0.17, r: 0.035, up: -70 }, coat: '#e9e2d0', dark: '#2e2724', pale: '#4a403a', hoof: '#201b19', points: '#352d29', wool: true },
  lamb: { label: 'Lamb', back: 0.46, low: 0.23, half: 0.095, rump: -0.25, chest: 0.2, neck: [0.4, 0.16, 0.06, 0.08], poll: [0.55, 0.27, 0.05, 0.062], nose: [0.46, 0.4], muzzle: [0.026, 0.028], skull: [0.045, 0.05], leg: [0.055, 0.15, -0.18, 0.032, 0.017], ear: [0.085, 0.024, 100], tail: { len: 0.13, r: 0.017, up: -60 }, coat: '#f0eadc', dark: '#3a312c', pale: '#cfa79a', hoof: '#2b2422', points: '#e4d8c6', wool: true },
  goat: { label: 'Goat', back: 0.8, low: 0.36, half: 0.145, rump: -0.48, chest: 0.4, neck: [0.66, 0.3, 0.085, 0.14], poll: [0.96, 0.54, 0.055, 0.08], nose: [0.76, 0.77], muzzle: [0.036, 0.042], skull: [0.06, 0.07], leg: [0.09, 0.3, -0.33, 0.05, 0.022], ear: [0.13, 0.03, 105], tail: { len: 0.14, r: 0.022, up: 35 }, coat: '#a9794a', dark: '#4a3323', pale: '#e8dcc6', hoof: '#2b2422', points: '#5b3f2b', horns: [0.26, 0.25, 0.75], beard: true },
  pig: { label: 'Pig', back: 0.88, low: 0.3, half: 0.235, rump: -0.62, chest: 0.5, neck: [0.62, 0.4, 0.18, 0.24], poll: [0.72, 0.62, 0.14, 0.17], nose: [0.47, 0.98], muzzle: [0.055, 0.055], skull: [0.13, 0.15], leg: [0.13, 0.4, -0.42, 0.075, 0.038], ear: [0.17, 0.07, 50], tail: { len: 0.16, r: 0.012, up: 40 }, coat: '#e8b3a2', dark: '#a8685c', pale: '#d98a80', hoof: '#6b4a40', snout: true },
  dog: { label: 'Dog', back: 0.61, low: 0.31, half: 0.11, rump: -0.34, chest: 0.27, neck: [0.51, 0.2, 0.065, 0.09], poll: [0.71, 0.38, 0.06, 0.075], nose: [0.6, 0.63], muzzle: [0.03, 0.034], skull: [0.07, 0.075], leg: [0.065, 0.19, -0.25, 0.045, 0.02], paw: true, ear: [0.11, 0.035, 120], tail: { len: 0.34, r: 0.022, up: 58 }, coat: '#c98744', dark: '#2a201b', pale: '#f0e6d6', hoof: '#f0e6d6', points: '#c98744' },
  wolf: { label: 'Wolf', back: 0.74, low: 0.37, half: 0.135, rump: -0.42, chest: 0.33, neck: [0.62, 0.25, 0.09, 0.13], poll: [0.8, 0.5, 0.075, 0.09], nose: [0.67, 0.8], muzzle: [0.034, 0.038], skull: [0.085, 0.085], leg: [0.08, 0.24, -0.31, 0.055, 0.024], paw: true, ear: [0.11, 0.04, 16], tail: { len: 0.42, r: 0.05, up: -50 }, coat: '#7d7a74', dark: '#25211f', pale: '#d6cfc2', hoof: '#c9c1b3', points: '#a29b8f', shaggy: true, eye: '#d8a030' },
  bear: { label: 'Bear', back: 1.1, low: 0.45, half: 0.33, rump: -0.8, chest: 0.62, neck: [0.88, 0.48, 0.2, 0.26], poll: [1.12, 0.86, 0.16, 0.18], nose: [0.92, 1.24], muzzle: [0.07, 0.07], skull: [0.17, 0.17], leg: [0.2, 0.46, -0.52, 0.14, 0.09], paw: true, ear: [0.1, 0.06, 40], tail: { len: 0.1, r: 0.045, up: -40 }, coat: '#5b3b26', dark: '#1f1613', pale: '#a27a55', hoof: '#33231a', points: '#4a2f1f', shaggy: true },
  deer: { label: 'Deer', back: 0.92, low: 0.5, half: 0.15, rump: -0.52, chest: 0.42, neck: [0.8, 0.32, 0.075, 0.13], poll: [1.2, 0.6, 0.048, 0.07], nose: [1.06, 0.84], muzzle: [0.03, 0.034], skull: [0.055, 0.065], leg: [0.09, 0.3, -0.36, 0.055, 0.019], ear: [0.16, 0.045, 55], tail: { len: 0.12, r: 0.03, up: -35 }, coat: '#a8683c', dark: '#2b1f1a', pale: '#eadfcc', hoof: '#241c19', antlers: true },
  cat: { label: 'Cat', back: 0.285, low: 0.14, half: 0.06, rump: -0.2, chest: 0.15, neck: [0.245, 0.11, 0.036, 0.045], poll: [0.31, 0.17, 0.045, 0.045], nose: [0.278, 0.272], muzzle: [0.024, 0.019], skull: [0.052, 0.046], leg: [0.034, 0.105, -0.14, 0.026, 0.013], paw: true, ear: [0.05, 0.024, 16], tail: { len: 0.27, r: 0.013, up: 50 }, coat: '#d07a35', dark: '#2a201b', pale: '#f2e8d8', hoof: '#f2e8d8', points: '#d07a35', eye: '#6fae3a' },
};

export interface Moves {
  /** size against a person of 1.75 m */ size?: number;
  /** degrees: neck down / to its left, head nodding down / turned */ neck?: (t: number) => number; turn?: (t: number) => number; nod?: (t: number) => number;
  /** strides per clip, swing of the legs in degrees, and whether diagonal legs go together */ gait?: { n: number; swing: number; trot?: boolean };
  /** a leg that is not standing: [thigh forward, knee bent back] in degrees; 0 front left, 1 front right, 2 hind left, 3 hind right. null: leave it out */ legs?: (i: number, t: number) => [number, number] | null;
  /** this leg is lifted: `to` = where its hoof is, in the scene */ lift?: { leg: number; to: (t: number, s: Sock) => Vector3 };
  /** tail sideways */ wag?: (t: number) => number; /** sitting on its haunches */ sit?: boolean;
  /** extras on the head or body */ halter?: string; collar?: string; saddle?: string; /** halter or saddle on their way: where they are, or null once they sit on the animal */ halterAt?: At; saddleAt?: At; /** sitting: a paw held out to this place */ paw?: (s: Sock) => Vector3; harness?: boolean; coat?: string; when?: (t: number) => boolean;
}
export interface Beast { shape: Shape; k: number; /** places on the animal while it moves */ body: At; head: At; neck: At; nose: (t: number, s: Sock) => Vector3; /** ring under the chin where a lead rope hooks in */ ring: (t: number, s: Sock) => Vector3; /** back of the neck, where a collar has its ring */ nape: (t: number, s: Sock) => Vector3 }

/** the trunk of a standing animal, tail to chest: z, top, bottom, share of the full half width */
const trunk = (B: Shape): [number, number, number, number][] => { const H = B.back - B.low, z = (q: number) => B.rump + (B.chest - B.rump) * q; return [[z(0), B.back - 0.3 * H, B.back - 0.55 * H, 0.25], [z(0.03), B.back - 0.1 * H, B.low + 0.3 * H, 0.72], [z(0.16), B.back, B.low + 0.12 * H, 0.97], [z(0.4), B.back - 0.03 * H, B.low + 0.03 * H, 1], [z(0.66), B.back - 0.01 * H, B.low, 1], [z(0.86), B.back + 0.03 * H, B.low + 0.03 * H, 0.9], [z(0.97), B.back - 0.14 * H, B.low + 0.18 * H, 0.6], [z(1), B.back - 0.35 * H, B.low + 0.4 * H, 0.22]]; };
/** how far the flank stands out sideways, z ahead of the middle and y above the ground (metres); 0 above the back or below the belly */
export function flank(kind: string, k: number, z: number, y: number): number {
  const B = BEASTS[kind], T = trunk(B), i = Math.max(0, T.findIndex((r, j) => j === T.length - 2 || z / k < T[j + 1][0])), a = T[i], b = T[i + 1], q = Math.min(1, Math.max(0, (z / k - a[0]) / (b[0] - a[0]))), top = lerp(a[1], b[1], q), low = lerp(a[2], b[2], q), e = Math.abs(y / k - (top + low) / 2) / ((top - low) / 2);
  return e >= 1 ? 0 : lerp(a[3], b[3], q) * B.half * k * (1 - e ** (2 / 0.86)) ** 0.43;
}
/** where poll and nose of an animal are (y up, z ahead of its feet, metres) with the neck lowered by `a` and the head nodding by `b` degrees */
export function headOf(kind: string, k: number, a = 0, b = 0, sit = false): { poll: P2; nose: P2 } {
  const B = BEASTS[kind], n = seatOf(B, sit), py = B.poll[0] - B.neck[0], pz = B.poll[1] - B.neck[1], q = a * D, y = n[0] + py * Math.cos(q) - pz * Math.sin(q), z = n[1] + py * Math.sin(q) + pz * Math.cos(q), fy = B.nose[0] - B.poll[0], fz = B.nose[1] - B.poll[1], l = Math.hypot(fy, fz), e = Math.atan2(-fy, fz) + (a + b) * D, d = (B.skull[1] - B.muzzle[1]) * 0.2;
  return { poll: [y * k, z * k], nose: [(y - Math.sin(e) * l - Math.cos(e) * d) * k, (z + Math.cos(e) * l - Math.sin(e) * d) * k] };
}
/** how far the neck has to go down, and the head to nod back, for the nose to be at height y (metres); and how far ahead of the feet the nose is then */
export function noseTo(kind: string, k: number, y: number, back = 0.45, sit = false): { neck: number; nod: number; z: number } { let best = { neck: 0, nod: 0, z: 0 }, d = Infinity; for (let a = -25; a <= 125; a++) { const h = headOf(kind, k, a, -a * back, sit).nose, e = Math.abs(h[0] - y); if (e < d - 1e-4) { d = e; best = { neck: a, nod: -a * back, z: h[1] }; } } return best; }
/** where the neck begins: standing, or sitting on the haunches */
const SIT = 56 * D, seatOf = (B: Shape, sit: boolean): P2 => { const l = B.chest - B.rump; return sit ? [(B.back - B.low) * 0.46 + Math.sin(SIT) * l * 0.74, B.rump * 0.62 + Math.cos(SIT) * l * 0.74] : [B.neck[0], B.neck[1]]; };

/** a four-legged animal in the scene. `root` puts the point on the ground between its feet */
export function beast(S: Stage, kind: string, root: At | Matrix4, o: Moves = {}): Beast {
  const B = BEASTS[kind], k = S.s * (o.size ?? 1), base: At = root instanceof Matrix4 ? () => root : root, at: At = (t, s) => (o.when && !o.when(t) ? null : base(t, s)), fur = (c: string) => (B.wool || B.shaggy ? mat('fur', c) : mat('leather', c, { rough: 0.92 })), coat = o.coat ?? B.coat, n = S.low ? 8 : 12, H = B.back - B.low, len = B.chest - B.rump, gone = new Matrix4();
  const R = (r: Ring): Ring => [r[0] * k, r[1] * k, r[2] * k, r[3] * k], ring = (z: number, top: number, bottom: number, w: number): Ring => R([(top + bottom) / 2, z, w * B.half, (top - bottom) / 2]), add = (name: string, a: At, f: (m: Paint) => void) => S.node(name ? `${B.label} ${name}` : B.label, a, f), after = (a: At, f: (t: number) => Matrix4): At => (t, s) => { const m = a(t, s); return m && m.clone().multiply(f(t)); };
  const z = (q: number) => B.rump + len * q, lying = trunk(B).map(r => ring(...r));
  // sitting: the same body stood up on its rump
  const A = SIT, low = H * 0.46, up = (q: number, w: number, h: number): Ring => R([low + Math.sin(A) * len * 0.86 * q, B.rump * 0.62 + Math.cos(A) * len * 0.86 * q, B.half * w, H * 0.5 * h]), body = o.sit ? [up(-0.12, 0.3, 0.3), up(-0.06, 0.9, 0.85), up(0.12, 1.12, 1.04), up(0.4, 1.02, 0.94), up(0.7, 0.96, 0.88), up(0.9, 0.78, 0.72), up(1.0, 0.3, 0.3)] : lying, neckAt = seatOf(B, !!o.sit);
  const spots = (u: number, v: number) => { const j = Math.floor(v * 7), i = Math.floor(u * n); return (j === 1 || j === 2 || j === 3) ? (i / n < 0.62 && i / n > (j === 3 ? 0.12 : -1)) || i / n > 0.93 : j >= 5 && i / n < 0.5; };
  add('', at, m => {
    if (B.patches) { m(fur(coat), g => loft(g, body, n, { cap: true, keep: (u, v) => !spots(u, v) })); m(fur(B.dark), g => loft(g, body, n, { keep: spots })); }
    else if (B.wool || o.sit) m(fur(coat), g => loft(g, body, n + (B.wool ? 1 : 0), { cap: true, bump: B.wool ? 0.16 : 0 }));
    else { const belly = (u: number) => u > 0.6 && u < 0.9; m(fur(coat), g => loft(g, body, n, { cap: true, keep: u => !belly(u) || !B.paw })); if (B.paw) m(fur(B.pale), g => loft(g, body, n, { keep: belly })); }
    if (B.udder && !o.sit) m(mat('leather', B.pale), g => { g.at(0, (B.low + 0.07) * k, -0.5 * k, 0, 0, 0, () => g.sphere(0.15 * k, 7, 5, 1, 0.8, 1.1)); for (const x of SIDES) for (const q of [-0.56, -0.44]) g.at(x * 0.06 * k, (B.low - 0.12) * k, q * k, 0, 0, 0, () => g.cyl(0.011 * k, 0.018 * k, 0.08 * k, 5)); });
    if (o.saddle && !o.saddleAt) { const y = (B.back - 0.02 * H) * k, w = B.half * k; m(mat('canvas', o.saddle), g => loft(g, [ring(z(0.36), B.back + 0.012, B.low + 0.36 * H, 1.035), ring(z(0.38), B.back + 0.03, B.low + 0.36 * H, 1.07), ring(z(0.68), B.back + 0.03, B.low + 0.36 * H, 1.07), ring(z(0.7), B.back + 0.012, B.low + 0.36 * H, 1.035)], n * 2, { keep: u => u < 0.54 || u > 0.96 })); saddle(m, k, y + 0.03 * k, z(0.53) * k, w, true); }
    if (o.harness) { m(mat('leather', '#3a261a'), g => { for (const q of [0.2, 0.62]) loft(g, [ring(z(q), B.back + 0.012, B.low - 0.01, 1.04), ring(z(q) + 0.05, B.back + 0.012, B.low - 0.01, 1.04)], n, {}); }); m(mat('wood', '#7a5433'), g => { g.at(0, (B.neck[0] + 0.36) * k, (B.neck[1] + 0.1) * k, 0, 0, PI / 2, () => g.at(0, -0.62 * k, 0, 0, 0, 0, () => g.cyl(0.055 * k, 0.055 * k, 1.24 * k, 8, 0.01))); }); }
  });
  if (o.saddle && o.saddleAt) add('saddle', (t, s) => o.saddleAt!(t, s) ?? at(t, s)?.clone().multiply(M(0, (B.back + 0.01) * k, z(0.53) * k)) ?? null, m => saddle(m, k, 0, 0, B.half * k));
  // ---- legs. Thigh and shin are separate pieces, so a hoof can leave the ground
  const [lx, lf, lh, r0, r1] = B.leg, hip = B.low + 0.3 * H, foot = Math.max(0.05, r1 * 2.4), shin = B.low * 0.5, pts = B.points ?? coat;
  if (o.sit && o.paw) add('raised leg', (t, s) => { const b = at(t, s); return b && span(v3(-lx * 0.95 * k, (neckAt[0] - H * 0.2) * k, (neckAt[1] - 0.02) * k).applyMatrix4(b), o.paw!(s)); }, m => m(fur(pts), g => g.cyl(r0 * 0.85 * k, r1 * 1.5 * k, 1, n - 2)));
  if (o.sit && !B.paw) add('legs', at, m => { m(fur(pts), g => { for (const x of SIDES) { g.tube([v3(x * lx * k, (neckAt[0] - H * 0.12) * k, neckAt[1] * k), v3(x * lx * 1.15 * k, (neckAt[0] - H * 0.4) * k, (neckAt[1] + B.low * 0.42) * k), v3(x * lx * k, (neckAt[0] - H * 0.95) * k, (neckAt[1] + B.low * 0.56) * k)], t => lerp(r0, r1, t) * k, n - 2); g.tube([v3(x * lx * 1.2 * k, H * 0.3 * k, (B.rump * 0.62 + 0.12 * len) * k), v3(x * lx * 1.9 * k, H * 0.42 * k, (B.rump * 0.62 + 0.42 * len) * k), v3(x * lx * 2 * k, H * 0.14 * k, (B.rump * 0.62 + 0.42 * len + B.low * 0.5) * k)], t => lerp(r0 * 1.3, r1, t) * k, n - 2); } }); });
  else if (o.sit) add('legs', at, m => { const zf = (neckAt[1] - 0.02) * k, y = (neckAt[0] - H * 0.2) * k; m(fur(pts), g => { for (const x of SIDES) { if (x > 0 || !o.paw) g.tube([v3(x * lx * 0.95 * k, y, zf - 0.02 * k), v3(x * lx * k, y * 0.45, zf + 0.02 * k), v3(x * lx * k, 0.02 * k, zf + 0.015 * k)], t => lerp(r0 * 0.95, r1 * 1.15, t) * k, n - 2); g.at(x * (B.half * 0.95) * k, H * 0.4 * k, (B.rump * 0.62 + 0.1 * len) * k, 0.5, 0, 0, () => g.sphere(H * 0.42 * k, 7, 5, 0.55, 1, 0.95)); } }); paws(m, g => { for (const x of SIDES) { if (x > 0 || !o.paw) foot3(g, x * lx, 0, neckAt[1] + 0.02); foot3(g, x * (B.half * 1.12), 0, B.rump * 0.62 + 0.36 * len); } }); });
  else for (let i = 0; i < 4; i++) {
    const front = i < 2, x = (i % 2 ? -1 : 1) * lx, lz = front ? lf : lh, phase = o.gait ? (o.gait.trot ? [0, 0.5, 0.5, 0][i] : [0, 0.5, 0.75, 0.25][i]) : 0, bendy = (t: number): [number, number] | null => { const q = o.legs?.(i, t); if (q !== undefined) return q; if (!o.gait) return [0, 0]; const a = 2 * PI * ((t / S.dur) * o.gait.n + phase); return [o.gait.swing * Math.sin(a), o.gait.swing * 1.7 * Math.max(0, Math.cos(a))]; };
    // a hind leg has its hock behind it: the shin starts a little back
    const off = front ? 0.012 : -0.085 * (B.low / 0.6), thigh: At = (t, s) => { const b = at(t, s), q = bendy(t); return b && q && b.clone().multiply(M(x * k, hip * k, lz * k, 0, -q[0] * D)); }, calf: At = (t, s) => { const b = thigh(t, s), q = bendy(t); return b && q && b.multiply(M(0, (shin - hip) * k, off * k, 0, q[1] * D)); };
    if (o.lift?.leg === i) {
      // two bones between hip and hoof, bending ahead (front) or back (hind)
      const joints = (t: number, s: Sock) => { const b = at(t, s); if (!b) return null; const a = v3(x * k, hip * k, lz * k).applyMatrix4(b), c = o.lift!.to(t, s), l1 = (hip - shin) * k, l2 = shin * k, d = c.clone().sub(a), n0 = Math.min(d.length(), (l1 + l2) * 0.999), u = d.clone().normalize(), e = (l1 * l1 - l2 * l2 + n0 * n0) / (2 * n0), bend = v3(0, -0.3, 1).transformDirection(b), w = bend.addScaledVector(u, -bend.dot(u)).normalize(); return { a, c, knee: a.clone().addScaledVector(u, e).addScaledVector(w, Math.sqrt(Math.max(0, l1 * l1 - e * e))) }; };
      add('lifted leg', (t, s) => { const j = joints(t, s); return j && span(j.a, j.knee); }, m => m(fur(coat), g => g.cyl(r0 * k, r1 * 1.35 * k, 1, n - 2)));
      add('lifted shin', (t, s) => { const j = joints(t, s); return j && span(j.knee, j.c); }, m => m(fur(pts), g => g.cyl(r1 * 1.35 * k, r1 * k, 1, n - 2)));
      add('lifted hoof', (t, s) => { const j = joints(t, s); return j && along(j.c, j.c.clone().multiplyScalar(2).sub(j.knee)); }, m => { m(mat('horn', B.hoof), g => g.cyl(r1 * 1.1 * k, r1 * 1.45 * k, foot * k, n - 2, 0.004)); m(mat('iron'), g => g.at(0, foot * k, 0, PI / 2, 0, 0, () => g.torus(r1 * 1.15 * k, r1 * 0.2 * k, n - 2, 4, 0.6, 2 * PI - 0.6))); });
      continue;
    }
    if (o.legs && [0, 0.5].every(q => o.legs!(i, q * S.dur) === null)) continue;
    add('leg', thigh, m => m(fur(coat), g => g.tube([v3(0, 0.12 * H * k, 0), v3(0, (shin - hip) * 0.45 * k, (front ? 0 : 0.05) * (B.low / 0.6) * k), v3(0, (shin - hip) * k, off * k)], t => lerp(r0 * (front ? 1 : 1.25), r1 * 1.35, t) * k, n - 2, { flat: 1 })));
    add('shin', calf, m => { m(fur(pts), g => { g.tube([v3(0, 0.02 * k, 0), v3(0, -shin * 0.45 * k, -off * 0.4 * k), v3(0, (foot - shin) * k, -off * 0.75 * k)], t => (r1 * (1.35 - 0.35 * Math.min(1, t * 2)) + (t > 0.8 ? r1 * 0.12 : 0)) * k, n - 2); }); paws(m, g => foot3(g, 0, -shin, -off * 0.75)); });
  }
  function paws(m: Paint, f: (g: Builder) => void) { m(B.paw ? fur(B.hoof) : mat('horn', B.hoof), f); }
  function foot3(g: Builder, x: number, y: number, zf: number) { if (B.paw) g.at(x * k, (y + foot * 0.42) * k, (zf + r1 * 0.9) * k, 0, 0, 0, () => g.box(r1 * 2.7 * k, foot * 0.84 * k, r1 * 4.2 * k, r1 * 0.7 * k)); else g.at(x * k, y * k, (zf + r1 * 0.2) * k, 0, 0, 0, () => g.cyl(r1 * 1.45 * k, r1 * 1.12 * k, foot * k, n - 2, 0.004)); }

  // ---- tail
  const T = B.tail, tailAt = o.sit ? M(0, 0.05 * k, (B.rump * 0.62 - 0.12 * len) * k, 0, 0) : M(0, (B.back - 0.16 * H) * k, (B.rump + 0.02) * k), rise = o.sit ? 8 : T.up;
  add('tail', after(at, t => tailAt.clone().multiply(M(0, 0, 0, (o.wag?.(t) ?? 5 * Math.sin((2 * PI * t) / S.dur)) * D))), m => m(fur(T.tuft ? (B.mane ? B.dark : coat) : coat), g => { const p = (q: number) => v3(0, Math.sin((rise * Math.min(1, q * 1.6 + 0.3)) * D) * T.len * q * k, -Math.cos((rise * Math.min(1, q * 1.6 + 0.3)) * D) * T.len * q * k); g.tube([p(0), p(0.18), p(0.4), p(0.7), p(1)], t => T.r * (T.tuft && !B.mane ? (t > 0.7 ? T.tuft * Math.sin(PI * Math.min(1, (t - 0.62) / 0.4)) : 1) : T.tuft ? 0.55 + (T.tuft - 0.55) * Math.sin(PI * Math.min(0.97, t)) : 1 - 0.45 * t) * k, n - 2); }));

  // ---- neck and head
  const [py, pz] = [B.poll[0] - B.neck[0], B.poll[1] - B.neck[1]], fy = B.nose[0] - B.poll[0], fz = B.nose[1] - B.poll[1], face = Math.hypot(fy, fz), tilt = Math.atan2(-fy, fz), wn = B.neck[2] * k, hn = B.neck[3] * k;
  const neck = after(at, t => M(0, neckAt[0] * k, neckAt[1] * k, (o.turn?.(t) ?? 0) * 0.6 * D, (o.neck?.(t) ?? 0) * D)), head = after(neck, t => M(0, py * k, pz * k, (o.turn?.(t) ?? 0) * 0.4 * D, tilt + (o.nod?.(t) ?? 0) * D));
  const dir = v3(0, py, pz).normalize(), side = v3(0, dir.z, -dir.y), on = (q: number, h: number): P2 => [(py * q + side.y * h) * k, (pz * q + side.z * h) * k];
  add('neck', neck, m => {
    const line: Ring[] = [[-0.22 * py * k, -0.22 * pz * k, wn * 0.8, hn * 0.9], [0, 0, wn, hn], [py * 0.35 * k, pz * 0.35 * k, lerp(wn, B.poll[2] * k, 0.45), lerp(hn, B.poll[3] * k, 0.5)], [py * 0.72 * k, pz * 0.72 * k, lerp(wn, B.poll[2] * k, 0.85), lerp(hn, B.poll[3] * k, 0.88)], [py * k, pz * k, B.poll[2] * k, B.poll[3] * k]];
    m(fur(B.patches ? B.dark : coat), g => loft(g, line, n, { cap: true, bump: B.wool ? 0.14 : 0 })); if (B.paw || B.antlers) m(fur(B.pale), g => { const [y, q] = on(0.5, -lerp(B.neck[3], B.poll[3], 0.5) * 0.72); g.at(0, y, q, Math.atan2(pz, py), 0, 0, () => g.sphere(B.neck[2] * 0.72 * k, 6, 5, 0.95, 1.7, 0.6)); });
    if (B.mane) m(fur(B.dark), g => { const c = 9, h = (q: number) => lerp(B.neck[3], B.poll[3], q); g.shell(c, 2, (u, v) => { const [y, q] = on(lerp(0.05, 1.04, u), h(u) * 0.96 + v * B.mane! * (B.brush ? 1 : 0.35)); return v3(0, y, q); }, 0.045 * k); if (!B.brush) g.shell(c, 2, (u, v) => { const [y, q] = on(lerp(0.06, 1.0, u) - v * 0.1, h(u) * (1.0 - v * 0.95)); return v3(-(lerp(B.neck[2], B.poll[2], u) * (0.35 + 0.72 * Math.sqrt(v)) + 0.012) * k, y - v * 0.02 * k * ((Math.round(u * c) % 2) * 3), q); }, 0.02 * k); });
    if (o.collar) m(mat('leather', o.collar), g => { const q = 0.62, r = (e: number) => [lerp(B.neck[2], B.poll[2], e * 1.1) * 1.13 * k, lerp(B.neck[3], B.poll[3], e * 1.1) * 1.12 * k] as P2, a = r(q), b = r(q + 0.12); loft(g, [[py * q * k, pz * q * k, ...a], [py * (q + 0.12) * k, pz * (q + 0.12) * k, ...b]], n); });
  });
  const [mw, mh] = B.muzzle, [sw, sh] = B.skull, F = face * k;
  add('head', head, m => {
    const skin: Ring[] = [[0, -sh * 0.75 * k, sw * 0.35 * k, sh * 0.35 * k], [0, -sh * 0.45 * k, sw * 0.85 * k, sh * 0.85 * k], [0, F * 0.16, sw * k, sh * k], [0, F * 0.36, sw * 0.86 * k, sh * 0.88 * k], [-(sh - mh) * 0.1 * k, F * (B.paw ? 0.52 : 0.62), lerp(sw, mw, 0.75) * k, lerp(sh, mh, B.paw ? 0.85 : 0.65) * k], [-(sh - mh) * 0.18 * k, F * 0.88, mw * 1.04 * k, mh * 1.04 * k]], tip: Ring[] = [skin[5], [-(sh - mh) * 0.2 * k, F * 0.985, mw * 0.92 * k, mh * 0.86 * k], [-(sh - mh) * 0.2 * k, F * 1.0, mw * 0.5 * k, mh * 0.4 * k]];
    m(fur(B.wool ? pts : B.patches ? B.dark : coat), g => loft(g, skin, n, { cap: true })); m(B.paw ? fur(B.pale) : mat('leather', B.mane ? '#5a3a2c' : B.pale), g => loft(g, tip, n, { cap: true }));
    if (B.paw) m(mat('leather', '#1f1917'), g => g.at(0, (-(sh - mh) * 0.2 + mh * 0.55) * k, F * 0.985, 0, 0, 0, () => g.sphere(mw * 0.42 * k, 6, 4, 1.1, 0.8, 0.7)));
    if (B.snout) m(mat('leather', '#a85f58'), g => { for (const x of SIDES) g.at(x * mw * 0.36 * k, -(sh - mh) * 0.2 * k, F * 1.0, 0, 0, 0, () => g.sphere(0.011 * k, 5, 4, 1, 1.5, 0.5)); });
    if (B.mane || B.patches) m(fur(B.mane && !B.brush ? B.pale : B.coat), g => g.shell(2, 4, (u, v) => { const q = lerp(0.12, 0.8, v), h = lerp(sh, lerp(sh, mh, 0.65) - (sh - mh) * 0.1, Math.min(1, q / 0.62)); return v3((u - 0.5) * 0.075 * k, h * 1.0 * k + 0.002 * k, F * q); }, 0.006 * k));
    if (B.wool) m(fur(coat), g => g.at(0, sh * 0.5 * k, -sh * 0.1 * k, 0, 0, 0, () => g.sphere(sw * 1.12 * k, 7, 5, 1, 0.85, 0.95)));
    if (B.mane) m(fur(B.dark), g => g.tube([v3(0, sh * 1.05 * k, -0.05 * k), v3(0, sh * 1.18 * k, 0.08 * k), v3(0.01 * k, sh * 0.98 * k, 0.2 * k * (face / 0.67))], t => (0.05 - 0.028 * t) * k * (face / 0.67), 6, { flat: 0.6 }));
    m(mat('ceramic', B.eye ?? '#17110f'), g => { for (const x of SIDES) g.at(x * sw * 0.9 * k, sh * 0.38 * k, F * 0.27, 0, 0, 0, () => g.sphere(Math.max(0.008, sh * 0.125) * k, 6, 5)); }); if (B.eye) m(mat('ceramic', '#17110f'), g => { for (const x of SIDES) g.at(x * (sw * 0.9 + sh * 0.07) * k, sh * 0.38 * k, F * 0.285, 0, 0, 0, () => g.sphere(sh * 0.075 * k, 5, 4)); });
    m(fur(B.wool ? pts : B.patches ? B.dark : coat), g => { const [l, w, a] = B.ear; for (const x of SIDES) g.at(x * sw * 0.62 * k, sh * 0.72 * k, -sh * 0.05 * k, 0, 0, -x * a * D, () => g.lathe([[w * 0.55 * k, -0.02 * k], [w * k, l * 0.3 * k], [w * 0.75 * k, l * 0.65 * k], [0.002, l * k]], 6, 1, 0.42)); });
    if (B.horns) m(mat('horn', '#d9ccb0'), g => { const [l, spread, back] = B.horns!; for (const x of SIDES) g.tube([v3(x * sw * 0.5 * k, sh * 0.75 * k, -sh * 0.15 * k), v3(x * (sw * 0.5 + l * 0.62 * spread) * k, (sh * 0.75 + l * (0.5 - 0.2 * spread)) * k, (-sh * 0.15 - l * 0.3 * back) * k), v3(x * (sw * 0.5 + l * 0.8 * spread) * k, (sh * 0.75 + l * 0.92) * k, (-sh * 0.15 - l * 0.9 * back) * k)], t => lerp(0.028, 0.006, t) * k * (B.beard ? 0.8 : 1.15), 6); });
    if (B.antlers) m(mat('horn', '#a98a62'), g => { for (const x of SIDES) { const p = v3(x * 0.03 * k, sh * 0.8 * k, -0.01 * k), a = v3(x * 0.07 * k, 0.17 * k, -0.07 * k), b = v3(x * 0.09 * k, 0.29 * k, -0.06 * k); g.tube([p, a, b], t => lerp(0.012, 0.005, t) * k, 5); g.tube([a, v3(x * 0.08 * k, 0.22 * k, 0.03 * k)], t => lerp(0.008, 0.004, t) * k, 4); } });
    if (B.beard) m(fur(B.dark), g => g.tube([v3(0, -mh * 0.9 * k, F * 0.72), v3(0, -0.09 * k, F * 0.66), v3(0, -0.15 * k, F * 0.56)], t => lerp(0.022, 0.005, t) * k, 5));
    if (o.halter && !o.halterAt) strapped(m);
  });
  if (o.halter && o.halterAt) add('halter', (t, s) => o.halterAt!(t, s) ?? head(t, s), m => strapped(m));
  function strapped(m: Paint) { m(mat('leather', o.halter!), g => { const r = (q: number, e = 1.09): Ring => { const f = Math.max(0, Math.min(1, (q - 0.16) / 0.7)); return [-(sh - mh) * 0.13 * f * k, F * q, lerp(sw, mw * 1.05, f) * e * k, lerp(sh, mh * 1.1, f) * e * k]; }; loft(g, [r(0.6, 1.12), r(0.67, 1.13)], n); loft(g, [r(0.1), r(0.16)], n); for (const x of SIDES) { const a = r(0.14, 1.12), b = r(0.62, 1.16); g.tube([v3(x * a[2], a[0], a[1]), v3(x * lerp(a[2], b[2], 0.5) * 1.05, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2), v3(x * b[2], b[0], b[1])], () => 0.013 * k * (face / 0.67), 4); } }); }
  const point = (a: At, q: Vector3) => (t: number, s: Sock) => q.clone().applyMatrix4(a(t, s) ?? gone);
  return { shape: B, k, body: at, head, neck, nose: point(head, v3(0, -(sh - mh) * 0.2 * k, F)), ring: point(head, v3(0, -(sh - mh) * 0.13 * k - lerp(sh, mh, 0.6) * 1.15 * k, F * 0.6)), nape: point(neck, v3(0, on(0.68, lerp(B.neck[3], B.poll[3], 0.72) * 1.1)[0], on(0.68, lerp(B.neck[3], B.poll[3], 0.72) * 1.1)[1])) };
}
/** a stock saddle: its underside lies at y, `half` = half width of the back below it */
export function saddle(m: Paint, k: number, y: number, z: number, half: number, girth = false) {
  m(mat('leather', '#6b3a22'), g => { const W = Math.min(half, 0.31 * k); g.shell(9, 6, (u, v) => { const a = lerp(-1, 1, u), q = lerp(-0.25, 0.23, v); return v3(a * W * 0.92, y + (0.035 + 0.62 * Math.max(0, Math.abs(q + 0.01) - 0.12) * (1 - 0.6 * Math.abs(a)) + 0.02 * (1 - a * a)) * k - 0.12 * k * Math.abs(a) ** 2.6, z + q * k); }, 0.028 * k, { flip: true }); for (const x of SIDES) g.shell(3, 4, (u, v) => v3(x * (W * 0.92 + 0.1 * k * Math.sin(v * 1.5) - 0.02 * k), y - (0.07 + 0.36 * v) * k, z + lerp(-0.13, 0.15, u) * k * (1 - 0.25 * v)), 0.012 * k, { flip: x < 0 }); });
  m(mat('leather', '#40241a'), g => { g.at(0, y + 0.1 * k, z + 0.22 * k, 0, 0, 0, () => g.lathe([[0.026 * k, 0], [0.02 * k, 0.05 * k], [0.036 * k, 0.07 * k], [0, 0.085 * k]], 7)); if (girth) for (const x of SIDES) g.tube([v3(x * (W2(half, k) + 0.075 * k), y - 0.36 * k, z), v3(x * (W2(half, k) + 0.06 * k), y - 0.5 * k, z), v3(x * W2(half, k) * 0.62, y - 0.755 * k, z)], () => 0.028 * k, 4, { flat: 0.35 }); });
  m(mat('steel', '#a8adb1'), g => { for (const x of SIDES) g.at(x * (W2(half, k) + 0.1 * k), y - 0.56 * k, z + 0.03 * k, 0, PI / 2, 0, () => g.torus(0.06 * k, 0.009 * k, 8, 4)); });
}
const W2 = (half: number, k: number) => Math.min(half, 0.31 * k);

// ---- birds ----------------------------------------------------------------------------------
export interface Fowl { label: string; /** middle of the body above the feet */ y: number; body: [w: number, h: number, l: number]; /** how upright, degrees */ up: number; neck: [len: number, r: number, /** degrees ahead */ lean: number]; head: number; beak: [len: number, r: number, hooked?: boolean]; tail: number; wing: number; legs: string; coat: string; wings: string; crown: string; comb?: boolean; tuft?: boolean }
export const FOWLS: Record<string, Fowl> = {
  hen: { label: 'Hen', y: 0.23, body: [0.09, 0.095, 0.15], up: 12, neck: [0.13, 0.045, 18], head: 0.036, beak: [0.03, 0.012], tail: 0.11, wing: 0.24, legs: '#d89a3a', coat: '#a85a34', wings: '#7d3f24', crown: '#b86a40', comb: true },
  goose: { label: 'Goose', y: 0.33, body: [0.15, 0.15, 0.27], up: 8, neck: [0.33, 0.045, 16], head: 0.045, beak: [0.07, 0.02], tail: 0.1, wing: 0.55, legs: '#e08a2a', coat: '#efece4', wings: '#e0dcd2', crown: '#efece4' },
  falcon: { label: 'Falcon', y: 0.17, body: [0.075, 0.08, 0.16], up: 62, neck: [0.04, 0.05, 20], head: 0.044, beak: [0.03, 0.013, true], tail: 0.17, wing: 0.42, legs: '#e0b03a', coat: '#d9c9ac', wings: '#4a4a52', crown: '#3a3a42' },
  pigeon: { label: 'Pigeon', y: 0.13, body: [0.055, 0.06, 0.115], up: 22, neck: [0.055, 0.03, 12], head: 0.025, beak: [0.018, 0.006], tail: 0.1, wing: 0.27, legs: '#c0504a', coat: '#8b939e', wings: '#737b88', crown: '#4f6a68' },
  parrot: { label: 'Parrot', y: 0.13, body: [0.055, 0.06, 0.13], up: 66, neck: [0.025, 0.04, 14], head: 0.04, beak: [0.034, 0.018, true], tail: 0.28, wing: 0.33, legs: '#4a4a4a', coat: '#c8342c', wings: '#2a62b0', crown: '#c8342c' },
};
export interface Flutter { size?: number; /** 0 looking ahead .. 1 beak on the ground */ peck?: (t: number) => number; turn?: (t: number) => number; /** wings open? */ fly?: (t: number) => boolean; /** wing beats per clip */ beats?: number; coat?: string; legs?: boolean; when?: (t: number) => boolean }
/** a bird; `root` = between its feet */
export function bird(S: Stage, kind: string, root: At | Matrix4, o: Flutter = {}): { head: At; k: number; shape: Fowl } {
  const B = FOWLS[kind], k = S.s * (o.size ?? 1), base: At = root instanceof Matrix4 ? () => root : root, at: At = (t, s) => (o.when && !o.when(t) ? null : base(t, s)), fur = (c: string) => mat('fur', c), n = S.low ? 7 : 10, [w, h, l] = B.body, coat = o.coat ?? B.coat, crown = o.coat ?? B.crown, wings = o.coat ?? B.wings, a = B.up * D, c = Math.cos(a), q = Math.sin(a), flying = (t: number) => o.fly?.(t) ?? false;
  const line = (e: number, r: number): Ring => [(B.y + q * l * e) * k, c * l * e * k, w * r * k, h * r * k], add = (name: string, f: At, b: (m: Paint) => void) => S.node(name ? `${B.label} ${name}` : B.label, f, b), rear = (e: number, side = 0, up = 0) => v3(side * k, (B.y - q * l * e + c * up) * k, (-c * l * e - q * up) * k), T = B.tail / l;
  add('', at, m => { m(fur(coat), g => loft(g, [line(-1.02, 0.25), line(-0.85, 0.6), line(-0.35, 0.97), line(0.2, 1), line(0.65, 0.8), line(0.95, 0.42), line(1.02, 0.15)], n, { square: 1 })); m(fur(wings), g => g.shell(2, 2, (u, v) => rear(lerp(0.75, 1 + T, v), (u - 0.5) * lerp(w * 0.9, w * 1.5, v), h * 0.35 * (B.comb ? 1 + v * 1.8 : 1)), 0.012 * k)); });
  add('legs', (t, s) => (o.legs === false || flying(t) ? null : at(t, s)), m => m(mat('horn', B.legs), g => { for (const x of SIDES) { g.tube([v3(x * w * 0.45 * k, (B.y - h * 0.7) * k, 0), v3(x * w * 0.45 * k, 0.01 * k, 0)], () => Math.max(0.006, w * 0.085) * k, 5); for (const e of [-0.5, 0, 0.5]) g.tube([v3(x * w * 0.45 * k, 0.007 * k, -0.01 * k), v3((x * w * 0.45 + Math.sin(e) * w * 0.62) * k, 0.006 * k, Math.cos(e) * w * 0.62 * k)], () => Math.max(0.005, w * 0.06) * k, 4); } }));
  const wing = (g: Builder, x: number) => g.shell(3, 4, (u, v) => { const e = lerp(0.62, -0.95 - T * 0.35, v), r = Math.sqrt(Math.max(0.05, 1 - (e * 0.8) ** 2)), t = lerp(0.75, -0.35, u) * (1 - 0.45 * v); return v3(x * (w * 1.02 * Math.cos(t) * r + 0.004) * k, (B.y + q * l * e + c * h * Math.sin(t) * r) * k, (c * l * e - q * h * Math.sin(t) * r) * k); }, 0.012 * k, { flip: x > 0 });
  add('folded wings', (t, s) => (flying(t) ? null : at(t, s)), m => m(fur(wings), g => { for (const x of SIDES) wing(g, x); }));
  if (o.fly) for (const x of SIDES) add('wing', (t, s) => { const b = flying(t) ? at(t, s) : null; return b && b.clone().multiply(M(x * w * 0.6 * k, (B.y + h * 0.5) * k, l * 0.3 * k, 0, 0, x * (12 + 46 * Math.sin((2 * PI * (o.beats ?? 6) * t) / S.dur)) * D)); }, m => m(fur(wings), g => { g.shell(5, 2, (u, v) => v3(x * u * B.wing * k, 0.02 * Math.sin(u * PI) * k, (lerp(0.32, -0.42, v) * B.wing * (1 - 0.55 * u * u) - 0.12 * u * B.wing) * k), 0.01 * k, { flip: x < 0 }); }));
  const [nl, nr, lean] = B.neck, ny = B.y + q * l * 0.72 + h * 0.2, nz = c * l * 0.72 - q * h * 0.1, down = (Math.min(176, 118 + (B.y / nl) * 14)) - lean;
  const head: At = (t, s) => { const b = at(t, s), e = o.peck?.(t) ?? 0; return b && b.clone().multiply(M(0, ny * k, nz * k, (o.turn?.(t) ?? 0) * D, down * e * D)); };
  add('head', head, m => { const y = Math.cos(lean * D) * nl, z = Math.sin(lean * D) * nl, r = B.head; m(fur(crown), g => { loft(g, [[-0.25 * nl * k, -0.15 * nl * k, nr * 1.25 * k, nr * 1.25 * k], [y * 0.4 * k, z * 0.4 * k, nr * k, nr * k], [y * k, z * k, Math.max(nr * 0.75, r * 0.75) * k, Math.max(nr * 0.75, r * 0.75) * k]], n, { square: 1 }); g.at(0, (y + r * 0.4) * k, (z + r * 0.25) * k, 0, 0, 0, () => g.sphere(r * k, n, 6, 0.9, 0.92, 1.12)); });
    m(mat('horn', B.beak[2] ? '#2f2b28' : B.legs), g => { const p = v3(0, (y + r * 0.35) * k, (z + r * 1.15) * k), e = B.beak; g.tube(e[2] ? [p, p.clone().add(v3(0, 0.002, e[0] * 0.6 * k)), p.clone().add(v3(0, -e[0] * 0.55 * k, e[0] * 0.8 * k))] : [p, p.clone().add(v3(0, -0.15 * e[0] * k, e[0] * k))], t => lerp(e[1], e[1] * 0.25, t) * k, 5); });
    m(mat('ceramic', '#17110f'), g => { for (const x of SIDES) g.at(x * r * 0.8 * k, (y + r * 0.55) * k, (z + r * 0.62) * k, 0, 0, 0, () => g.sphere(r * 0.2 * k, 5, 4)); });
    if (B.comb) m(mat('ceramic', '#c22a22'), g => { g.at(0, (y + r * 1.5) * k, (z + r * 0.35) * k, 0, 0, 0, () => g.box(0.011 * k, r * 0.9 * k, r * 1.5 * k, 0.003)); g.at(0, (y - r * 0.35) * k, (z + r * 1.05) * k, 0, 0, 0, () => g.box(0.014 * k, r * 0.8 * k, 0.012 * k, 0.003)); }); });
  return { head, k, shape: B };
}

/** a snake along a line of points; `r` = thickest radius. The head is the last point */
export function serpent(m: Paint, pts: Vector3[], r: number, coat: string, pattern: string, low: boolean) {
  const n = low ? 6 : 9, thick = (t: number) => r * Math.min(1, 0.12 + t * 4) * (t > 0.93 ? 0.72 : 1);
  m(mat('scales', coat), g => { g.tube(pts, thick, n, { keep: true }); const a = pts[pts.length - 1], d = a.clone().sub(pts[pts.length - 2]).normalize(); g.push(q => q.multiply(new Matrix4().compose(a, new Quaternion().setFromUnitVectors(v3(0, 0, 1), d), v3(1, 1, 1)))); g.sphere(r * 0.92, 7, 5, 1, 0.72, 1.6); g.pop(); });
  m(mat('scales', pattern), g => { for (let i = 0; i < pts.length - 1; i++) for (const q of [0.3, 0.75]) { const d = pts[i + 1].clone().sub(pts[i]), p = pts[i].clone().addScaledVector(d, q); d.normalize().multiplyScalar(r * 0.4); g.tube([p.clone().sub(d), p.clone().add(d)], () => thick((i + q) / (pts.length - 1)) * 1.1, n); } });
}

/**
 * What clips-wheels.ts rides. Every vehicle is built once around the rider sitting or standing at rest: saddle under the seat, grips in the fists, pedals under the soles.
 * From then on it follows the clip's channels (lean, steering, cranks, tricks), so it is the same vehicle in every clip and stays put when the rider lets go.
 * Space of a vehicle: standing upright, +Z ahead, y = 0 the road.
 */
import { Matrix4, Vector3 } from 'three';
import { evalClip, leaning, type Pose } from './anim';
import { CLIP } from './clips';
import { DECK, RAIL } from './clips-wheels';
import type { Builder } from './geo';
import { v3 } from './geo';
import { mat } from './materials';
import { M, pos, slab, Stage, type At, type Paint, type Sock } from './props-kit';
import { lerp } from './rng';

const PI = Math.PI, D = PI / 180, RUBBER = () => mat('rubber', '#26272a'), METAL = () => mat('brushed', '#a9adb2'), DARK = () => mat('gunmetal'), PAINT = (c: string) => mat('ceramic', c, { wear: 0.25 }), LAMP = (c: string, e = 1.4) => mat('glow', c, { emissive: e });
const rod = (g: Builder, r: number, ...p: Vector3[]) => g.tube(p, () => r, 6);
/** a ring or disc about the X axis: profile = [radius, x] */
const round = (g: Builder, x: number, y: number, z: number, profile: [number, number][], n = 14) => g.at(x, y, z, 0, 0, -PI / 2, () => g.lathe(profile, n));
const tyre = (g: Builder, r: number, w: number, t: number) => round(g, 0, 0, 0, [[r - t, -w * 0.7], [r - t * 0.3, -w], [r, -w * 0.4], [r, w * 0.4], [r - t * 0.3, w], [r - t, w * 0.7], [r - t, -w * 0.7]], 16);
const disc = (g: Builder, r: number, w: number, x = 0, y = 0, z = 0, n = 12) => round(g, x, y, z, [[0, -w], [r, -w], [r, w], [0, w]], n);

/** the clip's rider at rest on an upright vehicle, and where that vehicle is at any moment */
class Ride {
  readonly calm: Stage; readonly s: number; readonly L: number; readonly l: Vector3; readonly r: Vector3; readonly bar: Vector3; /** half the distance between the grips */ readonly half: number;
  constructor(readonly S: Stage, rest: string) { this.calm = new Stage(S.R, { ...CLIP[rest], fn: undefined, tracks: {} }, true); this.s = S.s; this.L = S.L; this.l = this.calm.hand('l', 0); this.r = this.calm.hand('r', 0); this.bar = this.calm.mid(0); this.half = (this.l.x - this.r.x) / 2; }
  /** underside of the rider: not Stage.seat, which would find the feet of someone sitting above them */
  seat() { const p = this.calm.p('pelvis', 0), s = this.s; return this.calm.reach('y', -1, [0], q => q.y > p.y - 0.24 * s && q.z < p.z && q.z > p.z - 0.17 * s && Math.abs(q.x) < 0.14 * s); }
  pose(t: number): Pose { return evalClip(this.S.clip, t); }
  /** metres rolled since the clip began. A loop ends on a whole number of spokes, so its wheels do not jump back */
  turn(t: number, r: number, spokes: number) { const c = this.S.clip, v = (c.speed ?? 0) * this.L * Math.cos((c.dir ?? 0) * D); let a = (v * t) / r; if (c.loop && v) { const full = (v * c.dur) / r, n = Math.max(1, Math.round((full * spokes) / (2 * PI))); a = ((n * 2 * PI) / spokes) * (t / c.dur); } return a + ((this.pose(t).rz ?? 0) * this.L) / r; }
  at = (t: number, k: Sock): Matrix4 => { const p = this.pose(t), L = this.L; return k('root').clone().multiply(leaning(p, L)).multiply(M((p.vx ?? 0) * L, (p.vy ?? 0) * L, (p.vz ?? 0) * L, (p.vyaw ?? 0) * D, -(p.vnose ?? 0) * D, -(p.vroll ?? 0) * D)); };
  /** turned with the handlebar about a column from `top` down to `foot` */
  steered(top: Vector3, foot: Vector3): At { const up = top.clone().sub(foot).normalize(); return (t, k) => this.at(t, k).multiply(new Matrix4().makeTranslation(top.x, top.y, top.z)).multiply(new Matrix4().makeRotationAxis(up, (this.pose(t).steer ?? 0) * D)).multiply(new Matrix4().makeTranslation(-top.x, -top.y, -top.z)); }
  wheel(name: string, base: At, c: Vector3, r: number, spokes: number, build: (m: Paint) => void) { this.S.node(name, (t, k) => { const b = base(t, k); return b && b.clone().multiply(M(c.x, c.y, c.z, 0, this.turn(t, r, spokes))); }, build); }
  busy() { for (const h of ['l', 'r'] as const) if (((this.calm.clip.base[h + '.vs'] ?? 0) && (this.S.clip.base[h + '.vs'] ?? 1))) this.S.hands.add(h); }
  /** grips and the bar between them, bent back a little towards the rider */
  handlebar(m: Paint, stem: Vector3, thick: number, rise = 0) { const { s, l, r } = this, end = (h: Vector3) => v3(h.x + Math.sign(h.x) * 0.055 * s, h.y, h.z - 0.012 * s), inn = (h: Vector3) => v3(h.x - Math.sign(h.x) * 0.06 * s, h.y, h.z + 0.012 * s); m(METAL(), g => { rod(g, thick, inn(l), v3(l.x * 0.35, stem.y + rise, stem.z), v3(r.x * 0.35, stem.y + rise, stem.z), inn(r)); }); m(RUBBER(), g => { for (const h of [l, r]) rod(g, thick * 1.35, inn(h), end(h)); }); m(DARK(), g => { for (const h of [l, r]) rod(g, thick * 0.45, inn(h).add(v3(0, -0.005 * s, 0.01 * s)), v3(h.x, h.y - 0.02 * s, h.z + 0.055 * s), end(h).add(v3(0, -0.02 * s, 0.06 * s))); }); }
}
/** height of the sole under a ball of the foot */
const sole = (R: Ride, s: 'l' | 'r', u = 0, S = R.calm) => { const b = S.p('ball_' + s, u); b.y -= S.R.ankle + S.R.ball.y; return b; };

function bicycle(S: Stage) {
  const R = new Ride(S, 'bike_coast'), { s, L, at, bar } = R, pl = sole(R, 'l'), pr = sole(R, 'r'), C = pl.clone().add(pr).multiplyScalar(0.5).setX(0), arm = Math.hypot(pl.y - pr.y, pl.z - pr.z) / 2, hip = R.calm.p('pelvis', 0), seat = R.seat(), r = 0.395 * L, frame = PAINT('#2f7f86');
  C.y -= 0.012 * s; const drop = Math.max(0.04 * s, bar.y - seat - 0.1 * s), rake = 0.24, top = v3(0, bar.y - drop, bar.z - 0.05 * s + drop * rake), axF = v3(0, r, Math.max(top.z + (top.y - r) * rake + 0.05 * s, C.z + arm + r + 0.13 * S.H * 0.6)), axR = v3(0, r, C.z - r - 0.1 * L), dir = axF.clone().sub(top), low = top.clone().addScaledVector(dir, Math.min(0.42, (top.y - 2 * r - 0.03 * s) / dir.y * -1 || 0.4)), post = v3(0, seat - 0.05 * s, hip.z - 0.03 * s), lug = post.clone().lerp(C, 0.24), t = 0.019 * s;
  if (low.y > top.y - 0.08 * s) low.copy(top).addScaledVector(dir, 0.3); const turn = R.steered(top, axF); R.busy();
  S.node('Bicycle frame', at, m => {
    m(frame, g => { rod(g, t, C, post.clone().lerp(C, 0.12)); rod(g, t * 1.2, C, low); rod(g, t, lug, top.clone().lerp(low, 0.25)); rod(g, t * 1.25, top.clone().lerp(low, -0.05), low); for (const x of [-1, 1]) { const e = v3(x * 0.055 * s, axR.y, axR.z); rod(g, t * 0.65, v3(x * 0.03 * s, C.y, C.z), e); rod(g, t * 0.6, v3(x * 0.02 * s, lug.y, lug.z), e); } });
    m(METAL(), g => { rod(g, t * 0.75, lug, post); rod(g, 0.008 * s, v3(-0.07 * s, axR.y, axR.z), v3(0.07 * s, axR.y, axR.z)); disc(g, 0.035 * s, 0.045 * s, 0, C.y, C.z, 8); });
    m(mat('leather', '#3a2a20'), g => { const w = Math.max(0.075 * s, S.R.b.hipHalf * 0.62); g.at(0, seat - 0.022 * s, hip.z - 0.02 * s, 0, 0, 0, () => g.sphere(1, 9, 5, w, 0.026 * s, 0.12 * s)); rod(g, 0.026 * s, v3(0, seat - 0.026 * s, hip.z + 0.04 * s), v3(0, seat - 0.03 * s, hip.z + 0.19 * s)); });
    m(LAMP('#d8332a'), g => slab(g, -0.02 * s, 0.02 * s, seat - 0.13 * s, seat - 0.09 * s, post.z - 0.06 * s, post.z - 0.03 * s));
  });
  const crank: At = (tt, k) => at(tt, k).multiply(M(C.x, C.y, C.z, 0, (R.pose(tt).crank ?? 0) * 2 * PI));
  S.node('Cranks', crank, m => { m(METAL(), g => { for (const [q, x] of [[1, pl.x], [-1, pr.x]]) { const o = Math.sign(x) * 0.05 * s; rod(g, 0.011 * s, v3(o, 0, 0), v3(o, q * arm, 0)); rod(g, 0.007 * s, v3(o, q * arm, 0), v3(x, q * arm, 0)); } }); m(DARK(), g => round(g, -0.04 * s, 0, 0, [[0.055 * s, -0.004 * s], [0.085 * s, -0.004 * s], [0.085 * s, 0.004 * s], [0.055 * s, 0.004 * s], [0.055 * s, -0.004 * s]], 12)); });
  for (const [q, p] of [[1, pl], [-1, pr]] as const) S.node('Pedal', (tt, k) => { const a = (R.pose(tt).crank ?? 0) * 2 * PI; return at(tt, k).multiply(M(p.x, C.y + q * arm * Math.cos(a), C.z + q * arm * Math.sin(a))); }, m => m(RUBBER(), g => slab(g, -0.045 * s, 0.045 * s, -0.012 * s, 0.012 * s, -0.04 * s, 0.04 * s)));
  S.node('Chain', at, m => m(DARK(), g => { const x = -0.045 * s; rod(g, 0.006 * s, v3(x, C.y + 0.083 * s, C.z), v3(x, axR.y + 0.04 * s, axR.z)); rod(g, 0.006 * s, v3(x, C.y - 0.083 * s, C.z), v3(x, axR.y - 0.04 * s, axR.z)); }));
  S.node('Fork and bars', turn, m => { R.handlebar(m, v3(0, bar.y, bar.z + 0.01 * s), 0.012 * s); m(METAL(), g => rod(g, 0.014 * s, top, v3(0, bar.y, bar.z + 0.01 * s))); m(frame, g => { const w = 0.05 * s; rod(g, t * 0.9, v3(-w, low.y, low.z), v3(w, low.y, low.z)); for (const x of [-1, 1]) rod(g, t * 0.7, v3(x * w, low.y, low.z), v3(x * w, axF.y, axF.z)); }); m(LAMP('#fff3cf'), g => g.at(0, bar.y - 0.07 * s, bar.z + 0.05 * s, 0, 0, 0, () => g.sphere(0.03 * s, 7, 5))); });
  const rim = (m: Paint) => { m(RUBBER(), g => tyre(g, r, 0.02 * s, 0.035 * s)); m(METAL(), g => { round(g, 0, 0, 0, [[r - 0.05 * s, -0.012 * s], [r - 0.034 * s, -0.012 * s], [r - 0.034 * s, 0.012 * s], [r - 0.05 * s, 0.012 * s], [r - 0.05 * s, -0.012 * s]], 16); disc(g, 0.022 * s, 0.035 * s, 0, 0, 0, 7); for (let i = 0; i < 8; i++) { const a = (i / 8) * 2 * PI; rod(g, 0.0035 * s, v3((i % 2 ? 1 : -1) * 0.02 * s, 0, 0), v3(0, Math.cos(a) * (r - 0.045 * s), Math.sin(a) * (r - 0.045 * s))); } }); };
  R.wheel('Rear wheel', at, axR, r, 8, rim); R.wheel('Front wheel', turn, axF, r, 8, rim);
}

/** `low` = moped: step-through frame, shield, small wheels */
function motor(S: Stage, moped: boolean) {
  const R = new Ride(S, moped ? 'moped_ride' : 'moto_ride'), { s, L, at, bar } = R, hip = R.calm.p('pelvis', 0), seat = R.seat(), pl = sole(R, 'l'), r = (moped ? 0.27 : 0.4) * L, w = (moped ? 0.045 : 0.06) * s, foot = pl.y - 0.012 * s, paint = PAINT(moped ? '#8fb8a4' : '#a6332b'), out = Math.abs(pl.x), hw = Math.max(0.12 * s, S.R.b.hipHalf * 0.95);
  const drop = moped ? 0.05 * s : Math.max(0.05 * s, bar.y - seat - 0.2 * s), top = v3(0, bar.y - drop, bar.z - 0.02 * s + (moped ? 0 : drop * 0.3)), toe = R.calm.reach('z', 1, [0], p => p.y < foot + 0.16 * s), axF = v3(0, r, Math.max(top.z + (top.y - r) * (moped ? 0.3 : 0.42), (moped ? toe + 0.1 * s : pl.z + 0.3 * s) + r)), axR = v3(0, r, hip.z - (moped ? 0.32 : 0.62) * L), turn = R.steered(top, axF), leg = Math.min(S.R.b.hipHalf * 0.9, 0.15 * s); R.busy();
  if (moped) S.node('Moped', at, m => {
    m(paint, g => { const z0 = axR.z - 0.16 * s, z1 = pl.z - 0.2 * s, y0 = r * 0.9, y1 = seat - 0.07 * s; /* rear body, floor, shield */ slab(g, -hw * 0.75, hw * 0.75, r * 1.75, y1, z0 + 0.05 * s, z1, 0.03 * s); for (const x of [-1, 1]) g.at(x * hw * 0.72, r * 1.7, (z0 + z1) / 2 + 0.02 * s, 0, 0, 0, () => g.sphere(1, 9, 6, 0.09 * s, 0.17 * s, (z1 - z0) * 0.46)); slab(g, -out - 0.1 * s, out + 0.1 * s, foot - 0.05 * s, foot, z1 - 0.05 * s, toe + 0.02 * s, 0.015 * s); slab(g, -0.05 * s, 0.05 * s, y0 * 0.7, foot - 0.03 * s, axR.z, toe, 0.01 * s);
      const zs = toe + 0.02 * s, wide = Math.max(out + 0.1 * s, 0.2 * s), hi = Math.max(foot + 0.3 * s, top.y - 0.14 * s), lean = Math.min(0.1 * s, zs - top.z); g.grid(6, 5, (u, v) => v3((u - 0.5) * 2 * wide * (1 - 0.35 * v * v), lerp(foot - 0.04 * s, hi, v), zs + 0.03 * s - lean * v + 0.05 * s * (1 - (2 * u - 1) ** 2))); g.grid(6, 5, (u, v) => v3((u - 0.5) * 2 * wide * (1 - 0.35 * v * v), lerp(foot - 0.04 * s, hi, v), zs + 0.015 * s - lean * v + 0.05 * s * (1 - (2 * u - 1) ** 2)), { flip: true }); });
    m(mat('leather', '#5b3524'), g => { slab(g, -hw * 0.8, hw * 0.8, seat - 0.075 * s, seat - 0.004 * s, hip.z - 0.42 * s, hip.z + 0.16 * s, 0.028 * s); });
    m(METAL(), g => { rod(g, 0.022 * s, top, v3(0, r * 2.05, lerp(top.z, axF.z, 0.72))); rod(g, 0.02 * s, v3(-hw * 0.75, r * 0.8, axR.z + 0.12 * s), v3(-hw * 0.85, r * 0.85, axR.z - 0.22 * s)); rod(g, 0.009 * s, v3(0.06 * s, foot - 0.05 * s, axR.z + 0.2 * s), v3(0.12 * s, 0.09 * s, axR.z + 0.1 * s)); }); m(LAMP('#d8332a'), g => g.at(0, r * 2.1, axR.z - 0.13 * s, 0, 0, 0, () => g.sphere(0.035 * s, 7, 5, 1.3, 1, 0.8)));
  });
  else S.node('Motorbike', at, m => {
    const zt = hip.z + 0.16 * s, ze = Math.max(zt + 0.22 * s, top.z - 0.05 * s), yt = Math.max(seat + 0.09 * s, 0), tw = Math.min(hw * 0.9, leg);
    m(paint, g => { g.at(0, (seat + yt) / 2 + 0.005 * s, (zt + ze) / 2, 0.1, 0, 0, () => g.sphere(1, 9, 6, tw, 0.12 * s, (ze - zt) * 0.62)); slab(g, -hw * 0.5, hw * 0.5, seat - 0.1 * s, seat - 0.04 * s, hip.z - 0.6 * L, zt, 0.02 * s); g.at(0, r + 0.02 * s, axR.z, 0, 0, 0, () => g.tube([0.9, 0.55, 0.2, -0.2, -0.6].map(a => v3(0, Math.cos(a) * (r + 0.03 * s), -Math.sin(a + 0.35) * (r + 0.03 * s))), () => w * 1.25, 6, { flat: 0.3 })); });
    m(mat('leather', '#241d1a'), g => { slab(g, -hw * 0.72, hw * 0.72, seat - 0.06 * s, seat - 0.004 * s, hip.z - 0.2 * s, zt + 0.02 * s, 0.022 * s); slab(g, -hw * 0.6, hw * 0.6, seat - 0.045 * s, seat + 0.04 * s, hip.z - 0.62 * L - 0.12 * s, hip.z - 0.19 * s, 0.022 * s); });
    m(DARK(), g => { const y = r * 0.95, z = pl.z + 0.12 * s; slab(g, -0.11 * s, 0.11 * s, y - 0.14 * s, y + 0.06 * s, z - 0.17 * s, z + 0.15 * s, 0.03 * s); g.at(0, y + 0.03 * s, z + 0.02 * s, 0.25, 0, 0, () => g.cyl(0.09 * s, 0.085 * s, Math.max(0.1 * s, seat - y - 0.12 * s), 8)); rod(g, 0.022 * s, v3(0, seat - 0.05 * s, zt), top.clone().lerp(axF, 0.1)); rod(g, 0.022 * s, v3(0, y - 0.1 * s, z + 0.14 * s), top.clone().lerp(axF, 0.22)); for (const x of [-1, 1]) { rod(g, 0.02 * s, v3(x * 0.09 * s, y - 0.06 * s, z - 0.15 * s), v3(x * 0.095 * s, axR.y, axR.z)); rod(g, 0.013 * s, v3(x * 0.09 * s, seat - 0.09 * s, hip.z - 0.12 * s), v3(x * 0.095 * s, axR.y, axR.z)); rod(g, 0.013 * s, v3(x * 0.08 * s, foot - 0.012 * s, pl.z), v3(x * (out + 0.05 * s), foot - 0.012 * s, pl.z)); } });
    m(METAL(), g => { const y = r * 0.95, z = pl.z + 0.12 * s; for (let i = 0; i < 4; i++) g.at(0, y + (0.07 + i * 0.035) * s, z + (0.03 + i * 0.009) * s, 0.25, 0, 0, () => g.cyl(0.115 * s, 0.115 * s, 0.013 * s, 8)); rod(g, 0.024 * s, v3(-0.08 * s, y + 0.15 * s, z + 0.12 * s), v3(-0.13 * s, y - 0.02 * s, z + 0.18 * s), v3(-0.15 * s, y - 0.12 * s, z), v3(-0.15 * s, y - 0.09 * s, axR.z - 0.12 * s)); disc(g, 0.07 * s, 0.012 * s, 0.12 * s, y - 0.04 * s, z, 9); });
    m(LAMP('#d8332a'), g => slab(g, -0.045 * s, 0.045 * s, seat - 0.1 * s, seat - 0.06 * s, hip.z - 0.62 * L - 0.16 * s, hip.z - 0.62 * L - 0.12 * s));
  });
  S.node('Fork and bars', turn, m => { const f = w + 0.028 * s, lampY = moped ? bar.y - 0.02 * s : top.y - 0.03 * s, lampZ = moped ? bar.z + 0.1 * s : top.z + 0.07 * s, head = top.clone().lerp(axF, 0.06); R.handlebar(m, v3(0, bar.y - 0.01 * s, bar.z + 0.03 * s), 0.013 * s);
    m(METAL(), g => { rod(g, 0.018 * s, v3(0, bar.y - 0.01 * s, bar.z + 0.03 * s), head); if (moped) { const c = top.clone().lerp(axF, 0.62); rod(g, 0.022 * s, head, c, v3(f, axF.y, axF.z)); } else for (const x of [-1, 1]) rod(g, 0.021 * s, v3(x * f, head.y, head.z), v3(x * f, axF.y, axF.z)); if (!moped) slab(g, -f - 0.02 * s, f + 0.02 * s, head.y - 0.02 * s, head.y + 0.012 * s, head.z - 0.03 * s, head.z + 0.03 * s); });
    m(paint, g => { g.at(axF.x, axF.y, axF.z, 0, 0, 0, () => g.tube((moped ? [1.5, 1, 0.5, 0, -0.5, -1.1] : [0.9, 0.5, 0.1, -0.3, -0.7]).map(a => v3(0, Math.cos(a) * (r + 0.028 * s), -Math.sin(a) * (r + 0.028 * s))), () => w * (moped ? 1.7 : 1.2), 6, { flat: 0.3 })); if (moped) g.at(0, bar.y - 0.02 * s, bar.z + 0.06 * s, 0, 0, 0, () => g.sphere(1, 8, 6, 0.1 * s, 0.07 * s, 0.08 * s)); });
    m(DARK(), g => g.at(0, lampY, lampZ, PI / 2, 0, 0, () => g.cyl(0.05 * s, 0.075 * s, 0.07 * s, 9))); m(LAMP('#fff3cf'), g => g.at(0, lampY, lampZ + 0.07 * s, 0, 0, 0, () => g.sphere(0.066 * s, 9, 5, 1, 1, 0.3)));
    m(METAL(), g => { if (!moped) return; for (const h of [R.l, R.r]) { const x = h.x * 0.8; rod(g, 0.005 * s, v3(x, h.y, h.z + 0.02 * s), v3(x * 1.15, h.y + 0.17 * s, h.z + 0.02 * s)); disc(g, 0.04 * s, 0.006 * s, 0, 0, 0, 6); } });
  });
  const rim = (m: Paint) => { m(RUBBER(), g => tyre(g, r, w, (moped ? 0.07 : 0.095) * s)); m(METAL(), g => { const q = r - (moped ? 0.075 : 0.1) * s; round(g, 0, 0, 0, [[q - 0.02 * s, -w * 0.62], [q + 0.012 * s, -w * 0.7], [q + 0.012 * s, w * 0.7], [q - 0.02 * s, w * 0.62], [q - 0.02 * s, -w * 0.62]], 14); disc(g, 0.05 * s, w * 0.8, 0, 0, 0, 8); if (moped) disc(g, q, w * 0.25, 0, 0, 0, 12); for (let i = 0; i < 5; i++) { const a = (i / 5) * 2 * PI; rod(g, 0.014 * s, v3(0, Math.cos(a) * 0.03 * s, Math.sin(a) * 0.03 * s), v3(0, Math.cos(a) * q, Math.sin(a) * q)); } }); };
  R.wheel('Rear wheel', at, axR, r, 5, rim); R.wheel('Front wheel', turn, axF, r, 5, rim);
}

/** deck along Z with its upper side at y = 0, trucks and wheels below; returns where the wheels go */
function deck(m: Paint, len: number, w: number, h: number, s: number, color: string, kick = 0.045) {
  const N = 10, pt = (up: number) => (u: number, v: number) => { const z = (v - 0.5) * 2, e = Math.max(0, Math.abs(z) - 0.62) / 0.38, side = w * Math.sqrt(Math.max(0.02, 1 - Math.max(0, (Math.abs(z) - 0.72) / 0.28) ** 2)); return v3((u - 0.5) * 2 * side, up + kick * s * e * e, z * len); }, t = 0.013 * s;
  m(mat('rubber', '#232428'), g => g.grid(2, N, pt(0), { flip: true })); m(mat('ceramic', color, { wear: 0.35 }), g => { g.grid(2, N, pt(-t)); for (const x of [0, 1]) g.grid(1, N, (a, v) => pt(-t * a)(x, v), { flip: x === 0 }); }); const z = len * 0.56, r = h * 0.3;
  m(METAL(), g => { for (const q of [-1, 1]) { slab(g, -0.03 * s, 0.03 * s, -h + r * 1.6, -t, q * z - 0.035 * s, q * z + 0.035 * s); } }); return { z, r, x: w * 0.86, y: -h + r };
}
const rollers = (S: Stage, R: Ride, base: At, at: Vector3[], r: number, w: number, color: string, still = false) => { for (const c of at) S.node('Wheel', (t, k) => { const b = base(t, k); return b && b.clone().multiply(M(c.x, c.y, c.z, 0, still ? 0 : R.turn(t, r, 6))); }, m => { m(mat('ceramic', color), g => disc(g, r, w, 0, 0, 0, 9)); m(DARK(), g => { for (let i = 0; i < 3; i++) g.at(0, 0, 0, (i * PI) / 3, 0, 0, () => g.box(w * 2.2, r * 0.3, r * 1.1, 0)); }); }); };

function skateboard(S: Stage) {
  const R = new Ride(S, 'skate_ride'), { s, L } = R, l = R.calm.p('foot_l', 0), r = R.calm.p('foot_r', 0), carried = S.clip.id === 'skate_carry', half = Math.max(0.4 * s, l.distanceTo(r) / 2 + 0.17 * s), w = Math.max(0.105 * s, 0.062 * S.H), h = DECK * L;
  // the middle of the board is between the feet. Seen from the rider, who is turned to the right, the road runs along +X
  const mid = l.clone().add(r).multiplyScalar(0.5), under = M(mid.z, 0, -mid.x - 0.03 * s).multiply(new Matrix4().makeRotationY(PI / 2));
  const on = (flat: boolean): At => (t, k) => { if (carried) { const p = pos(k('hand_l_socket')); return M(p.x - 0.03 * s, p.y + w * 0.85, p.z, 0, -0.06, -PI / 2); } const q = R.pose(t), p = flat ? { ...q, wtilt: 0 } : q; return k('root').clone().multiply(leaning(p, L)).multiply(M((p.vx ?? 0) * L, (p.vy ?? 0) * L + h, (p.vz ?? 0) * L, (p.vyaw ?? 0) * D)).multiply(under).multiply(M(0, 0, 0, 0, -(p.vnose ?? 0) * D, (p.vroll ?? 0) * D)); };
  // in a bend only the deck tips over on its trucks, the wheels stay flat on the road
  const at = on(false), flat = on(true); if (carried) S.hands.add('l'); let g: ReturnType<typeof deck> | undefined; S.node('Skateboard', at, m => { g = deck(m, half, w, h, s, '#c8862f'); }); S.node('Axles', flat, m => m(METAL(), b => { for (const q of [-1, 1]) { rod(b, g!.r * 0.4, v3(-w * 0.95, g!.y, q * g!.z), v3(w * 0.95, g!.y, q * g!.z)); slab(b, -0.045 * s, 0.045 * s, g!.y - g!.r * 0.5, g!.y + g!.r * 0.9, q * g!.z - 0.022 * s, q * g!.z + 0.022 * s); } }));
  rollers(S, R, flat, [-1, 1].flatMap(x => [-1, 1].map(z => v3(x * g!.x, g!.y, z * g!.z))), g!.r, 0.02 * s, '#ece3cf', carried); if (S.clip.id === 'skate_grind') rail(S);
}
/** a handrail under whatever slides along it */
function rail(S: Stage) { const s = S.s, y = RAIL * S.L, len = 3.2 * s; S.node('Rail', M(), m => m(METAL(), g => { rod(g, 0.026 * s, v3(0, y, -len), v3(0, y, len)); for (const z of [-0.9, -0.3, 0.3, 0.9]) rod(g, 0.02 * s, v3(0, 0, z * len), v3(0, y, z * len)); })); }

function kickScooter(S: Stage) {
  const R = new Ride(S, 'scoot_ride'), { s, L, at, bar } = R, r = 0.062 * s, h = 0.1 * L, a = R.calm.p('ball_l', 0), b = R.calm.p('foot_r', 0), z1 = a.z + 0.1 * s, z0 = b.z - 0.06 * s, top = bar.clone().setX(0), axF = v3(0, r, Math.max(z1 + 0.13 * s, top.z + 0.1 * s)), axR = v3(0, r, z0 - 0.09 * s), turn = R.steered(top, axF), w = Math.max(0.065 * s, 0.04 * S.H); R.busy();
  const col = (y: number) => top.clone().lerp(axF, (top.y - y) / (top.y - axF.y)), neck = col(h + 0.12 * s);
  /** the deck swings about the column in a tailwhip */
  const body: At = (t, k) => { const q = (R.pose(t).whip ?? 0) * D, m = at(t, k); return q ? m.multiply(M(neck.x, 0, neck.z)).multiply(new Matrix4().makeRotationY(q)).multiply(M(-neck.x, 0, -neck.z)) : m; };
  S.node('Scooter deck', body, m => { m(PAINT('#3b4a9c'), g => { slab(g, -w, w, h - 0.026 * s, h - 0.003 * s, z0, z1, 0.008 * s); rod(g, 0.02 * s, v3(0, h - 0.015 * s, z1 - 0.02 * s), neck); for (const x of [-1, 1]) rod(g, 0.01 * s, v3(x * 0.03 * s, h - 0.018 * s, z0 + 0.02 * s), v3(x * 0.03 * s, axR.y, axR.z)); }); m(RUBBER(), g => slab(g, -w * 0.88, w * 0.88, h - 0.004 * s, h, z0 + 0.03 * s, z1 - 0.02 * s, 0)); m(METAL(), g => g.at(0, axR.y, axR.z, 0, 0, 0, () => g.tube([-0.5, 0, 0.5, 1].map(q => v3(0, Math.cos(q) * (r + 0.014 * s), -Math.sin(q) * (r + 0.014 * s))), () => 0.024 * s, 6, { flat: 0.25 }))); });
  S.node('Scooter bars', turn, m => { m(METAL(), g => { rod(g, 0.016 * s, top, col(r * 2 + 0.03 * s)); for (const x of [-1, 1]) rod(g, 0.01 * s, col(r * 2 + 0.03 * s).setX(x * 0.026 * s), v3(x * 0.026 * s, axF.y, axF.z)); rod(g, 0.013 * s, v3(R.l.x - 0.05 * s, bar.y, bar.z), v3(R.r.x + 0.05 * s, bar.y, bar.z)); }); m(RUBBER(), g => { for (const x of [R.l, R.r]) rod(g, 0.017 * s, v3(x.x - Math.sign(x.x) * 0.055 * s, x.y, x.z), v3(x.x + Math.sign(x.x) * 0.055 * s, x.y, x.z)); }); });
  rollers(S, R, turn, [axF], r, 0.014 * s, '#d9743a'); rollers(S, R, body, [axR], r, 0.014 * s, '#d9743a');
}

/** a frame with four wheels under each shoe, carried by the foot, and a cuff above the ankle, carried by the shin */
function blades(S: Stage) {
  const R = new Ride(S, 'blade_idle'), { s } = R, B = S.R.b, h = 0.11 * S.L, r = h * 0.4, low = S.R.ankle;
  for (const e of ['l', 'r'] as const) { const i = S.R.I['foot_' + e], ball = S.R.ball.z, z0 = -low * 0.75 - 0.01 * s, z1 = ball + 0.07 * S.H * 0.6; // the foot as it stands flat on the ground, so the skate can be drawn upright and then hung on the bone
    const flat = new Matrix4().makeRotationFromQuaternion(B.bones[i].q.clone().multiply(B.bones[i].rNat)).invert(), at: At = (_t, k) => k('foot_' + e).clone().multiply(flat);
    S.node('Skate', at, m => { m(PAINT('#e2e4e6'), g => { slab(g, -0.036 * s, 0.036 * s, -low - 0.022 * s, -low + 0.004 * s, z0, z1, 0.008 * s); }); m(DARK(), g => { for (const x of [-1, 1]) slab(g, x * 0.018 * s, x * 0.024 * s, -low - h + r * 0.8, -low - 0.01 * s, z0 + 0.03 * s, z1 - 0.03 * s, 0); }); });
    const shin = B.bones[S.R.I['calf_' + e]], bind = new Matrix4().compose(shin.bindPos, shin.bindRot, v3(1, 1, 1)).invert().multiply(new Matrix4().makeTranslation(B.bones[i].bindPos));
    S.node('Cuff', (_t, k) => k('calf_' + e).clone().multiply(bind), m => { const [c0, c1] = cuff(S, e), y = 0.03 * s, edge = 0.007 * s; m(PAINT('#3a6f9e'), g => { g.at(c0.x, y, c0.z, 0, 0, 0, () => g.lathe([[c0.r, 0], [c0.r + edge, 0.01 * s], [c1.r + edge, 0.09 * s], [c1.r, 0.1 * s]], 9, 1, c0.deep)); }); m(METAL(), g => { const r = Math.max(c0.r, c1.r) * c0.deep; slab(g, c0.x - c0.r * 0.3, c0.x + c0.r * 0.3, y + 0.04 * s, y + 0.065 * s, c0.z + r - 0.004 * s, c0.z + r + 0.014 * s); }); });
    rollers(S, R, at, [0, 1, 2, 3].map(q => v3(0, -low - h + r, lerp(z0 + r * 0.9, z1 - r * 0.9, q / 3))), r, 0.012 * s, '#f0c33c'); }
  if (S.clip.id === 'blade_grind') rail(S);
}
/** the leg at the lower and the upper edge of the cuff, seen from the ankle: middle, half its width with a little room, and how much deeper than wide it is */
function cuff(S: Stage, e: 'l' | 'r') {
  const a = S.R.b.bones[S.R.I['foot_' + e]].bindPos, b = S.R.b, n = b.human.bodyVerts, side = Math.sign(a.x);
  return [0.05, 0.11].map(up => { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < n; i++) { const x = b.pos[i * 3], y = b.pos[i * 3 + 1] - a.y, z = b.pos[i * 3 + 2] - a.z; if (x * side < 0 || Math.abs(y - up * S.s) > 0.035 * S.s) continue; x0 = Math.min(x0, x - a.x); x1 = Math.max(x1, x - a.x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    if (!(x1 > x0)) return { x: 0, z: 0, r: 0.06 * S.s, deep: 1.1 }; const r = (x1 - x0) / 2; return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, r: r + 0.014 * S.s, deep: Math.min(1.5, Math.max(1, (z1 - z0) / 2 / r)) }; });
}

export function wheelProps(on: (ids: string, f: (S: Stage) => void) => void, rev: (id: string, of: string) => void) {
  const ids = (p: string) => Object.keys(CLIP).filter(k => k.startsWith(p) && CLIP[k].cat === 'Bikes & skates' && !k.endsWith('_dismount')) /* the group matters: scoot_back is a crawl */.join(' ');
  on(ids('bike_'), bicycle); on(ids('moto_'), S => motor(S, false)); on(ids('moped_'), S => motor(S, true)); on(ids('skate_'), skateboard); on(ids('scoot_'), kickScooter); on(ids('blade_'), blades);
  for (const k of ['bike', 'moto', 'moped']) rev(k + '_dismount', k + '_mount');
}

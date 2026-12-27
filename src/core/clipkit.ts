/** Building blocks of the animation library: base poses, walk cycles and helpers. Poses are written in the channel vocabulary documented in anim.ts; nothing here knows about bones or body sizes. */
import { keys, mirror, P, SHOULDERED, type Clip, type ClipFn, type Pose, sampleTrack } from './anim';
import { lerp, smooth } from './rng';

export const CLIPS: Clip[] = [];
export const CLIP: Record<string, Clip> = {};
export type K = [number, Pose][];
export interface Extra { needs?: string; speed?: number; dir?: number; rise?: number }
/** a hand sent somewhere stays there until the last key of a one-off move instead of drifting back from the moment it arrives */
const HOLD = /\.(ik|ho|rs|vs|os|fk)$/;
function holdOn(ks: K): K { const mid = ks.filter(k => k[0] > 0 && k[0] < 1); if (mid.length < 2) return ks; const v: Pose = {}; for (const [, p] of mid) for (const [k, x] of Object.entries(P(p))) if (HOLD.test(k)) v[k] = x; const last = mid[mid.length - 1]; return ks.map(k => (k === last ? [k[0], { ...v, ...P(k[1]) }] : k)); }
export const add = (id: string, label: string, cat: string, tags: string, dur: number, loop: boolean, base: Pose, ks: K = [], fn?: ClipFn | null, x: Extra = {}) => { if (!loop) ks = holdOn(ks); const b = P(base), c: Clip = { id, label, cat, tags, dur, loop, base: b, tracks: keys(b, ks, loop), fn: fn ?? undefined, ...x }; CLIPS.push(c); CLIP[id] = c; return c; };
export const sin = (x: number) => Math.sin(x * Math.PI * 2), cos = (x: number) => Math.cos(x * Math.PI * 2), inc = (p: Pose, k: string, v: number) => { p[k] = (p[k] ?? 0) + v; };
/** every living thing breathes */
export const breathe = (n = 1, amt = 1): ClipFn => (p, _t, u) => { const s = sin(u * n) * amt; inc(p, 'sp', -s * 1.1); inc(p, 'l.sh', s * 1.3); inc(p, 'r.sh', s * 1.3); inc(p, 'np', s * 0.8); inc(p, 'l.aa', s * 0.8); inc(p, 'r.aa', s * 0.8); };
export const both = (...f: ClipFn[]): ClipFn => (p, t, u) => f.forEach(g => g(p, t, u));
export const sway = (n = 1, a = 1): ClipFn => (p, _t, u) => { inc(p, 'hx', sin(u * n) * 0.012 * a); inc(p, 'hr', sin(u * n) * 0.9 * a); inc(p, 'sr', -sin(u * n) * 1.2 * a); };

// ---- base poses -----------------------------------------------------------------------------
export const STAND: Pose = { 'b.fx': 0.02, 'b.fyaw': 9, hy: -0.004, 'b.el': 14, 'b.af': 3, 'b.at': 8, 'b.wf': 6, 'b.c': 0.24, 'l.fz': 0.03, 'r.fz': -0.03 };
export const RELAX: Pose = P(STAND, { hx: -0.035, hr: 3, sr: -5, 'l.kn': 8, 'l.fz': 0.09, 'l.fx': 0.05, 'l.fyaw': 20, hy: -0.012 });
export const READY: Pose = P(STAND, { hy: -0.075, hyaw: -22, syaw: -8, nyaw: 22, sp: 8, 'l.fz': 0.2, 'r.fz': -0.24, 'l.fyaw': 2, 'r.fyaw': 42, 'b.fx': 0.05, 'r.fp': 8, hl: 0.95 });
export const FISTS: Pose = P(READY, { 'b.c': 1, 'l.ik': 1, 'l.x': 0.2, 'l.y': -0.06, 'l.z': 0.55, 'l.ho': 1, 'l.br': 30, 'l.bp': -35, 'l.os': 1, 'l.eh': 12, 'r.ik': 1, 'r.x': 0.16, 'r.y': -0.1, 'r.z': 0.34, 'r.ho': 1, 'r.br': 25, 'r.bp': -40, 'r.os': 1, 'r.eh': 16, 'b.sh': 5, sp: 12, 'b.hs': 1, 'b.cl': 1 });
export const SWORD: Pose = P(READY, { 'r.ik': 1, 'r.x': 0.34, 'r.y': -0.42, 'r.z': 0.46, 'r.ho': 1, 'r.bp': 38, 'r.by': -12, 'r.eh': 20, 'r.c': 0.9, 'l.ik': 1, 'l.x': 0.38, 'l.y': -0.4, 'l.z': 0.42, 'l.eh': 30, 'l.c': 0.45, 'l.fo': 20, 'b.hs': 1 });
export const SHIELDED: Pose = P(SWORD, { 'l.x': 0.18, 'l.y': -0.3, 'l.z': 0.42, 'l.eh': 42, 'l.c': 0.95, 'l.fo': -45, syaw: 6 });
export const GREAT: Pose = P(READY, { 'r.ik': 1, 'r.x': 0.1, 'r.y': -0.5, 'r.z': 0.5, 'r.ho': 1, 'r.bp': 34, 'r.by': -8, 'r.eh': 22, 'r.c': 0.92, 'l.ik': 1, 'l.wpn': 1, 'l.gy': -0.13, 'l.c': 0.92, 'l.eh': 22, 'b.hs': 1 });
export const POLE: Pose = P(READY, { 'r.ik': 1, 'r.x': 0.32, 'r.y': -0.62, 'r.z': 0.14, 'r.ho': 1, 'r.bp': 76, 'r.by': -14, 'r.eh': 28, 'r.c': 0.92, 'l.ik': 1, 'l.wpn': 1, 'l.gy': 0.46, 'l.br': 0, 'l.bp': 0, 'l.c': 0.92, 'l.eh': 18, 'b.hs': 1 });
export const LONGGUN: Pose = { 'r.ik': 1, 'r.ho': 1, 'r.c': 0.9, 'r.ix': -0.5, 'r.eh': 34, 'l.ik': 1, 'l.wpn': 1, 'l.gz': 0.36, 'l.gy': 0.035, 'l.gx': 0.012, 'l.br': -62, 'l.c': 0.62, 'l.eh': 12 };
export const LOWREADY: Pose = P(STAND, LONGGUN, { 'r.x': 0.2, 'r.y': -0.6, 'r.z': 0.26, 'r.bp': 34, 'r.by': -34, 'r.eh': 60, 'l.fz': 0.1, 'r.fz': -0.1, hy: -0.02, syaw: -10, nyaw: 4 });
export const AIM: Pose = P(READY, LONGGUN, { hy: -0.06, 'r.stock': 1, 'r.x': SHOULDERED[0], 'r.y': SHOULDERED[1], 'r.z': SHOULDERED[2], 'r.bp': 0, 'r.by': 0, 'r.eh': 34, hyaw: -20, syaw: -12, nyaw: 14, np: 10, nr: -11, sp: 9, 'l.eh': 16, 'l.gz': 0.32 });
export const PISTOL: Pose = P(READY, { hyaw: -8, syaw: -2, nyaw: 6, sp: 7, np: 3, 'r.ik': 1, 'r.x': 0.03, 'r.y': -0.05, 'r.z': 0.8, 'r.ho': 1, 'r.eh': 30, 'r.c': 0.9, 'r.ix': -0.45, 'l.ik': 1, 'l.wpn': 1, 'l.gy': -0.02, 'l.gx': 0.035, 'l.gz': 0.012, 'l.c': 0.75, 'l.eh': 30, 'l.by': -18 });
export const BOW: Pose = P(READY, { hyaw: -52, syaw: -26, nyaw: 62, 'l.fz': 0.2, 'r.fz': -0.2, 'r.fyaw': 70, sp: 2, hy: -0.04, 'r.fp': 0, 'l.ik': 1, 'l.x': 0.98, 'l.y': 0.0, 'l.z': 0.28, 'l.ho': 1, 'l.bp': 0, 'l.c': 0.9, 'l.eh': 50, 'r.ik': 1, 'r.ho': 1, 'r.br': 0, 'r.by': 0, 'r.c': 0.7, 'r.eh': 80, 'r.x': -0.18, 'r.y': 0.03, 'r.z': 0.3 });
export const CROUCH: Pose = P(STAND, { hy: -0.42, hp: 14, sp: 22, 'l.fz': 0.2, 'r.fz': -0.2, 'r.fp': 28, 'b.fx': 0.06, 'b.el': 55, 'b.af': 12, 'b.kn': 8, hl: 0.95 });
export const CHAIR: Pose = P(STAND, { hc: 1, hy: -0.5, 'b.fz': 0.5, 'b.fx': 0.04, hz: 0, 'b.ik': 1, 'b.x': 0.3, 'b.y': -0.78, 'b.z': 0.46, 'b.fo': 60, 'b.eh': 28, 'b.c': 0.2, sp: 3 });
export const FLOOR: Pose = P(STAND, { hg: 1, 'b.fz': 0.72, 'b.fx': 0.06, 'b.kn': 12, hp: -10, sp: 24, 'b.ik': 1, 'b.x': 0.42, 'b.y': -0.46, 'b.z': 0.62, 'b.eh': 38, 'b.c': 0.3 });
export const CROSS: Pose = P(STAND, { hg: 1, hp: -4, sp: 12, 'b.fk': 0, 'b.fx': -0.34, 'b.fz': 0.36, 'l.fy': 0.05, 'r.fy': 0.0, 'b.kn': 74, 'b.fyaw': -58, 'b.fp': 14, 'b.fr': 38, 'b.ik': 1, 'b.x': 0.5, 'b.y': -0.72, 'b.z': 0.4, 'b.eh': 36, 'b.fo': 40, 'b.c': 0.25 });
export const KNEEL: Pose = P(STAND, { hy: -0.47, 'l.fz': 0.42, 'r.fk': 1, 'r.lf': -4, 'r.kb': 86, 'r.fp': -38, 'r.toe': 50, 'l.fx': 0.05, hx: 0.02, sp: 4 });
export const SUPINE: Pose = { hp: -90, gnd: 1, hy: -0.5, hl: 0, 'b.fk': 1, 'b.la': 6, 'b.lt': 16, 'b.fp': 34, 'b.kb': 4, 'b.aa': 24, 'b.el': 16, 'b.at': -30, 'b.c': 0.28 };
export const PRONE: Pose = { hp: 90, gnd: 1, hy: -0.5, hl: 0, 'b.fk': 1, 'b.la': 9, 'b.lt': 22, 'b.fp': 62, 'b.kb': 3, 'b.c': 0.2, np: -30 };
export const SIDE: Pose = { hr: -90, gnd: 1, hy: -0.5, hl: 0, 'l.fk': 1, 'r.fk': 1, 'l.lf': 62, 'l.kb': 86, 'r.lf': 34, 'r.kb': 58, 'b.fp': 18, sp: 18, 'r.ik': 1, 'r.x': 0.02, 'r.y': 0.12, 'r.z': 0.34, 'l.ik': 1, 'l.x': 0.05, 'l.y': -0.22, 'l.z': 0.42, 'b.c': 0.4, nr: 8, np: 12 };
export const FOURS: Pose = P(STAND, { hp: 78, sp: 10, hy: -0.52, hz: -0.06, hl: 0, np: -58, 'b.fk': 1, 'b.lf': 78, 'b.kb': 86, 'b.fp': 74, 'b.la': 4, 'b.ik': 1, 'b.rs': 1, 'b.x': 0.3, 'b.y': 0.075, 'b.z': 0.92, 'b.ho': 1, 'b.br': 90, 'b.by': 8, 'b.c': 0, 'b.eh': 20 });
export const AIR: Pose = P(STAND, { 'b.fk': 1, 'b.lf': 26, 'b.kb': 44, 'b.fp': 26, 'b.aa': 46, 'b.af': 18, 'b.el': 38, sp: 6 });
/** share of `fell_tree` at which the axe meets the trunk: the clip and its tree both go by it */
export const FELL_HIT = 0.52;
export const SWIM: Pose = { hp: 84, hy: -0.06, hl: 0, np: -34, 'b.fk': 1, 'b.fp': 58, 'b.c': 0.05, 'b.kb': 8, 'b.la': 3 };

// ---- locomotion -----------------------------------------------------------------------------
export interface Gait { S: number; duty: number; lift: number; bounce: number; lean?: number; arm: number; el: number; elA?: number; strike?: number; push?: number; yaw?: number; twist?: number; roll?: number; crouch?: number; width?: number; dir?: number; armBase?: number; run?: boolean; limp?: number; free?: boolean; toeOut?: number; aa?: number; high?: number;
  /** how much more of the stance lies behind the hips than in front, as a share of S: this is what pushes the body forward */ back?: number;
  /** forward swing as [share of swing, thigh forward, knee bent] in degrees; without it the foot takes a plain low arc */ sw?: Swing }
export type Swing = [number, number, number][];
export const sample = (sw: Swing, k: number, c: 1 | 2) => sampleTrack({ t: sw.map(q => q[0]), v: sw.map(q => q[c]) }, k, false);
/** one full stride, both feet. S = distance covered by a planted foot, in leg lengths */
export const gait = (g: Gait): ClipFn => (p, _t, u) => {
  const a = ((g.dir ?? 0) * Math.PI) / 180, bk = Math.cos(a) < -0.3 ? -1 : 1, fwd = Math.abs(Math.cos(a));
  for (const s of ['l', 'r'] as const) { let f = (u + (s === 'r' ? 0.5 : 0)) % 1; const lame = g.limp && s === 'r' ? g.limp : 0, duty = g.duty - lame * 0.16, S = g.S, bias = bk > 0 ? S * (g.back ?? 0.12) * fwd : 0, F = S / 2 - bias, Bk = -S / 2 - bias; let along: number, y = 0, fp = 0, free = 0;
    if (f < duty) { const k = f / duty; along = lerp(F, Bk, k); fp = -(g.strike ?? 0) * (1 - smooth(0, 0.18, k)) + (g.push ?? 0) * smooth(0.58, 1, k) ** 1.4; }
    else { const k = (f - duty) / (1 - duty), e = k * k * (3 - 2 * k); along = lerp(Bk, F, lerp(k, e, 0.75)); y = g.lift * Math.sin(Math.PI * k ** 0.8) * (1 - 0.6 * lame) + (g.high ?? 0) * Math.sin(Math.PI * k) ** 2; fp = lerp((g.push ?? 0) * (1 + (g.run ? 0.55 : 0.12) * Math.sin(Math.PI * Math.min(1, k * 1.6))), -(g.strike ?? 0), smooth(0.05, 0.92, k));
      if (g.sw) { // leave and meet the ground at the speed it moves, in between follow the joint angles of a real stride
        const v = (S / duty) * (1 - duty), ease = (d: number, D: number) => (d < D ? d - (d * d) / (2 * D) : D / 2), out = smooth(0, 0.3, k), into = 1 - smooth(0.78, 1, k), th = sample(g.sw, k, 1) * RAD, sh = th - sample(g.sw, k, 2) * RAD, ground = k < 0.5 ? Bk - v * ease(k, 0.14 / v) : F + v * ease(1 - k, 0.12 / v);
        free = out * into; along = lerp(ground, 0.5 * (Math.sin(th) + Math.sin(sh)), free); y = Math.max(0, 1 - (g.crouch ?? 0) - 0.5 * (Math.cos(th) + Math.cos(sh))) * free; } }
    p[s + '.off'] = f < duty ? 1 - smooth(0, 0.25, f / duty) + smooth(0.45, 0.8, f / duty) : 1;
    if (bk < 0) fp = f < duty ? (g.push ?? 0) * (1 - smooth(0, 0.4, f / duty)) * 0.8 : lerp(0, (g.push ?? 0) * 0.8, smooth(0, 1, (f - duty) / (1 - duty)));
    const sg = s === 'l' ? 1 : -1; p[s + '.fz'] = along * Math.cos(a); p[s + '.fa'] = free; p[s + '.fx'] = (g.width ?? 0) + along * Math.sin(a) * sg; p[s + '.fy'] = y; p[s + '.fp'] = fp * lerp(0.35, 1, fwd); p[s + '.fyaw'] = g.toeOut ?? 5;
    if (!g.free) { const c = cos(f + (g.run ? 0.02 : -0.03)) * bk; p[s + '.af'] = (g.armBase ?? 0) - g.arm * c * fwd; p[s + '.el'] = g.el - (g.elA ?? g.el * 0.5) * c * fwd; p[s + '.at'] = 12; p[s + '.aa'] = g.aa ?? 5; p[s + '.sf'] = -c * 5 * fwd; p[s + '.ax'] = g.run ? Math.max(0, -c) * 4 : 0; } }
  const c = cos(u) * bk * fwd, mid = g.duty / 2, sg = g.run ? -1 : 1; p.hy = -(g.crouch ?? 0) - g.bounce + sg * g.bounce * cos(2 * (u - mid)); p.hyaw = -(g.yaw ?? 5) * c; p.syaw = ((g.yaw ?? 5) + (g.twist ?? 6)) * c; p.hx = (g.run ? 0.012 : 0.028) * cos(u - mid); p.hr = -(g.roll ?? 3) * cos(u - mid + 0.06); p.sr = (g.roll ?? 3) * 1.25 * cos(u - mid + 0.06); p.sp = (g.lean ?? 3) + (g.run ? 1.5 : 0.8) * cos(2 * (u - mid)); p.hp = (g.lean ?? 3) * 0.35; p.np = -(g.lean ?? 3) * 0.35; p.nyaw = -p.syaw * 0.25;
  if (g.limp) { const d = smooth(0.5, 0.62, u) * (1 - smooth(0.8, 0.95, u)) * g.limp; p.hy -= 0.05 * d; p.sr += -9 * d; p.sp += 7 * d; }
};
export const go = (id: string, label: string, tags: string, dur: number, g: Gait, base: Pose = STAND, extra?: ClipFn, cat = 'Locomotion') => add(id, label, cat, tags, dur, true, base, [], extra ? both(gait(g), extra) : gait(g), { speed: g.S / (g.duty * dur), dir: g.dir });

export const RAD = Math.PI / 180;
export const WALK_SW: Swing = [[0, -8, 36], [0.3, 10, 60], [0.6, 26, 42], [0.85, 29, 8], [1, 25, 4]];
export const JOG_SW: Swing = [[0, -20, 18], [0.25, -8, 72], [0.5, 18, 88], [0.75, 38, 58], [0.92, 32, 24], [1, 24, 16]];
export const RUN_SW: Swing = [[0, -26, 14], [0.25, -10, 88], [0.5, 24, 108], [0.74, 50, 78], [0.92, 40, 32], [1, 28, 18]];
export const SPRINT_SW: Swing = [[0, -30, 12], [0.24, -8, 104], [0.5, 36, 122], [0.73, 66, 88], [0.92, 46, 34], [1, 30, 18]];
export const WALK: Gait = { S: 0.72, duty: 0.6, lift: 0.075, bounce: 0.017, lean: 3, arm: 24, el: 20, strike: 20, push: 34, yaw: 6, twist: 7 };
export const RUN: Gait = { S: 0.98, back: 0.2, sw: RUN_SW, duty: 0.34, lift: 0.26, bounce: 0.03, lean: 11, arm: 42, el: 86, elA: 14, strike: 8, push: 44, yaw: 8, twist: 11, crouch: 0.03, run: true, armBase: 6 };

// ---- shortcuts ------------------------------------------------------------------------------
const rest = (k: string) => (k === 'hl' ? 0.75 : k === 'ta' ? 1 : k.endsWith('.c') ? 0.2 : 0), ROOT = /^r(x|y|z|yaw)$/;
const used = (ks: K) => new Set(ks.flatMap(([, p]) => Object.keys(P(p))));
/** a move that starts and ends in `base`: every channel holds its last value until the last key, then finds its own way home (distance covered stays) */
export const act = (id: string, label: string, cat: string, tags: string, dur: number, base: Pose, ks: K, fn?: ClipFn | null, x: Extra = {}) => { const b = P(base), home: Pose = {}; for (const k of used(ks)) if (!ROOT.test(k)) home[k] = b[k] ?? rest(k); const mid = ks.filter(k => k[0] < 1), hold: Pose = {}; for (const [, q] of mid) Object.assign(hold, P(q)); if (mid.length) mid[mid.length - 1] = [mid[mid.length - 1][0], hold]; return add(id, label, cat, tags, dur, false, base, [...mid, [1, { ...home, ...P(...ks.filter(k => k[0] >= 1).map(k => k[1])) }]], fn, x); };
/** a move from one pose to another */
export const trans = (id: string, label: string, cat: string, tags: string, dur: number, from: Pose, ks: K, to: Pose, fn?: ClipFn | null, x: Extra = {}) => { const a = P(from), b = P(to), start: Pose = {}, end: Pose = {}; for (const k of new Set([...Object.keys(a), ...Object.keys(b), ...used(ks)])) { start[k] = a[k] ?? rest(k); if (!ROOT.test(k) || k in b) end[k] = b[k] ?? rest(k); } return add(id, label, cat, tags, dur, false, from, [[0, start], ...ks, [1, end]], fn, x); };
export const loop = (id: string, label: string, cat: string, tags: string, dur: number, base: Pose, ks: K = [], fn?: ClipFn | null, x: Extra = {}) => add(id, label, cat, tags, dur, true, base, ks, fn, x);
const put = (c: Clip) => { CLIPS.push(c); CLIP[c.id] = c; return c; };
/** left-handed twin of any clip */
export function mirrored(c: Clip): Clip { return { ...c, id: c.id + '_m', label: c.label + ' (mirrored)', base: mirror(c.base), dir: c.dir === undefined ? undefined : -c.dir, tracks: Object.fromEntries(Object.entries(c.tracks).map(([k, t]) => { const n = Object.keys(mirror({ [k]: 1 }))[0], s = mirror({ [k]: 1 })[n]; return [n, { t: t.t, v: t.v.map(x => x * s) }]; })), fn: c.fn ? (p, t, u) => { const q = mirror(p); c.fn!(q, t, u); const m = mirror(q); for (const k in m) p[k] = m[k]; } : undefined }; }
/** same move to the other side, as a library entry */
export const twin = (id: string, label: string, src: string) => put({ ...mirrored(CLIP[src]), id, label });
/** same move to the other side from the same stance: only what the move changes is mirrored (keyed clips only) */
export const other = (id: string, label: string, src: string) => { const c = CLIP[src], T: Clip['tracks'] = {}; for (const [k, q] of Object.entries(c.tracks)) { const m = Object.keys(mirror({ [k]: 1 }))[0], sg = mirror({ [k]: 1 })[m], from = c.base[k] ?? rest(k), to = c.base[m] ?? rest(m); T[m] = { t: q.t, v: q.v.map(x => to + sg * (x - from)) }; } return put({ ...c, id, label, tracks: T, dir: c.dir === undefined ? undefined : -c.dir }); };
/** same move played backwards: closing what was opened, climbing down what was climbed */
export const undo = (id: string, label: string, src: string, tags = CLIP[src].tags) => { const c = CLIP[src]; return put({ ...c, id, label, tags, rise: c.rise && -c.rise, tracks: Object.fromEntries(Object.entries(c.tracks).map(([k, q]) => [k, { t: q.t.map(t => 1 - t).reverse(), v: [...q.v].reverse() }])), fn: c.fn ? (p, t, u) => c.fn!(p, c.dur - t, 1 - u) : undefined }); };
/** only the arm channels of a pose, to lay over a walk */
export const arms = (q: Pose): Pose => Object.fromEntries(Object.entries(P(q)).filter(([k]) => /^[lr]\.(af|aa|ax|at|el|fo|wf|wd|sh|sf|ik|x|y|z|cl|on|ls|vs|ho|bp|by|br|os|hs|wpn|stock|g.|c|ix|th|eh)$/.test(k)));
/** a walk whose arms are held in a pose */
export const goWith = (id: string, label: string, cat: string, tags: string, dur: number, g: Gait, hold: Pose, extra?: ClipFn, needs?: string) => { const c = go(id, label, tags, dur, { ...g, free: true }, P(STAND, arms(hold)), extra, cat); if (needs) c.needs = needs; return c; };
/** kneeling on both knees; sitting back on the heels */
export const KNEES: Pose = P(STAND, { hy: -0.47, 'b.fk': 1, 'b.lf': -4, 'b.kb': 86, 'b.fp': -38, 'b.toe': 50, 'b.la': 5 });
export const HEELS: Pose = P(STAND, { hy: -0.635, 'b.fk': 1, 'b.lf': 48, 'b.kb': 138, 'b.fp': 56, 'b.la': 9 });
/** recoil of a two-handed weapon at the given seconds */
export const kick = (at: number[], k: number, s = 1): ClipFn => (p, t) => { for (const a of at) { const d = t - a; if (d < 0) continue; const e = Math.exp(-d * 17) * Math.min(1, d * 90) * k; inc(p, 'r.z', -0.07 * e * s); inc(p, 'r.bp', -7 * e); inc(p, 'sp', -2.6 * e); inc(p, 'r.y', 0.014 * e); inc(p, 'np', -1.2 * e); } };

/**
 * Tweaks: small changes a person lays over a finished clip. The clip itself is never touched; an own animation is the name of the
 * original plus a list of layers, and is put together again every time it is needed.
 *
 * A layer holds for the whole clip, or for a moment: full at `at`, fading out over `reach` on both sides. Layers add up.
 * Its values are channels like those of anim.ts, with a + in front. The solver applies them last, after everything the clip asks for:
 *   +hand_l.x y z   metres / arm length, along the chest (x to the left, y up, z ahead), so a turning body takes the change along
 *   +foot_l.x y z   metres / leg length, along the character
 *   +hips.x y z     metres / leg length; feet that stand stay where they are
 *   +chest.x y z +head.x y z   metres / leg length, along the character: the spine leans, or the neck bends, until chest or head are there
 *   +shoulder_l.x y z   metres / arm length, along the chest: the collarbone turns and takes the arm along
 *   +hand_l +foot_l +hips +chest +head  .rx ry rz   a turn, in degrees around an axis of the part itself
 *   +elbow_l.a +knee_l.a   degrees the joint swings outwards around the line from its root to its hand or foot
 *   +fingers_l.c i t s   the three outer fingers, the index finger and the thumb: -1 opens them, 1 closes them; s spreads them
 * All of it is relative to the body, so an own animation fits other characters as well as the original does.
 */
import type { Clip, Pose } from './anim';
import { CLIP, CLIPS } from './clipkit';
import { smooth } from './rng';

export type Handle = 'hips' | 'chest' | 'head' | 'shoulder_l' | 'shoulder_r' | 'hand_l' | 'hand_r' | 'foot_l' | 'foot_r' | 'elbow_l' | 'elbow_r' | 'knee_l' | 'knee_r' | 'fingers_l' | 'fingers_r';
/** what a handle can do, and the part of the body it is about */
export const HANDLES: Record<Handle, { label: string; bone: string; move?: boolean; turn?: boolean; pole?: boolean; /** has no dot on the body */ curl?: boolean }> = {
  head: { label: 'Head', bone: 'head', move: true, turn: true }, chest: { label: 'Chest', bone: 'spine_03', move: true, turn: true }, hips: { label: 'Hips', bone: 'pelvis', move: true, turn: true },
  shoulder_l: { label: 'Left shoulder', bone: 'upperarm_l', move: true }, shoulder_r: { label: 'Right shoulder', bone: 'upperarm_r', move: true },
  hand_l: { label: 'Left hand', bone: 'hand_l', move: true, turn: true }, hand_r: { label: 'Right hand', bone: 'hand_r', move: true, turn: true },
  elbow_l: { label: 'Left elbow', bone: 'lowerarm_l', pole: true }, elbow_r: { label: 'Right elbow', bone: 'lowerarm_r', pole: true },
  foot_l: { label: 'Left foot', bone: 'foot_l', move: true, turn: true }, foot_r: { label: 'Right foot', bone: 'foot_r', move: true, turn: true },
  knee_l: { label: 'Left knee', bone: 'calf_l', pole: true }, knee_r: { label: 'Right knee', bone: 'calf_r', pole: true },
  fingers_l: { label: 'Left fingers', bone: 'hand_l', curl: true }, fingers_r: { label: 'Right fingers', bone: 'hand_r', curl: true },
};
export interface Layer { id: string; /** null = the whole clip, otherwise the moment, 0..1 */ at: number | null; /** how far it reaches to both sides, in shares of the clip */ reach: number; d: Pose }
/** a spot where time runs differently: `k` times as long as before in the middle, back to normal over `reach` on both sides. A hold is a short one with a large k */
export interface Beat { id: string; at: number; reach: number; k: number }
export interface Own { id: string; name: string; from: string; layers: Layer[]; beats?: Beat[]; /** the whole of it, 2 = twice as fast */ tempo?: number; /** stays the same through renaming; ties an animation to the work on it */ key?: string }
export const MINE = 'My animations';
/** what can be tweaked: any original, except those for two people, whose hands belong to each other */
export const tweakable = (c: Clip | undefined): c is Clip => !!c && !c.mate && !c.from && c.cat !== 'Two people';

// ---- values ---------------------------------------------------------------------------------
export const channels = (h: Handle) => { const k = HANDLES[h]; return [...(k.move ? ['x', 'y', 'z'] : []), ...(k.turn ? ['rx', 'ry', 'rz'] : []), ...(k.pole ? ['a'] : []), ...(k.curl ? ['c', 'i', 't', 's'] : [])].map(c => `+${h}.${c}`); };
export const weight = (l: Pick<Layer, 'at' | 'reach'>, u: number, loop: boolean) => { if (l.at === null) return 1; let d = Math.abs(u - l.at); if (loop) d = Math.min(d, 1 - d); return 1 - smooth(0, Math.max(0.01, l.reach), d); };
/** adds the layers to a pose of the clip. The bare + tells the solver that there is something to do */
export function lay(p: Pose, layers: Layer[], u: number, loop: boolean) { for (const l of layers) { const w = weight(l, u, loop); if (w) for (const k in l.d) if (l.d[k]) { p[k] = (p[k] ?? 0) + l.d[k] * w; p['+'] = 1; } } }
const other = (k: string) => k.replace(/_([lr])\./, (_, s) => (s === 'l' ? '_r.' : '_l.'));
/** the same change on the other side of the body: moves to the left become moves to the right, a joint that swings outwards still does */
export const flipped = (d: Pose): Pose => Object.fromEntries(Object.entries(d).map(([k, v]) => [other(k), /\.(x|ry|rz)$/.test(k) ? -v : v]));

// ---- time -----------------------------------------------------------------------------------
const STEPS = 480;
/** the clock of a changed clip. Moments of layers and beats are shares of the original, so they stay with the movement they belong to */
export function pace(dur: number, loop: boolean, beats: Beat[] = [], tempo = 1) {
  const sum = [0]; for (let i = 0; i < STEPS; i++) { let d = 1; for (const b of beats) d += (b.k - 1) * weight(b, (i + 0.5) / STEPS, loop); sum.push(sum[i] + (Math.max(0.2, d) * dur) / STEPS / tempo); } const long = sum[STEPS];
  const turns = (t: number, len: number) => (loop ? Math.floor(t / len + 1e-9) : 0), at = (t: number) => { const n = turns(t, long), x = Math.min(long, Math.max(0, t - n * long)); let lo = 0, hi = STEPS; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (sum[m] <= x) lo = m; else hi = m; } return n * dur + ((lo + (x - sum[lo]) / (sum[hi] - sum[lo])) / STEPS) * dur; };
  const to = (t: number) => { const n = turns(t, dur), x = Math.min(1, Math.max(0, (t - n * dur) / dur)) * STEPS, i = Math.min(STEPS - 1, Math.floor(x)); return n * long + sum[i] + (sum[i + 1] - sum[i]) * (x - i); }; return { long, at, to };
}
/** the most a beat can stretch time: enough to hold a pose for seconds */
const MOST = 400;
/** beats this short are holds, to a person: one spot that stands still, not a stretch that runs slower */
export const HOLD = 0.02;
export const isHold = (b: Beat) => b.reach <= HOLD + 1e-6;
/** the share of the clip a beat is about. Less where it runs over the start or end */
const room = (b: Beat, loop: boolean) => { let a = 0; for (let i = 0; i < STEPS; i++) a += weight(b, (i + 0.5) / STEPS, loop); return a / STEPS; };
/** seconds a beat adds, and the k that adds them */
export const extra = (b: Beat, dur: number, loop: boolean) => (b.k - 1) * room(b, loop) * dur;
export const forExtra = (s: number, b: Beat, dur: number, loop: boolean) => Math.min(MOST, Math.max(0.2, 1 + s / (room(b, loop) * dur)));
/** the clock has something to do */
export const retimed = (o: { beats?: Beat[]; tempo?: number }) => !!o.beats?.length || (o.tempo ?? 1) !== 1;
/** two versions of an animation that move alike */
export const alike = (a: Pick<Own, 'layers' | 'beats' | 'tempo'>, b: Pick<Own, 'layers' | 'beats' | 'tempo'>) => JSON.stringify([a.layers, a.beats ?? [], a.tempo ?? 1]) === JSON.stringify([b.layers, b.beats ?? [], b.tempo ?? 1]);
function timed(c: Clip, o: Own): Clip { if (!retimed(o)) return c; const { long, at, to } = pace(c.dur, c.loop, o.beats, o.tempo), r = c.dur / long; return { ...c, dur: long, pace: { of: c, at, to }, ...(c.speed ? { speed: c.speed * r } : {}), ...(c.rise ? { rise: c.rise * r } : {}), events: c.events?.map(([t, n]) => [to(t), n]) }; }

// ---- own animations -------------------------------------------------------------------------
function over(c: Clip, layers: Layer[]): Clip { const fn = c.fn; return { ...c, forBody: undefined, fn: (p, t, u) => { fn?.(p, t, u); lay(p, layers, u, c.loop); } }; }
export function clipOf(o: Own): Clip | null {
  const src = CLIP[o.from]; if (!tweakable(src)) return null; const make = (c: Clip): Clip => timed({ ...over(c, o.layers), id: o.id, label: o.name, cat: MINE, tags: `${src.tags} ${src.label}`, from: src.id }, o), measured = src.forBody;
  return measured ? { ...make(src), forBody: R => make(measured(R)) } : make(src);
}
/** the clip an own animation is made from; any other is its own original */
export const originOf = (id: string) => CLIP[id]?.from ?? id;
export function forget(id: string) { if (!CLIP[id]?.from) return; delete CLIP[id]; const i = CLIPS.findIndex(c => c.id === id); if (i >= 0) CLIPS.splice(i, 1); }
/** puts it among the clips, in place of an earlier version. false: the original does not exist */
export function enlist(o: Own): boolean { const c = clipOf(o); if (!c || (CLIP[o.id] && !CLIP[o.id].from)) return false; const i = CLIPS.findIndex(x => x.id === o.id); if (i >= 0) CLIPS[i] = c; else CLIPS.push(c); CLIP[o.id] = c; return true; }
/** a name for files and engines that nothing else has */
export function idFor(name: string, taken: (id: string) => boolean = id => id in CLIP) { const s = name.normalize('NFKD').replace(/ł/g, 'l').replace(/Ł/g, 'L').replace(/[^\w\s-]/g, '').trim().toLowerCase().replace(/[\s-]+/g, '_') || 'animation', b = /^\d/.test(s) ? 'a_' + s : s; let id = b; for (let n = 2; taken(id); n++) id = `${b}_${n}`; return id; }
const num = (v: unknown, d: number, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const KNOWN = new Set((Object.keys(HANDLES) as Handle[]).flatMap(channels));
/** own animations from a file, with everything thrown out that does not belong there */
export function sound(x: any): Own | null {
  if (!x || typeof x.id !== 'string' || !/^[a-z_][\w]*$/i.test(x.id) || typeof x.from !== 'string' || !Array.isArray(x.layers)) return null; const src = CLIP[x.from]; if (!tweakable(src)) return null;
  const beats: Beat[] = (Array.isArray(x.beats) ? x.beats : []).filter((b: any) => b && typeof b === 'object').map((b: any, i: number) => ({ id: String(b.id ?? i), at: num(b.at, 0, 0, 1), reach: num(b.reach, 0.1, 0.01, 1), k: num(b.k, 1, 0.2, MOST) })), tempo = num(x.tempo, 1, 0.25, 4);
  return { id: x.id, ...(beats.length ? { beats } : {}), ...(tempo !== 1 ? { tempo } : {}), ...(typeof x.key === 'string' ? { key: x.key } : {}), from: x.from, name: String(x.name ?? x.id).slice(0, 80), layers: x.layers.filter((l: any) => l && typeof l.d === 'object').map((l: any, i: number) => ({ id: String(l.id ?? i), at: l.at === null || l.at === undefined ? null : num(l.at, 0, 0, 1), reach: num(l.reach, 0.2, 0.01, 1), d: Object.fromEntries(Object.entries(l.d ?? {}).filter(([k, v]) => KNOWN.has(k) && typeof v === 'number' && Number.isFinite(v)).map(([k, v]) => [k, num(v, 0, -720, 720)])) })) };
}

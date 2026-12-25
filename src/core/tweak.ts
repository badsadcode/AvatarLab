/**
 * Tweaks: small changes a person lays over a finished clip. The clip itself is never touched; an own animation is the name of the
 * original plus a list of layers, and is put together again every time it is needed.
 *
 * A layer holds for the whole clip, or for a moment: full at `at`, fading out over `reach` on both sides. Layers add up.
 * Its values are channels like those of anim.ts, with a + in front. The solver applies them last, after everything the clip asks for:
 *   +hand_l.x y z   metres / arm length, along the chest (x to the left, y up, z ahead), so a turning body takes the change along
 *   +foot_l.x y z   metres / leg length, along the character
 *   +hips.x y z     metres / leg length; feet that stand stay where they are
 *   +hand_l +foot_l +hips +chest +head  .rx ry rz   a turn, in degrees around an axis of the part itself
 *   +elbow_l.a +knee_l.a   degrees the joint swings outwards around the line from its root to its hand or foot
 * All of it is relative to the body, so an own animation fits other characters as well as the original does.
 */
import type { Clip, Pose } from './anim';
import { CLIP, CLIPS } from './clipkit';
import { smooth } from './rng';

export type Handle = 'hips' | 'chest' | 'head' | 'hand_l' | 'hand_r' | 'foot_l' | 'foot_r' | 'elbow_l' | 'elbow_r' | 'knee_l' | 'knee_r';
/** what a handle can do, and the part of the body it is about */
export const HANDLES: Record<Handle, { label: string; bone: string; move?: boolean; turn?: boolean; pole?: boolean }> = {
  head: { label: 'Head', bone: 'head', turn: true }, chest: { label: 'Chest', bone: 'spine_03', turn: true }, hips: { label: 'Hips', bone: 'pelvis', move: true, turn: true },
  hand_l: { label: 'Left hand', bone: 'hand_l', move: true, turn: true }, hand_r: { label: 'Right hand', bone: 'hand_r', move: true, turn: true },
  elbow_l: { label: 'Left elbow', bone: 'lowerarm_l', pole: true }, elbow_r: { label: 'Right elbow', bone: 'lowerarm_r', pole: true },
  foot_l: { label: 'Left foot', bone: 'foot_l', move: true, turn: true }, foot_r: { label: 'Right foot', bone: 'foot_r', move: true, turn: true },
  knee_l: { label: 'Left knee', bone: 'calf_l', pole: true }, knee_r: { label: 'Right knee', bone: 'calf_r', pole: true },
};
export interface Layer { id: string; /** null = the whole clip, otherwise the moment, 0..1 */ at: number | null; /** how far it reaches to both sides, in shares of the clip */ reach: number; d: Pose }
export interface Own { id: string; name: string; from: string; layers: Layer[]; /** stays the same through renaming; ties an animation to the work on it */ key?: string }
export const MINE = 'My animations';
/** what can be tweaked: any original, except those for two people, whose hands belong to each other */
export const tweakable = (c: Clip | undefined): c is Clip => !!c && !c.mate && !c.from && c.cat !== 'Two people';

// ---- values ---------------------------------------------------------------------------------
export const channels = (h: Handle) => { const k = HANDLES[h]; return [...(k.move ? ['x', 'y', 'z'] : []), ...(k.turn ? ['rx', 'ry', 'rz'] : []), ...(k.pole ? ['a'] : [])].map(c => `+${h}.${c}`); };
export const weight = (l: Layer, u: number, loop: boolean) => { if (l.at === null) return 1; let d = Math.abs(u - l.at); if (loop) d = Math.min(d, 1 - d); return 1 - smooth(0, Math.max(0.01, l.reach), d); };
/** adds the layers to a pose of the clip. The bare + tells the solver that there is something to do */
export function lay(p: Pose, layers: Layer[], u: number, loop: boolean) { for (const l of layers) { const w = weight(l, u, loop); if (w) for (const k in l.d) if (l.d[k]) { p[k] = (p[k] ?? 0) + l.d[k] * w; p['+'] = 1; } } }
const other = (k: string) => k.replace(/_([lr])\./, (_, s) => (s === 'l' ? '_r.' : '_l.'));
/** the same change on the other side of the body: moves to the left become moves to the right, a joint that swings outwards still does */
export const flipped = (d: Pose): Pose => Object.fromEntries(Object.entries(d).map(([k, v]) => [other(k), /\.(x|ry|rz)$/.test(k) ? -v : v]));

// ---- own animations -------------------------------------------------------------------------
function over(c: Clip, layers: Layer[]): Clip { const fn = c.fn; return { ...c, forBody: undefined, fn: (p, t, u) => { fn?.(p, t, u); lay(p, layers, u, c.loop); } }; }
export function clipOf(o: Own): Clip | null {
  const src = CLIP[o.from]; if (!tweakable(src)) return null; const make = (c: Clip): Clip => ({ ...over(c, o.layers), id: o.id, label: o.name, cat: MINE, tags: `${src.tags} ${src.label}`, from: src.id }), measured = src.forBody;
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
  return { id: x.id, ...(typeof x.key === 'string' ? { key: x.key } : {}), from: x.from, name: String(x.name ?? x.id).slice(0, 80), layers: x.layers.filter((l: any) => l && typeof l.d === 'object').map((l: any, i: number) => ({ id: String(l.id ?? i), at: l.at === null || l.at === undefined ? null : num(l.at, 0, 0, 1), reach: num(l.reach, 0.2, 0.01, 1), d: Object.fromEntries(Object.entries(l.d ?? {}).filter(([k, v]) => KNOWN.has(k) && typeof v === 'number' && Number.isFinite(v)).map(([k, v]) => [k, num(v, 0, -720, 720)])) })) };
}

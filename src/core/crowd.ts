/**
 * A crowd: many different characters who can all play the same animations.
 *
 * Clips are solved for one body, so they only fit another body if its joints sit in the same places. Everybody in a crowd is therefore put on one of a few
 * shared skeletons ("frames"): one for all everyday men, one for all everyday women, and one per type and sex for creatures with odd proportions.
 * Differences in height become a plain scale on top, so feet still meet the floor. Weight, muscles, face, hair, skin and clothes stay as individual as before.
 *
 * The same setup always gives the same people, and changing one line of it leaves everybody else alone.
 */
import { ARCHETYPE, generate, type Archetype } from './archetypes';
import type { AnyHuman } from './base';
import type { BodyState } from './body';
import { buildCharacter, type Built } from './character';
import { GARMENT } from './garments';
import { hexRgb } from './materials';
import type { Recipe, StyleId } from './types';

export interface CrowdRow { type: string; count: number }
export interface CrowdSetup {
  name: string; seed: number; style: StyleId; rows: CrowdRow[];
  /** usual = as common as the type has it */ women: 'usual' | 'half' | 'only' | 'none';
  /** things in the hands */ gear: boolean; /** different heights */ sizes: boolean;
  /** people who were swapped for somebody else: how often, by Person.key */ swaps: Record<string, number>;
  /**
   * finished characters who join the others as they are: looks, clothes, name and shading stay, only the joints move to the shared skeleton of their type, so long arms or legs
   * become ordinary ones. Their style is the crowd's. `rows` may then be empty
   */ list?: Recipe[];
}
export interface Person { key: string; recipe: Recipe; /** id of the shared skeleton */ frame: string; /** size against that skeleton */ scale: number }
export interface Frame { id: string; label: string; /** the plain body, in ordinary shoes, that the skeleton and the clips are made with */ recipe: Recipe }
export const MAX_CROWD = 100;
export const DEFAULT_CROWD: CrowdSetup = { name: 'Crowd', seed: 1, style: 'chunky', rows: [{ type: 'civilian', count: 12 }], women: 'usual', gear: true, sizes: true, swaps: {} };
export const crowdSize = (s: CrowdSetup) => s.rows.reduce((a, r) => a + r.count, 0) + (s.list?.length ?? 0);

/** sliders that move joints. Thickness, head, chest and waist only change the flesh around them */
const JOINTS = ['shoulderW', 'hipW', 'armLen', 'legLen', 'handSize', 'footSize', 'neckLen', 'torsoLen', 'asymArm'];
const HEIGHT = { m: 178, f: 166 }, HOLD = /^(hand|shield)/;
/** features that bring bones along (see chains.ts). Whoever may have one gets a skeleton with it, so that the shared clips move it too */
const CHAINED = /^(tail|tentacles|tentaclebeard|backtentacles|tentaclearms?|tentaclelegs|clawarm|eyestalks|lure|(spider|bat|bog|maw|hound|beetle|reaper|star|toad|ptero|strider|worm|rift|pod)body)$/;
const chains = (A: Archetype) => [...new Set((A.features ?? []).flatMap(f => f.split('@')[0].split('|')).map(f => f.split(':')[0]).filter(f => CHAINED.test(f)))];
/** types whose skeleton is too far from an everyday person's to share it */
const odd = (A: Archetype) => chains(A).length > 0 || (A.hm ?? HEIGHT.m) < 160 || (A.hm ?? HEIGHT.m) > 197 || Math.abs(A.prop?.headSize ?? 0) > 0.4 || JOINTS.some(k => Math.abs(A.prop?.[k] ?? 0) >= 0.2);

export function frameOf(type: string, f: boolean, style: StyleId): Frame {
  const A = ARCHETYPE[type], own = odd(A), id = (own ? A.id : 'people') + (f ? '_f' : '_m'), r = generate(own ? type : 'civilian', 1, { style, female: f, bare: true });
  Object.assign(r, { name: id, seed: 1, outfit: [{ uid: 'shoes', type: 'sneakers', mats: GARMENT.sneakers.mats.map(m => ({ ...m[1] })) }], equipment: [], features: own ? chains(A).map(type => ({ type, size: 1, color: '#808080' })) : [], morph: {}, prop: own ? { ...A.prop } : {}, posture: { ...r.posture, hunch: 0, swagger: 0, stance: 0, armSpread: 0, ...(own ? A.posture : {}) } }); r.hair.style = 'bald'; r.beard.style = 'none';
  Object.assign(r.macro, { age: 35, weight: 0.5, muscle: 0.55, proportion: 0.67, chest: 0.45, european: 0.5, asian: 0.5, african: 0.5, height: own ? (f ? A.hf ?? (A.hm ?? HEIGHT.m) - 11 : A.hm ?? HEIGHT.m) : f ? HEIGHT.f : HEIGHT.m });
  return { id, label: own ? `${A.label}, ${f ? 'female' : 'male'}` : f ? 'Women' : 'Men', recipe: r };
}
/** puts a character on the shared skeleton */
function onFrame(r: Recipe, F: Frame, sizes: boolean): number {
  const own = F.recipe.prop, H = F.recipe.macro.height, scale = sizes ? r.macro.height / H : 1;
  for (const k of JOINTS) if (own[k] === undefined) delete r.prop[k]; else r.prop[k] = own[k]; r.macro.height = H; r.macro.proportion = F.recipe.macro.proportion; return Math.round(scale * 1000) / 1000;
}

// ---- variety ----------------------------------------------------------------------------------
const hue = (hex: string) => { const [r, g, b] = hexRgb(hex), hi = Math.max(r, g, b), lo = Math.min(r, g, b), l = hi > 1 ? hi / 255 : hi; if (hi - lo < hi * 0.18) return 'grey' + Math.round(l * 3); const h = hi === r ? ((g - b) / (hi - lo) + 6) % 6 : hi === g ? (b - r) / (hi - lo) + 2 : (r - g) / (hi - lo) + 4; return Math.round(h) % 6 + '/' + Math.round(l * 2); };
/** what a passer-by would notice, with how much it matters */
function looks(r: Recipe): Map<string, number> {
  const m = new Map<string, number>(); r.outfit.forEach((g, i) => { m.set(g.type, i < 2 ? 1.5 : 1); if (g.mats[0]) m.set(i + hue(g.mats[0].color), i < 2 ? 2 : 1); });
  m.set('hair ' + r.hair.style, 1.5); m.set('hair ' + hue(r.hair.color), 1); m.set('beard ' + r.beard.style, r.beard.style === 'none' ? 0.3 : 1.5); m.set('skin ' + hue(r.skin.tone), 1); m.set('sex ' + Math.round(r.macro.gender), 1); m.set('build ' + Math.round(r.macro.weight * 4), 0.7); for (const e of r.equipment) m.set(e.type, 1); return m;
}
const alike = (a: Map<string, number>, b: Map<string, number>) => { let both = 0, all = 0; for (const [k, w] of a) { all += w; if (b.has(k)) both += w; } for (const [k, w] of b) if (!a.has(k)) all += w; return both / (all || 1); };
const mixSeed = (...n: number[]) => { let h = 2166136261; for (const x of n) { h = Math.imul(h ^ x, 16777619); h ^= h >>> 13; } return 1 + ((h >>> 0) % 999983); };
const code = (s: string) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;
const TRIES = 9;

export function people(s: CrowdSetup): Person[] {
  const out: Person[] = [], own = (s.list ?? []).slice(0, MAX_CROWD); let left = MAX_CROWD - own.length;
  for (const row of s.rows) {
    const A = ARCHETYPE[row.type]; if (!A) continue; const n = Math.max(0, Math.min(left, Math.round(row.count))), share = { usual: A.female ?? 0.45, half: 0.5, only: 1, none: 0 }[s.women]; left -= n;
    const seen: Map<string, number>[] = [], picks: Recipe[] = [];
    // draw several candidates and keep the one that resembles the others least
    const draw = (i: number, turn: number, others: Map<string, number>[]) => { const female = Math.floor((i + 1) * share + 0.5) > Math.floor(i * share + 0.5); let best!: Recipe, look!: Map<string, number>, low = Infinity;
      for (let k = 0; k < TRIES; k++) { const r = generate(row.type, mixSeed(s.seed, code(row.type), i, turn, k), { style: s.style, female }); if (!s.gear) r.equipment = r.equipment.filter(e => !HOLD.test(e.socket)); const l = looks(r); let score = 0; for (const o of others) { const x = alike(l, o); score = Math.max(score, x + 0.0001 * k); } if (score < low) { low = score; best = r; look = l; } }
      return [best, look] as const; };
    for (let i = 0; i < n; i++) { const [r, l] = draw(i, 0, seen); picks.push(r); seen.push(l); }
    for (let i = 0; i < n; i++) { const turn = s.swaps[`${row.type}-${i}`] ?? 0; if (turn) { const [r, l] = draw(i, turn, seen); picks[i] = r; seen[i] = l; } }
    picks.forEach((r, i) => { const F = frameOf(row.type, r.macro.gender < 0.5, s.style); r.name = `${A.label} ${String(i + 1).padStart(2, '0')}`; out.push({ key: `${row.type}-${i}`, recipe: r, frame: F.id, scale: onFrame(r, F, s.sizes) }); });
  }
  own.forEach((x, i) => {
    if (!ARCHETYPE[x.archetype]) throw new Error(`Character ${i + 1} of the list (${x.name}) is of an unknown type: ${x.archetype}`);
    const r: Recipe = { ...x, style: s.style, macro: { ...x.macro }, prop: { ...x.prop }, equipment: s.gear ? x.equipment : x.equipment.filter(e => !HOLD.test(e.socket)) }, F = frameOf(r.archetype, r.macro.gender < 0.5, s.style); out.push({ key: `list-${i}`, recipe: r, frame: F.id, scale: onFrame(r, F, s.sizes) });
  });
  return out;
}
/** the frames these people use, in order of appearance */
export function framesOf(list: Person[]): Frame[] { const m = new Map<string, Frame>(); for (const p of list) if (!m.has(p.frame)) m.set(p.frame, frameOf(p.recipe.archetype, p.recipe.macro.gender < 0.5, p.recipe.style)); return [...m.values()]; }

/** how far a person has to be lifted because their soles are thicker (or thinner) than the shoes of the frame, in metres */
export const soleLift = (own: BodyState, frame: BodyState) => own.ground - frame.ground;
/** big heads and low chins change how much of the height is leg, so the size is corrected until the hips are as high as the clips expect */
export function buildOn(h: AnyHuman, r: Recipe, frame: BodyState, o?: Parameters<typeof buildCharacter>[2]): Built {
  let c = buildCharacter(h, r, o); const off = frame.legLen / c.body.legLen; if (Math.abs(off - 1) > 0.002) c = buildCharacter(h, { ...r, macro: { ...r.macro, height: r.macro.height * off } }, o); return c;
}

/** The other person in an animation for two: somebody else from the project, or somebody of the same build when there is nobody else. */
import { makeRig, type Clip, type Rig } from '../core/anim';
import { CLIP } from '../core/clips';
import { duoFor, otherId, pairFacts, pairOf, PAIRS_ABOUT } from '../core/pair';
import { buildCharacter, type Built } from '../core/character';
import type { AnyHuman } from '../core/base';
import type { Recipe } from '../core/types';
import { safe } from '../export/names';
import { get, member, type Member } from './store';

/** who it is right now; null = a double of the character on stage */
export function partner(): Member | null { const { doc, partner: p } = get(), me = member(doc); if (p === 'double') return null; const others = doc.cast.filter(m => m !== me); return others.find(m => m.id === p) ?? others[0] ?? null; }

export interface Figure { recipe: Recipe; built: Built; rig: Rig }
const figures = new WeakMap<Recipe, Figure>();
/** built once per version of the character: recipes are never changed in place */
export function figure(r: Recipe, h: AnyHuman): Figure { let f = figures.get(r); if (!f) { const built = buildCharacter(h, r); figures.set(r, (f = { recipe: r, built, rig: makeRig(built.body, built.parts) })); } return f; }

export interface PairExport { own: Clip[]; /** the partner's halves */ theirs: Clip[]; sheet: string | null }
/** the chosen halves, fitted. Whoever is a double needs both halves; anybody else gets the opposite one in a file of their own */
export function pairExport(ids: string[], me: Figure, mate: Figure | null, rate: number): PairExport {
  const own = new Map<string, Clip>(), theirs = new Map<string, Clip>(), facts: object[] = [], done = new Set<string>(), tag = mate ? '_' + safe(mate.recipe.name) : '', back = mate ? '_' + safe(me.recipe.name) : '';
  for (const id of ids) {
    const q = pairOf(id); if (!q || (!mate && done.has(q.def.id))) continue; done.add(q.def.id); const you = mate ?? me, other = otherId(id), mine = id + tag, yours = other + back, d = duoFor(id, me.rig, you.rig)!;
    const half = (clip: string, name: string, r: Rig): Clip => ({ ...CLIP[clip], id: name, forBody: R => duoFor(clip, R, r)!.clip(pairOf(clip)!.role, name) }); own.set(mine, half(id, mine, you.rig)); (mate ? theirs : own).set(yours, half(other, yours, me.rig));
    const A = { who: me.recipe.name, clip: mine }, B = { who: you.recipe.name, clip: yours }; facts.push(q.role === 'a' ? pairFacts(d, A, B, rate) : pairFacts(d, B, A, rate));
  }
  return { own: [...own.values()], theirs: [...theirs.values()], sheet: facts.length ? JSON.stringify({ about: PAIRS_ABOUT, pairs: facts }, null, 1) : null };
}

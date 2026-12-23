/**
 * What a first-person game shows of its own character: the arms alone, or the whole body without its head.
 * Both keep the complete skeleton, so every animation and grip pose of the full character fits them as well.
 */
import type { BodyState } from '../core/body';
import type { Part, Recipe } from '../core/types';
import { GARMENT } from '../core/wardrobe';

const ARM = /^(upperarm|lowerarm|hand|index|middle|ring|pinky|thumb|shield)/, HEAD = /^(neck|head|jaw|eye|face)/;
/** worn on or around the head, or so close to the camera that it would block the view */
const ON_HEAD = ['ears', 'eyes', 'face', 'head'];

/** the triangles of a part whose three corners are, taken together, moved by the chosen bones for more than half */
function split(p: Part, bones: Set<number>, /** every corner on its own has to be moved this much */ each = 0): { yes: number[]; no: number[] } {
  const yes: number[] = [], no: number[] = [];
  for (let i = 0; i < p.index.length; i += 3) { let w = 0, least = 1; for (let c = 0; c < 3; c++) { const v = p.index[i + c]; let x = 0; for (let k = 0; k < 4; k++) if (bones.has(p.skinIndex[v * 4 + k])) x += p.skinWeight[v * 4 + k]; w += x; least = Math.min(least, x); } (w > 1.5 && least >= each ? yes : no).push(p.index[i], p.index[i + 1], p.index[i + 2]); }
  return { yes, no };
}
/** hang over the shoulders without sleeves: ponchos, mantles, breastplates */
const DRAPED = ['chest', 'shoulders', 'shoulders-cloth'];
/** Sleeves and gloves come along with the arms. What only brushes the shoulder stays whole on the body, or it would leave scraps in the air: a jerkin has a fifth of its triangles there, the shortest sleeves a quarter */
function sleeves(p: Part, arm: Set<number>, slot?: string, each = 0) { const s = split(p, arm, each); return DRAPED.includes(slot ?? '') || s.yes.length < p.index.length * (slot === 'mid' ? 0.25 : 0.12) ? { yes: [], no: Array.from(p.index) } : s; }
/** a part reduced to some of its triangles */
function keep(p: Part, index: number[]): Part | null {
  if (!index.length) return null; if (index.length === p.index.length) return p;
  const to = new Map<number, number>(), src: number[] = [], out = new Uint32Array(index.length); index.forEach((v, i) => { let n = to.get(v); if (n === undefined) { n = src.length; to.set(v, n); src.push(v); } out[i] = n; });
  const take = <T extends Float32Array | Uint8Array>(a: T, n: number): T => { const o = new (a.constructor as new (l: number) => T)(src.length * n); src.forEach((s, i) => { for (let k = 0; k < n; k++) o[i * n + k] = a[s * n + k]; }); return o; };
  return { ...p, position: take(p.position, 3), normal: take(p.normal, 3), uv: take(p.uv, 2), skinIndex: take(p.skinIndex, 4), skinWeight: take(p.skinWeight, 4), index: out, morphs: p.morphs?.map(m => ({ name: m.name, position: take(m.position, 3) })) };
}
const set = (b: BodyState, re: RegExp) => new Set(b.bones.flatMap((x, i) => (re.test(x.name) ? [i] : [])));
const slotOf = (r: Recipe, p: Part) => GARMENT[r.outfit.find(g => g.uid === p.uid)?.type ?? '']?.slot;
const inHand = (r: Recipe, p: Part) => /^(hand|shield)/.test(r.equipment.find(e => e.uid === p.uid)?.socket ?? '');

/** both arms from the shoulder down, with sleeves, gloves and whatever is worn on them. Nothing in the hands: that is the game's business */
export function armParts(b: BodyState, parts: Part[], r: Recipe): Part[] {
  const arm = set(b, ARM), gear = new Set(r.equipment.map(e => e.uid));
  return parts.flatMap(p => (p.uid && gear.has(p.uid)) ? [] : keep(p, sleeves(p, arm, slotOf(r, p), 0.45).yes) ?? []);
}
/** everything below the neck, arms apart from the rest so a game can hide them. `bare` is the uncovered body: its neck shows where to close the hole */
export function headlessParts(b: BodyState, parts: Part[], r: Recipe, bare: Part[]): { body: Part[]; arms: Part[] } {
  const head = set(b, HEAD), arm = set(b, ARM), body: Part[] = [], arms: Part[] = [];
  for (const p of parts) { if (p.uid === 'hair' || p.uid === 'beard' || ON_HEAD.includes(slotOf(r, p) ?? '') || inHand(r, p)) continue;
    const low = keep(p, split(p, head).no); if (!low) continue; const s = sleeves(low, arm, slotOf(r, p)), a = keep(low, s.yes), t = keep(low, s.no); if (a) arms.push(a); if (t) body.push(t); }
  for (const p of bare) if (p.kind === 'body') { const lid = neckLid(p, split(p, head)); if (lid) body.push(lid); }
  return { body, arms };
}
/** a lid over the opening the head left behind: two-sided, because the rim may be jagged, and in one colour, because its texture coordinates come from all over the skin */
function neckLid(p: Part, { yes, no }: { yes: number[]; no: number[] }): Part | null {
  const id = (v: number) => `${Math.round(p.position[v * 3] * 2e4)},${Math.round(p.position[v * 3 + 1] * 2e4)},${Math.round(p.position[v * 3 + 2] * 2e4)}`, edges = (l: number[]) => { const m = new Map<string, [number, number]>(); for (let i = 0; i < l.length; i += 3) for (let k = 0; k < 3; k++) { const a = l[i + k], c = l[i + ((k + 1) % 3)]; m.set(id(a) + '|' + id(c), [a, c]); } return m; };
  const gone = edges(yes), rim = [...edges(no)].filter(([k]) => gone.has(k.split('|').reverse().join('|'))).map(([, e]) => e); if (rim.length < 3) return null;
  const n = rim.length, mean = (a: Float32Array, w: number) => Array.from({ length: w }, (_, k) => rim.reduce((s, [v]) => s + a[v * w + k], 0) / n), c = mean(p.position, 3), m = n * 6, o = { position: new Float32Array(m * 3), normal: new Float32Array(m * 3), uv: new Float32Array(m * 2), skinIndex: new Uint8Array(m * 4), skinWeight: new Float32Array(m * 4) };
  rim.forEach(([a, b], t) => [b, a, -1, a, b, -1].forEach((v, k) => { const i = t * 6 + k, s = v < 0 ? a : v; for (let q = 0; q < 3; q++) o.position[i * 3 + q] = v < 0 ? c[q] : p.position[v * 3 + q]; o.normal[i * 3 + 1] = 1; for (let q = 0; q < 2; q++) o.uv[i * 2 + q] = p.uv[rim[0][0] * 2 + q]; for (let q = 0; q < 4; q++) { o.skinIndex[i * 4 + q] = p.skinIndex[s * 4 + q]; o.skinWeight[i * 4 + q] = p.skinWeight[s * 4 + q]; } }));
  return { id: 'neck-lid', name: 'Neck', kind: 'body', material: p.material, flat: p.flat, ...o, index: Uint32Array.from({ length: m }, (_, i) => i) };
}

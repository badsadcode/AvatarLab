/**
 * Paint, wear and stickers on top of a character's materials. Pure data and measuring; the GPU side is view/painter.ts, the panel panels/Paint.tsx.
 *
 * Nothing here is a picture. A stroke is a row of points tied to bones, in shares of the character's height, and a finish is a rule ("light on every sharp
 * edge"). Both are drawn into a texture when needed. So paint stays where it was put when the body, the pose or the size of the texture changes,
 * takes next to no space in the project file, and can be undone, recoloured or hidden at any time.
 */
import { Quaternion, Vector3 } from 'three';
import type { BodyState } from './body';
import { MATERIALS } from './materials';
import { kindOf, KINDS } from '../export/kinds';
import type { Part, Recipe } from './types';

export type Spread = 'brush' | 'sticker' | 'edges' | 'creases' | 'ground' | 'above' | 'spots' | 'grain';
export type On = 'all' | 'skin' | 'cloth' | 'leather' | 'metal' | 'hair' | 'rest';
/** `at`: 7 numbers a point: which of `bones`, place and direction seen from that bone (places in shares of the height) */
export interface Stroke { id: string; bones: string[]; at: number[]; /** radius, in shares of the height */ r: number; hard: number; color: string; /** takes paint away instead */ erase?: boolean; /** stays on this item: the uid of a garment, of gear, or 'body' */ only?: string }
export interface PaintLayer {
  id: string; name: string; spread: Spread; hidden?: boolean; /** how strongly it covers */ amount: number; color: string; on: On;
  /** width of an edge, height of the dirt, size of the spots: 0..1 */ size: number; /** hard or soft border */ soft: number; /** how uneven it is */ rough: number; seed: number;
  /** also changes how the surface shines, and whether it glows */ surface?: { rough: number; metal: number; glow: number };
  strokes?: Stroke[]; /** sticker: the picture (data URL), its place is the first point of `strokes`; turned by so many degrees */ image?: string; turn?: number;
}
export const SPREADS: Record<Spread, { label: string; hint: string; size?: string; sizes?: [number, number] }> = {
  brush: { label: 'Brush', hint: 'Paint on the model with the mouse' }, sticker: { label: 'Sticker', hint: 'A picture or a word, wrapped onto the surface' },
  edges: { label: 'Edges', hint: 'Every sharp edge, for worn metal and painted highlights', size: 'Width', sizes: [0.0008, 0.014] }, creases: { label: 'Creases', hint: 'Inner corners, for grime and painted shadows', size: 'Width', sizes: [0.002, 0.04] },
  ground: { label: 'From the ground up', hint: 'Mud, dust, water stains', size: 'Height', sizes: [0, 1.1] }, above: { label: 'From above', hint: 'Everything that faces up: snow, dust, moss, soft light', size: 'Reach', sizes: [0.95, -0.5] },
  spots: { label: 'Spots', hint: 'Splashes, spots and flakes', size: 'Spot size', sizes: [0.004, 0.09] }, grain: { label: 'Clouds', hint: 'Soft uneven patches', size: 'Patch size', sizes: [0.01, 0.25] },
};
export const ONS: Record<On, string> = { all: 'Everything', skin: 'Skin', cloth: 'Cloth', leather: 'Leather', metal: 'Metal', hair: 'Hair & fur', rest: 'Everything else' };

let n = 0; const fresh = () => Date.now().toString(36) + (n++).toString(36);
export const layer = (spread: Spread, x: Partial<PaintLayer> = {}): PaintLayer => ({ id: fresh(), name: SPREADS[spread].label, spread, amount: 1, color: '#c8a24a', on: 'all', size: 0.35, soft: 0.35, rough: 0.4, seed: 1, ...(spread === 'brush' || spread === 'sticker' ? { strokes: [] } : {}), ...x });
type Recipes = Record<string, { label: string; hint: string; layers: () => PaintLayer[] }>;
/** one click each, may be stacked */
export const FINISHES: Recipes = {
  painted: { label: 'Hand-painted', hint: 'Light edges, dark corners, soft light from above: makes plain colours look painted', layers: () => [layer('creases', { name: 'Painted shadows', color: '#1a1420', amount: 0.42, size: 0.5, soft: 0.9, rough: 0.2 }), layer('above', { name: 'Light from above', color: '#fff2d8', amount: 0.14, size: 0.55, soft: 0.8, rough: 0.2 }), layer('edges', { name: 'Painted edges', color: '#fff0d2', amount: 0.4, size: 0.24, soft: 0.45, rough: 0.35 })] },
  worn: { label: 'Worn edges', hint: 'Bare metal and rubbed leather where things knock about', layers: () => [layer('edges', { name: 'Bare metal', color: '#d9d6cf', on: 'metal', amount: 0.85, size: 0.2, soft: 0.2, rough: 0.75, surface: { rough: 0.25, metal: 1, glow: 0 } }), layer('edges', { name: 'Rubbed leather', color: '#c09a6c', on: 'leather', amount: 0.55, size: 0.25, soft: 0.5, rough: 0.7 }), layer('edges', { name: 'Faded cloth', color: '#d8d0c0', on: 'cloth', amount: 0.3, size: 0.25, soft: 0.6, rough: 0.6 })] },
  muddy: { label: 'Mud', hint: 'From the ground up, with a few splashes', layers: () => [layer('ground', { name: 'Mud', color: '#4a3622', amount: 0.9, size: 0.2, soft: 0.25, rough: 0.8, surface: { rough: 0.95, metal: 0, glow: 0 } }), layer('spots', { name: 'Mud splashes', color: '#4a3622', amount: 0.75, size: 0.16, soft: 0.15, rough: 0.7, surface: { rough: 0.95, metal: 0, glow: 0 } })] },
  bloody: { label: 'Blood', hint: 'Splashes, still wet', layers: () => [layer('spots', { name: 'Blood', color: '#5e0a0c', amount: 0.92, size: 0.24, soft: 0.1, rough: 0.8, surface: { rough: 0.22, metal: 0, glow: 0 } })] },
  snowy: { label: 'Snow', hint: 'Lies on everything that faces up', layers: () => [layer('above', { name: 'Snow', color: '#f1f6fb', amount: 0.96, size: 0.36, soft: 0.12, rough: 0.6, surface: { rough: 0.85, metal: 0, glow: 0 } })] },
  mossy: { label: 'Moss', hint: 'Creeps along corners and shoulders', layers: () => [layer('above', { name: 'Moss', color: '#54702e', amount: 0.85, size: 0.24, soft: 0.15, rough: 1, surface: { rough: 1, metal: 0, glow: 0 } }), layer('creases', { name: 'Moss in the corners', color: '#3f5a26', amount: 0.7, size: 0.55, soft: 0.5, rough: 0.9 })] },
  dusty: { label: 'Dust & ash', hint: 'Dry, pale, everywhere', layers: () => [layer('above', { name: 'Dust', color: '#b9ab92', amount: 0.55, size: 0.62, soft: 0.8, rough: 0.6, surface: { rough: 0.95, metal: 0, glow: 0 } }), layer('grain', { name: 'Dust clouds', color: '#b9ab92', amount: 0.3, size: 0.5, soft: 0.7 })] },
  rusty: { label: 'Rust', hint: 'On metal only', layers: () => [layer('grain', { name: 'Rust', color: '#8a4a22', on: 'metal', amount: 0.85, size: 0.35, soft: 0.25, surface: { rough: 0.95, metal: 0.1, glow: 0 } }), layer('creases', { name: 'Rust in the corners', color: '#5e2d14', on: 'metal', amount: 0.8, size: 0.5, soft: 0.5, rough: 0.8, surface: { rough: 0.95, metal: 0, glow: 0 } })] },
  cursed: { label: 'Cursed glow', hint: 'Light seeps out of every crease', layers: () => [layer('creases', { name: 'Glowing cracks', color: '#4fe0ff', amount: 1, size: 0.16, soft: 0.4, rough: 0.6, surface: { rough: 0.5, metal: 0, glow: 0.8 } })] },
  camo: { label: 'Camouflage', hint: 'On cloth', layers: () => [layer('grain', { name: 'Dark patches', color: '#3a4230', on: 'cloth', amount: 0.9, size: 0.3, soft: 0, seed: 3 }), layer('grain', { name: 'Brown patches', color: '#6a5638', on: 'cloth', amount: 0.9, size: 0.3, soft: 0, seed: 8 })] },
};

const empty = (l: PaintLayer) => !!l.hidden || l.amount <= 0 || ((l.spread === 'brush' || l.spread === 'sticker') && !l.strokes?.length) || (l.spread === 'sticker' && !l.image);
/** layers there is something to see of */
export const visible = (r: Recipe) => (r.paint ?? []).filter(l => !empty(l));
export const painted = (r: Recipe) => visible(r).length > 0;
export const groupOf = (p: Part): string => (p.kind === 'body' ? 'body' : p.uid ?? 'face');
/** what a part counts as when a layer goes on one kind of surface only */
export function surfaceOf(p: Part): On { const m = p.material.mat; if (m && (m.metal ?? MATERIALS[m.type]?.metal ?? 0) > 0.5) return 'metal'; const k = kindOf(p); return k === KINDS.skin ? 'skin' : k === KINDS.fabric ? 'cloth' : k === KINDS.leather ? 'leather' : k === KINDS.hair ? 'hair' : 'rest'; }
/** see-through and cut-out surfaces, eyes and the inside of the mouth keep their own look */
export const takesPaint = (p: Part) => !p.material.alpha && !['eye', 'lash', 'teeth', 'glass'].includes(p.material.kind) && !MATERIALS[p.material.mat?.type ?? '']?.alpha;

const v = new Vector3(), w = new Vector3(), q = new Quaternion(), r4 = (x: number) => Math.round(x * 1e4) / 1e4;
/** ties a place on the model (bind pose) to a bone */
export function pin(s: Stroke, b: BodyState, bone: string, at: Vector3, normal: Vector3) {
  let i = s.bones.indexOf(bone); if (i < 0) i = s.bones.push(bone) - 1; const B = b.bones[b.boneIndex[bone]]; q.copy(B.bindRot).invert(); v.copy(at).sub(B.bindPos).applyQuaternion(q).divideScalar(b.height); w.copy(normal).applyQuaternion(q);
  s.at.push(i, r4(v.x), r4(v.y), r4(v.z), r4(w.x), r4(w.y), r4(w.z));
}
/** where the points of a stroke are on this body, bind pose: x, y, z and direction, 6 numbers each. Points on bones it does not have (a tail that was taken off) are left out */
export function unpin(s: Stroke, b: BodyState): number[] {
  const o: number[] = []; for (let i = 0; i < s.at.length; i += 7) { const B = b.bones[b.boneIndex[s.bones[s.at[i]]]]; if (!B) continue; v.set(s.at[i + 1], s.at[i + 2], s.at[i + 3]).multiplyScalar(b.height).applyQuaternion(B.bindRot).add(B.bindPos); w.set(s.at[i + 4], s.at[i + 5], s.at[i + 6]).applyQuaternion(B.bindRot); o.push(v.x, v.y, v.z, w.x, w.y, w.z); } return o;
}
/**
 * For every corner of every triangle, its distance to the three sides, where such a side is sharp: 3 numbers for outer edges, 3 for inner corners (metres).
 * Outer edges have to be sharper than the facets of a chunky arm or leg (45 degrees), or every facet gets a frame.
 * Between the corners it changes evenly, so the smallest of the three is the distance to the nearest sharp side anywhere on the triangle. FAR = not sharp.
 */
export const FAR = 9;
export function sharpness(p: Part, limit = 52, inner = 28): { edge: Float32Array; crease: Float32Array } {
  const n = p.index.length, P = p.position, edge = new Float32Array(n * 3).fill(FAR), crease = new Float32Array(n * 3).fill(FAR), ids = new Map<string, number>(), at = new Int32Array(P.length / 3), cos = Math.cos((limit * Math.PI) / 180), cosIn = Math.cos((inner * Math.PI) / 180);
  for (let i = 0; i < at.length; i++) { const k = `${Math.round(P[i * 3] * 2e4)},${Math.round(P[i * 3 + 1] * 2e4)},${Math.round(P[i * 3 + 2] * 2e4)}`; let q = ids.get(k); if (q === undefined) ids.set(k, (q = ids.size)); at[i] = q; }
  const N = new Float32Array(n), sides = new Map<number, number[]>(), a = new Vector3(), b = new Vector3(), c = new Vector3(), M = ids.size;
  for (let t = 0; t < n; t += 3) { a.fromArray(P, p.index[t] * 3); b.fromArray(P, p.index[t + 1] * 3).sub(a); c.fromArray(P, p.index[t + 2] * 3).sub(a); b.cross(c).normalize().toArray(N, t);
    for (let k = 0; k < 3; k++) { const x = at[p.index[t + k]], y = at[p.index[t + ((k + 1) % 3)]], key = Math.min(x, y) * M + Math.max(x, y), l = sides.get(key); if (l) l.push(t + k); else sides.set(key, [t + k]); } }
  const mark = (into: Float32Array, side: number) => { const t = side - (side % 3), k = side % 3, far = (k + 2) % 3; a.fromArray(P, p.index[t + k] * 3); b.fromArray(P, p.index[t + ((k + 1) % 3)] * 3).sub(a).normalize(); c.fromArray(P, p.index[t + far] * 3).sub(a); const h = c.addScaledVector(b, -c.dot(b)).length(); into[(t + k) * 3 + k] = 0; into[(t + ((k + 1) % 3)) * 3 + k] = 0; into[(t + far) * 3 + k] = h; };
  for (const l of sides.values()) { if (l.length === 1) { mark(edge, l[0]); continue; } if (l.length !== 2) continue; const [s, u] = l, ts = s - (s % 3), tu = u - (u % 3), d = N[ts] * N[tu] + N[ts + 1] * N[tu + 1] + N[ts + 2] * N[tu + 2]; if (d > cosIn) continue;
    // the third corner of the neighbour lies below this face: an outer edge
    a.fromArray(P, p.index[s] * 3); c.fromArray(P, p.index[tu + (((u % 3) + 2) % 3)] * 3).sub(a); const out = c.x * N[ts] + c.y * N[ts + 1] + c.z * N[ts + 2] < 0, into = out ? edge : crease; if (out && d > cos) continue; mark(into, s); mark(into, u); }
  return { edge, crease };
}
/** paint from a file, made safe to use: unknown layers and broken strokes are dropped, missing numbers filled in */
export function soundPaint(x: unknown): PaintLayer[] | undefined {
  if (!Array.isArray(x)) return undefined; const num = (v: unknown, d: number, hi = 1) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(0, v)) : d), hex = (v: unknown, d: string) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : d);
  const list = x.filter(l => l && typeof l === 'object' && Object.hasOwn(SPREADS, l.spread)).map((l): PaintLayer => { const b = layer(l.spread as Spread), s = l.surface;
    const strokes = !b.strokes ? undefined : (Array.isArray(l.strokes) ? l.strokes : []).filter((k: any) => k && Array.isArray(k.bones) && Array.isArray(k.at) && k.at.length % 7 === 0 && k.at.every(Number.isFinite)).map((k: any): Stroke => Object.freeze({ id: String(k.id ?? fresh()), bones: k.bones.map(String), at: k.at, r: num(k.r, 0.02), hard: num(k.hard, 0.6), color: hex(k.color, b.color), ...(k.erase ? { erase: true } : {}), ...(typeof k.only === 'string' ? { only: k.only } : {}) }));
    return { ...b, id: typeof l.id === 'string' ? l.id : b.id, name: String(l.name ?? b.name), amount: num(l.amount, 1), color: hex(l.color, b.color), on: Object.hasOwn(ONS, l.on) ? l.on : 'all', size: num(l.size, b.size), soft: num(l.soft, b.soft), rough: num(l.rough, b.rough), seed: num(l.seed, 1, 1000), ...(l.hidden ? { hidden: true } : {}), ...(s && typeof s === 'object' ? { surface: { rough: num(s.rough, 0.6), metal: num(s.metal, 0), glow: num(s.glow, 0) } } : {}), ...(strokes ? { strokes } : {}), ...(typeof l.image === 'string' && l.image.startsWith('data:image/') ? { image: l.image } : {}), ...(typeof l.turn === 'number' && Number.isFinite(l.turn) ? { turn: l.turn } : {}) }; });
  return list.length ? list : undefined;
}
/** the same character apart from its paint? Then nothing has to be built again */
export function onlyPaint(a: Recipe, b: Recipe): boolean {
  const same = (x: any, y: any): boolean => { if (x === y) return true; if (!x || !y || typeof x !== 'object' || typeof y !== 'object') return false; const k = Object.keys(x); return k.length === Object.keys(y).length && k.every(i => same(x[i], y[i])); };
  return same({ ...a, paint: 0 }, { ...b, paint: 0 });
}

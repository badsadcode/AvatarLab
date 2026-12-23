/** Neutral export scene. Everything engine- or format-specific happens in the writers; everything character-specific happens before this. */
import type { Baked } from '../core/anim';
export interface XImage { name: string; w: number; h: number; png: Uint8Array; /** kept as a file of its own next to the model (GLB only), so several models share it */ uri?: string }
export interface XMaterial {
  name: string; color: [number, number, number, number]; metal: number; rough: number; emissive: [number, number, number]; emissiveStrength: number;
  map?: XImage; normal?: XImage; orm?: XImage; emissiveMap?: XImage; /** what each spot is, see kinds.ts. Goes into a file of its own, no model format has a place for it */ kinds?: XImage; alpha: 'OPAQUE' | 'MASK' | 'BLEND'; double: boolean;
}
/** uv has its origin bottom-left; writers flip when their format wants otherwise */
export interface XPrim {
  position: Float32Array; normal: Float32Array; uv: Float32Array; skinIndex: Uint8Array; skinWeight: Float32Array; index: Uint32Array; material: XMaterial;
  morphs?: { name: string; position: Float32Array }[]; flat?: boolean;
}
/** movement of an unskinned mesh, one key per time: 3 floats each for place and size, 4 for the quaternion */
export interface XMove { times: Float32Array; t: Float32Array; r: Float32Array; s: Float32Array }
export interface XMesh { name: string; prims: XPrim[]; lod: number; move?: XMove }
export interface XBone { name: string; parent: number; t: [number, number, number]; r: [number, number, number, number]; world: Float32Array /* 4x4 column major bind matrix */ }
export interface XScene { name: string; bones: XBone[]; meshes: XMesh[]; clips: Baked[]; skinned: boolean; /** puts the skeleton into a parent node of this size, lifted by so many metres. For people who share animations; the library has one too, so that the path to every bone is the same */ figure?: { scale: number; lift: number } }
export const tris = (m: XMesh) => m.prims.reduce((a, p) => a + p.index.length / 3, 0);
export const verts = (m: XMesh) => m.prims.reduce((a, p) => a + p.position.length / 3, 0);
export const materialsOf = (s: XScene) => [...new Set(s.meshes.flatMap(m => m.prims.map(p => p.material)))];
export const imagesOf = (s: XScene) => [...new Set(materialsOf(s).flatMap(m => [m.map, m.normal, m.orm, m.emissiveMap].filter(Boolean) as XImage[]))];
export const kindsOf = (s: XScene) => [...new Set(materialsOf(s).flatMap(m => (m.kinds ? [m.kinds] : [])))];
/** join primitives that share a material */
export function mergePrims(ps: XPrim[]): XPrim[] {
  const by = new Map<XMaterial, XPrim[]>(); for (const p of ps) { const a = by.get(p.material); if (a) a.push(p); else by.set(p.material, [p]); }
  return [...by.values()].map(g => {
    if (g.length === 1) return g[0]; const n = g.reduce((a, p) => a + p.position.length / 3, 0), ni = g.reduce((a, p) => a + p.index.length, 0);
    const o: XPrim = { position: new Float32Array(n * 3), normal: new Float32Array(n * 3), uv: new Float32Array(n * 2), skinIndex: new Uint8Array(n * 4), skinWeight: new Float32Array(n * 4), index: new Uint32Array(ni), material: g[0].material, flat: g[0].flat };
    const names = [...new Set(g.flatMap(p => p.morphs?.map(m => m.name) ?? []))]; if (names.length) o.morphs = names.map(name => ({ name, position: new Float32Array(n * 3) }));
    let v = 0, i = 0; for (const p of g) { o.position.set(p.position, v * 3); o.normal.set(p.normal, v * 3); o.uv.set(p.uv, v * 2); o.skinIndex.set(p.skinIndex, v * 4); o.skinWeight.set(p.skinWeight, v * 4); p.morphs?.forEach(m => o.morphs!.find(x => x.name === m.name)!.position.set(m.position, v * 3)); for (const x of p.index) o.index[i++] = x + v; v += p.position.length / 3; }
    return o;
  });
}

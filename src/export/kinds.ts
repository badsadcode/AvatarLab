/** Says what every spot of a texture is, so a game can shade skin, cloth, leather and hair differently: a small grey picture with one flat step per kind. */
import { MATERIALS } from '../core/materials';
import type { Part } from '../core/types';

/** Grey values, 50 apart so that a shader can round them. 0 is empty space between the pieces. Games depend on these numbers: add to them, never change them */
export const KINDS = { skin: 50, fabric: 100, leather: 150, hair: 200, rest: 250 };
export function kindOf(p: Part): number {
  const k = p.material.kind, type = p.material.mat?.type;
  if (k === 'skin') return KINDS.skin; if (k === 'hair' || k === 'lash' || type === 'hairsolid' || type === 'fur') return KINDS.hair; if (k !== 'surface' || type === 'eye') return KINDS.rest;
  return { Skin: KINDS.skin, Fabric: KINDS.fabric, Leather: KINDS.leather }[(MATERIALS[type!] ?? MATERIALS.cotton).group] ?? KINDS.rest;
}
/** places in the texture, in pixels counted from the bottom left like UVs */
export interface KindRect { x: number; y: number; w: number; h: number; kind: number }
/** one byte per pixel, top row first */
export function drawKinds(side: number, rects: KindRect[]): Uint8Array {
  const o = new Uint8Array(side * side); for (const r of rects) for (let y = Math.max(0, r.y); y < Math.min(side, r.y + r.h); y++) { const row = (side - 1 - y) * side; o.fill(r.kind, row + Math.max(0, r.x), row + Math.min(side, r.x + r.w)); }
  return o;
}

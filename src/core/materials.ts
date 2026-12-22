import type { MatInst } from './types';
export interface MatDef { id: number; label: string; group: string; tile: number; rough: number; metal: number; color: string; color2: string; bump: number; alpha?: number; sheen?: number }
const d = (id: number, label: string, group: string, tile: number, rough: number, metal: number, color: string, color2: string, bump = 1, x: Partial<MatDef> = {}): MatDef => ({ id, label, group, tile, rough, metal, color, color2, bump, ...x });
/** tile = physical size of one texture repeat in metres */
export const MATERIALS: Record<string, MatDef> = {
  cotton: d(0, 'Cotton', 'Fabric', 0.16, 0.9, 0, '#8d8f94', '#7b7d82', 0.6),
  denim: d(1, 'Denim', 'Fabric', 0.18, 0.86, 0, '#33476b', '#8ea2c4', 0.9),
  knit: d(2, 'Wool knit', 'Fabric', 0.14, 0.95, 0, '#7a4a3a', '#5e3629', 1.3),
  linen: d(3, 'Linen', 'Fabric', 0.12, 0.93, 0, '#b8a888', '#9a8a6a', 1.0),
  canvas: d(3, 'Heavy canvas', 'Fabric', 0.2, 0.9, 0, '#6b6a4a', '#54533a', 1.4),
  silk: d(4, 'Silk / satin', 'Fabric', 0.3, 0.38, 0, '#7b2f45', '#5d1f33', 0.35, { sheen: 0.6 }),
  velvet: d(5, 'Velvet', 'Fabric', 0.2, 0.82, 0, '#4b1f3a', '#2d1023', 0.4, { sheen: 1 }),
  plaid: d(6, 'Plaid', 'Fabric', 0.24, 0.9, 0, '#8a2b2b', '#232323', 0.7),
  stripes: d(7, 'Stripes', 'Fabric', 0.12, 0.9, 0, '#d9d5c8', '#2d3b58', 0.6),
  camo: d(8, 'Woodland camo', 'Fabric', 0.5, 0.9, 0, '#5c6142', '#3b3527', 0.8),
  digicamo: d(9, 'Digital camo', 'Fabric', 0.4, 0.9, 0, '#8d8468', '#5a5641', 0.8),
  quilted: d(10, 'Quilted gambeson', 'Fabric', 0.14, 0.92, 0, '#8a7a5c', '#6c5d43', 2.2),
  brocade: d(11, 'Brocade', 'Fabric', 0.2, 0.62, 0.15, '#3a2350', '#c29a4b', 0.8, { sheen: 0.4 }),
  nylon: d(12, 'Tactical nylon', 'Fabric', 0.1, 0.8, 0, '#4a4b3c', '#3a3b2e', 1.1),
  leather: d(13, 'Leather', 'Leather', 0.22, 0.58, 0, '#5b3a24', '#3a2414', 1.0),
  suede: d(14, 'Suede / hide', 'Leather', 0.25, 0.94, 0, '#7d5f42', '#5d452e', 0.8),
  scaleleather: d(15, 'Reptile leather', 'Leather', 0.16, 0.5, 0, '#3f4a34', '#262d1e', 1.8),
  fur: d(16, 'Fur', 'Leather', 0.22, 0.97, 0, '#6a5440', '#2f241a', 2.6),
  steel: d(17, 'Polished steel', 'Metal', 0.4, 0.26, 1, '#b9bec4', '#7c838b', 0.35),
  iron: d(18, 'Hammered iron', 'Metal', 0.3, 0.46, 1, '#7d7f82', '#54504b', 0.6),
  rust: d(19, 'Rusted metal', 'Metal', 0.35, 0.72, 0.65, '#7d7974', '#7a3d1c', 1.6),
  brushed: d(20, 'Brushed alloy', 'Metal', 0.25, 0.36, 1, '#9da3a8', '#6f757b', 0.5),
  gold: d(17, 'Gold', 'Metal', 0.4, 0.24, 1, '#d9a441', '#8f6420', 0.35),
  bronze: d(18, 'Bronze', 'Metal', 0.3, 0.4, 1, '#a8713a', '#5e4a2b', 0.45),
  chainmail: d(21, 'Chainmail', 'Metal', 0.066, 0.42, 1, '#9a9ea3', '#1b1c1e', 3.2),
  scalemail: d(22, 'Scale mail', 'Metal', 0.13, 0.4, 0.95, '#8f8a7c', '#2b2823', 3.0),
  gunmetal: d(23, 'Gunmetal', 'Metal', 0.3, 0.44, 0.85, '#3a3d41', '#25272a', 0.5),
  polymer: d(24, 'Polymer', 'Synthetic', 0.12, 0.6, 0, '#2c2e30', '#1e2021', 0.7),
  rubber: d(25, 'Rubber', 'Synthetic', 0.14, 0.82, 0, '#232425', '#171818', 1.0),
  carbon: d(26, 'Carbon fibre', 'Synthetic', 0.05, 0.34, 0.2, '#2a2c2f', '#131415', 0.5),
  panel: d(27, 'Sci-fi plating', 'Synthetic', 0.32, 0.4, 0.25, '#c9ccd0', '#5a616b', 1.6),
  hexsuit: d(28, 'Hex undersuit', 'Synthetic', 0.09, 0.55, 0.1, '#2b3038', '#14171b', 1.7),
  ceramic: d(24, 'Painted ceramic', 'Synthetic', 0.3, 0.3, 0.05, '#d8d4cb', '#b9b4aa', 0.2),
  glow: d(29, 'Emissive', 'Synthetic', 0.3, 0.4, 0, '#57e0ff', '#57e0ff', 0),
  glass: d(30, 'Tinted glass', 'Synthetic', 0.5, 0.06, 0.1, '#1c2a33', '#1c2a33', 0, { alpha: 0.72 }),
  wood: d(31, 'Wood', 'Natural', 0.3, 0.7, 0, '#7a5433', '#4a301b', 1.0),
  bone: d(32, 'Bone / ivory', 'Natural', 0.2, 0.55, 0, '#d8cba6', '#8f7d58', 0.9),
  horn: d(33, 'Horn / keratin', 'Natural', 0.16, 0.48, 0, '#4a4038', '#1d1815', 1.4),
  stone: d(34, 'Stone', 'Natural', 0.35, 0.9, 0, '#7c7a74', '#55534e', 2.0),
  crystal: d(35, 'Crystal', 'Natural', 0.3, 0.1, 0.1, '#7a4bd0', '#c7a6ff', 0.4),
  eye: d(24, 'Eye', 'Skin', 0.3, 0.28, 0, '#17130f', '#0d0a08', 0),
  skin: d(37, 'Skin', 'Skin', 0.5, 0.72, 0, '#c48d6d', '#a86f52', 0.5),
  rotskin: d(38, 'Rotten skin', 'Skin', 0.4, 0.68, 0, '#7f8a66', '#5b3d38', 1.4),
  scaleskin: d(15, 'Scaled skin', 'Skin', 0.22, 0.5, 0, '#5c8a5a', '#2f4d33', 1.5),
  barkskin: d(31, 'Bark skin', 'Skin', 0.3, 0.85, 0, '#7a6244', '#4a3826', 2.0),
  hairsolid: d(40, 'Hair', 'Skin', 0.16, 0.72, 0, '#2c1c12', '#4a3020', 1.1),
  nordic: d(39, 'Nordic knit', 'Fabric', 0.3, 0.95, 0, '#6b3a34', '#d8cfc0', 1.2),
  flesh: d(36, 'Mutant flesh', 'Natural', 0.2, 0.45, 0, '#8f3f3a', '#c98a77', 2.0),
};
export const mat = (type: string, color?: string, extra: Partial<MatInst> = {}): MatInst => ({ type, color: color ?? MATERIALS[type].color, color2: extra.color2 ?? (color ? shade(color, 0.68) : MATERIALS[type].color2), ...extra });
export function hexRgb(h: string): [number, number, number] { const n = parseInt(h.replace('#', ''), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; }
export function rgbHex(r: number, g: number, b: number) { const f = (x: number) => Math.round(Math.max(0, Math.min(1, x)) * 255).toString(16).padStart(2, '0'); return '#' + f(r) + f(g) + f(b); }
export function shade(h: string, k: number) { const [r, g, b] = hexRgb(h); return rgbHex(r * k, g * k, b * k); }
export function mixHex(a: string, b: string, t: number) { const x = hexRgb(a), y = hexRgb(b); return rgbHex(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t); }
export const toLinear = (h: string): [number, number, number] => hexRgb(h).map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [number, number, number];

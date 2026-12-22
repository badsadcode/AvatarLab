/** Faceted shading baked into the geometry: every engine shows the same hard-edged look, no shader flags needed. */
import type { Part } from './types';
/** Low-poly styles are flat shaded unless the recipe asks for smooth: then only edges sharper than `soft` degrees stay hard. Baked into the normals like the facets, so exports match. */
export const shadeLow = (p: Part, smooth: boolean | undefined, hard: number, soft: number): Part => (smooth ? { ...facet(p, soft), flat: false } : facet(p, hard));
/** Splits vertices wherever neighbouring faces differ by more than `crease` degrees. */
export function facet(p: Part, crease = 14): Part {
  const P = p.position, I = p.index, nt = I.length / 3, cosC = Math.cos((crease * Math.PI) / 180), nv = P.length / 3;
  const weld = new Map<string, number>(), wid = new Int32Array(nv); for (let i = 0; i < nv; i++) { const k = `${Math.round(P[i * 3] * 2e4)},${Math.round(P[i * 3 + 1] * 2e4)},${Math.round(P[i * 3 + 2] * 2e4)}`; let w = weld.get(k); if (w === undefined) weld.set(k, (w = weld.size)); wid[i] = w; }
  const F = new Float32Array(nt * 3), A = new Float32Array(nt), ring: number[][] = Array.from({ length: weld.size }, () => []);
  for (let t = 0; t < nt; t++) { const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]; const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z); A[t] = l; if (l > 1e-12) { F[t * 3] = x / l; F[t * 3 + 1] = y / l; F[t * 3 + 2] = z / l; for (let k = 0; k < 3; k++) ring[wid[I[t * 3 + k]]].push(t); } }
  const src: number[] = [], nrm: number[] = [], idx: number[] = [], seen = new Map<string, number>();
  for (let t = 0; t < nt; t++) { if (A[t] <= 1e-12) continue; for (let k = 0; k < 3; k++) { const v = I[t * 3 + k]; let x = 0, y = 0, z = 0; for (const g of ring[wid[v]]) if (F[t * 3] * F[g * 3] + F[t * 3 + 1] * F[g * 3 + 1] + F[t * 3 + 2] * F[g * 3 + 2] >= cosC) { x += F[g * 3] * A[g]; y += F[g * 3 + 1] * A[g]; z += F[g * 3 + 2] * A[g]; }
    const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l; const key = `${v}|${Math.round(x * 40)}|${Math.round(y * 40)}|${Math.round(z * 40)}`; let o = seen.get(key); if (o === undefined) { o = src.length; seen.set(key, o); src.push(v); nrm.push(x, y, z); } idx.push(o); } }
  const pick = <T extends Float32Array | Uint8Array>(a: T, n: number, C: new (l: number) => T) => { const o = new C(src.length * n); src.forEach((s, i) => { for (let k = 0; k < n; k++) o[i * n + k] = a[s * n + k]; }); return o; };
  return { ...p, flat: true, position: pick(P, 3, Float32Array as any), normal: new Float32Array(nrm), uv: pick(p.uv, 2, Float32Array as any), skinIndex: pick(p.skinIndex, 4, Uint8Array as any), skinWeight: pick(p.skinWeight, 4, Float32Array as any), index: new Uint32Array(idx), morphs: p.morphs?.map(m => ({ name: m.name, position: pick(m.position, 3, Float32Array as any) })) };
}

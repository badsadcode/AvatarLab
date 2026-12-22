/** Live statistics and pre-export checks. */
import type { BodyState } from '../core/body';
import type { Part, Recipe } from '../core/types';
export interface Stats { tris: number; verts: number; meshes: number; materials: number; bones: number; sockets: number; joints: number; height: number; byKind: Record<string, number> }
export function stats(b: BodyState, parts: Part[]): Stats {
  const byKind: Record<string, number> = {}, mats = new Set<string>(), uids = new Set<string>(); let tris = 0, verts = 0;
  for (const p of parts) { const t = p.index.length / 3; tris += t; verts += p.position.length / 3; byKind[p.kind] = (byKind[p.kind] ?? 0) + t; mats.add(p.material.mat ? JSON.stringify(p.material.mat) : p.material.name); uids.add(p.uid ?? p.kind); }
  const sockets = b.bones.filter(x => x.socket).length; return { tris, verts, meshes: uids.size, materials: mats.size, bones: b.bones.length, sockets, joints: b.bones.length - sockets, height: b.height, byKind };
}
export interface Issue { level: 'ok' | 'info' | 'warn' | 'error'; title: string; detail: string }
/** problems that would surface as broken imports later on */
export function validate(b: BodyState, parts: Part[], r: Recipe, budget: number): Issue[] {
  const out: Issue[] = [], add = (level: Issue['level'], title: string, detail: string) => out.push({ level, title, detail }), s = stats(b, parts); let nan = 0, range = 0, degenerate = 0, weights = 0, bones = 0, normals = 0;
  for (const p of parts) { const n = p.position.length / 3; for (const a of [p.position, p.normal, p.uv, p.skinWeight]) for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) nan++;
    for (let i = 0; i < p.index.length; i += 3) { const [x, y, z] = [p.index[i], p.index[i + 1], p.index[i + 2]]; if (x >= n || y >= n || z >= n) { range++; continue; } if (x === y || y === z || x === z) degenerate++; }
    for (let v = 0; v < n; v++) { let w = 0; for (let k = 0; k < 4; k++) { w += p.skinWeight[v * 4 + k]; if (p.skinIndex[v * 4 + k] >= b.bones.length) bones++; } if (Math.abs(w - 1) > 0.01) weights++; if (Math.abs(Math.hypot(p.normal[v * 3], p.normal[v * 3 + 1], p.normal[v * 3 + 2]) - 1) > 0.05) normals++; } }
  if (nan || range) add('error', 'Corrupt geometry', `${nan} invalid numbers, ${range} indices out of range. Undo the last change or remove the item that caused it.`); else add('ok', 'Geometry is intact', 'No invalid numbers or dangling indices.');
  if (weights || bones) add('error', 'Unskinned vertices', `${weights} vertices whose weights do not add up, ${bones} pointing at missing bones.`); else add('ok', 'Every vertex is skinned', `At most 4 influences on ${s.joints} joints and ${s.sockets} sockets.`);
  if (degenerate) add('info', 'Zero-area triangles', `${degenerate} triangles collapse to a line. They are harmless and are dropped by the FBX writer.`); if (normals) add('warn', 'Uneven normals', `${normals} normals are not unit length. They are repaired on export.`);
  if (s.tris > budget) add('warn', 'Over the triangle budget', `${Math.round(s.tris).toLocaleString('en')} of ${budget.toLocaleString('en')} triangles. Add LODs or remove detail.`); else add('ok', 'Within the triangle budget', `${Math.round(s.tris).toLocaleString('en')} of ${budget.toLocaleString('en')} triangles.`);
  const big = Object.values(r.assets).filter(a => (a.index.length * 3) / 4 / 12 > 20000); if (big.length) add('warn', 'Heavy imported mesh', big.map(a => a.name).join(', ') + ' has more than 20,000 triangles.');
  const lost = r.equipment.filter(e => e.asset && !r.assets[e.asset]); if (lost.length) add('error', 'Missing imported mesh', `${lost.length} item(s) refer to an asset that is no longer in the project.`);
  if (r.outfit.some(g => g.mats.some(m => m.type === 'glass')) || r.equipment.some(e => e.mats.some(m => m.type === 'glass'))) add('info', 'Transparent material', 'Glass exports as a separate blended material, which costs one more draw call.');
  return out;
}

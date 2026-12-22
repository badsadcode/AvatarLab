import { BoxGeometry, SphereGeometry, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { makeGrowth, nearHead, type Imported } from '../src/app/importer';
import { assetMat } from '../src/core/assets';
import { ARCHETYPES, generate } from '../src/core/archetypes';
import type { Recipe } from '../src/core/types';
import { build } from './util';

/** a wig: half a ball over the skull, plus a long tail down the back that must not count as head width */
const wig = (at: Vector3, r: number): Imported => { const g = new SphereGeometry(r, 16, 10).translate(at.x, at.y, at.z), t = new BoxGeometry(r * 3, r * 3, r * 0.2).translate(at.x, at.y - r * 3.2, at.z - r); const n = g.attributes.position.count, cat = (k: 'position' | 'normal' | 'uv') => new Float32Array([...g.attributes[k].array, ...t.attributes[k].array]); return { name: 'wig', mesh: { position: cat('position'), normal: cat('normal'), uv: cat('uv'), index: new Uint32Array([...g.index!.array, ...Array.from(t.index!.array, i => i + n)]) }, size: [0, 0, 0], tris: 1, map: 'data:,', color: '#ffffff', rough: 1, metal: 0, cutout: true, notes: [] }; };
const grow = (r: Recipe, im: Imported, fit: boolean, role: 'hair' | 'beard' = 'hair') => { const a = makeGrowth(im, role, fit, build(r).body), q = structuredClone(r); q.assets = { w: a }; q.equipment.push({ uid: 'w', type: 'asset', asset: 'w', socket: 'head_socket', mats: [assetMat(a.color, a.rough, a.metal, a.map)] }); return q; };
const part = (r: Recipe) => build(r).parts.find(p => p.uid === 'w'), headAt = (r: Recipe) => { const b = build(r).body; return b.bones[b.boneIndex.head].bindPos.clone(); };
const base = (style: 'chunky' | 'realistic') => { const r = generate('civilian', 5, { style }); r.outfit = []; r.equipment = []; r.hair.style = 'bald'; return r; };

it.each(['chunky', 'realistic'] as const)('hair modelled around a %s character lands exactly where it was made and rides on the head', style => {
  const r = base(style), im = wig(headAt(r).add(new Vector3(0, 0.08, 0)), 0.11), p = part(grow(r, im, false))!; expect(nearHead(im, build(r).body)).toBe(true); let far = 0; p.position.forEach((v, i) => (far = Math.max(far, Math.abs(v - im.mesh.position[i])))); expect(far).toBeLessThan(1e-4); expect(p.material.alpha).toBe(true); expect(p.socket).toBe('head_socket');
});
it.each(['chunky', 'realistic'] as const)('a wig from somewhere else is scaled over a %s skull', style => {
  const r = base(style), im = wig(new Vector3(3, 0, 0), 0.7), c = build(grow(r, im, true)), h = c.body.bones[c.body.boneIndex.head].bindPos, p = c.parts.find(q => q.uid === 'w')!, body = c.parts.find(q => q.kind === 'body')!; expect(nearHead(im, c.body)).toBe(false); const wide = (P: Float32Array, y: number) => { let m = 0; for (let i = 0; i < P.length; i += 3) if (P[i + 1] > y) m = Math.max(m, Math.abs(P[i])); return m; }, top = (P: Float32Array) => { let m = -9; for (let i = 1; i < P.length; i += 3) m = Math.max(m, P[i]); return m; };
  const y = h.y + 0.1 * (c.body.height / 1.75), ratio = wide(p.position, y) / wide(body.position, y); expect(ratio).toBeGreaterThan(0.95); expect(ratio).toBeLessThan(1.7); expect(Math.abs(top(p.position) - top(body.position))).toBeLessThan(0.06);
});
it('full helmets hide imported hair, face masks hide an imported beard', () => { const r = base('chunky'), im = wig(headAt(r), 0.1), a = grow(r, im, false), b = grow(r, im, false, 'beard'); a.outfit = [{ uid: 'g', type: 'greathelm', mats: [] }]; b.outfit = [{ uid: 'g', type: 'balaclava', mats: [] }]; expect(part(a)).toBeUndefined(); expect(part(b)).toBeUndefined(); b.outfit = []; expect(part(b)).toBeTruthy(); });
it('imported hair stays or goes with the hair lock, not with the gear lock', () => { const r = grow(base('chunky'), wig(new Vector3(), 0.1), true), has = (s: any[]) => generate(ARCHETYPES[0].id, 9, { keep: { recipe: r, sections: s } }).equipment.some(e => e.uid === 'w'); expect(has(['hair'])).toBe(true); expect(has(['hair', 'gear'])).toBe(true); expect(has(['gear'])).toBe(false); });

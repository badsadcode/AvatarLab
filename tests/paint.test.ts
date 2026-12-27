/** Paint layers, and how a character is folded into few materials and meshes. */
import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { generate } from '../src/core/archetypes';
import { FAR, FINISHES, layer, onlyPaint, painted, pin, sharpness, soundPaint, takesPaint, unpin, visible, type Stroke } from '../src/core/paint';
import type { Part, Recipe } from '../src/core/types';
import { drawCalls, prim } from '../src/export/exporter';
import { spread, unfold } from '../src/view/atlas';
import { build } from './util';

const stroke = (): Stroke => ({ id: 'a', bones: [], at: [], r: 0.02, hard: 0.5, color: '#112233' });
/** a unit cube, or the inside of a room */
function cube(inside = false): Part { const P: number[] = [], I: number[] = []; for (const a of [0, 1, 2]) for (const s of [0, 1]) { const n = P.length / 3; for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const p = [0, 0, 0]; p[a] = s; p[(a + 1) % 3] = u; p[(a + 2) % 3] = v; P.push(...p); } I.push(...(!!s !== inside ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map(i => i + n)); }
  const n = P.length / 3; return { id: 'c', name: 'c', kind: 'equipment', material: { kind: 'surface', name: 'c' }, position: new Float32Array(P), normal: new Float32Array(P.length), uv: new Float32Array(n * 2), skinIndex: new Uint8Array(n * 4), skinWeight: new Float32Array(n * 4), index: new Uint32Array(I) } as Part; }

it('paint stays on its bone when the body changes', () => {
  const r = generate('knight', 3), a = build(r).body, s = stroke(), B = a.bones[a.boneIndex.head], at = B.bindPos.clone().add(new Vector3(0.02, 0.1, 0.09)); pin(s, a, 'head', at, new Vector3(0, 0, 1));
  const back = unpin(s, a); expect(new Vector3().fromArray(back).distanceTo(at)).toBeLessThan(1e-3); expect(back[5]).toBeCloseTo(1, 2);
  const tall = build({ ...r, macro: { ...r.macro, height: 210 } }).body, H = tall.bones[tall.boneIndex.head].bindPos, now = new Vector3().fromArray(unpin(s, tall)); expect(now.y).toBeGreaterThan(H.y); expect(now.distanceTo(H)).toBeLessThan(0.2);
  s.bones[0] = 'a_tail_it_no_longer_has'; expect(unpin(s, a)).toEqual([]);
});
it('tells outer edges from inner corners, and leaves flat diagonals alone', () => {
  const out = sharpness(cube()), inn = sharpness(cube(true)), near = (a: Float32Array) => a.some(x => x === 0); expect(near(out.edge)).toBe(true); expect(near(out.crease)).toBe(false); expect(near(inn.crease)).toBe(true); expect(near(inn.edge)).toBe(false);
  for (let t = 0; t < 12; t++) { const v = out.edge.slice(t * 9, t * 9 + 9), sides = [0, 1, 2].filter(k => v[k] !== FAR); expect(sides.length).toBe(2); } // the third is the diagonal of the square
});
it('a file with broken paint does not break the character', () => {
  expect(soundPaint(undefined)).toBeUndefined(); expect(soundPaint('x')).toBeUndefined(); expect(soundPaint([null, 5, { spread: 'constructor' }, {}])).toBeUndefined();
  const l = soundPaint([{ spread: 'brush', amount: 7, color: 'red', on: 'toString', strokes: [{ bones: ['head'], at: [0, 1] }, { bones: ['head'], at: [0, 0, 0, 0, 0, 0, 1], r: NaN }] }, { spread: 'sticker', image: 'https://example.com/x.png' }])!;
  expect(l[0].amount).toBe(1); expect(l[0].color).toMatch(/^#/); expect(l[0].on).toBe('all'); expect(l[0].strokes!.length).toBe(1); expect(l[0].strokes![0].r).toBe(0.02); expect(l[1].image).toBeUndefined();
  const full = [layer('brush', { strokes: [{ ...stroke(), bones: ['head', 'hand_l'], at: [0, 0.1, -0.2, 0.3, 0, 0, 1, 1, 0, 0, 0, 1, 0, 0], erase: true, only: 'g0' }] }), layer('sticker', { image: 'data:image/png;base64,AA', turn: -40, hidden: true, surface: { rough: 0.5, metal: 0, glow: 1 }, strokes: [{ ...stroke(), bones: ['head'], at: [0, 0, 0, 0, 0, 0, 1] }] })]; expect(soundPaint(JSON.parse(JSON.stringify(full)))).toEqual(full); // nothing gets lost in a file
  for (const f of Object.values(FINISHES)) { const a = f.layers(); expect(soundPaint(JSON.parse(JSON.stringify(a)))).toEqual(a); }
});
it('knows when only the paint has changed, and which layers show', () => {
  const r = generate('knight', 3), p: Recipe = { ...structuredClone(r), paint: [layer('edges'), layer('brush'), layer('spots', { hidden: true })] }; expect(onlyPaint(r, p)).toBe(true); expect(painted(p)).toBe(true); expect(visible(p).length).toBe(1); p.macro.height++; expect(onlyPaint(r, p)).toBe(false);
});
it('every spot of a painted model has its own place in the texture', () => {
  for (const id of ['knight', 'skeleton', 'stoneguard', 'grumpycarrot', 'draugr']) { const side = 1024, parts = build(generate(id, 5)).parts.filter(takesPaint).map(unfold), uvs = spread(parts, side), grid = new Int32Array(side * side); let tri = 0, clash = 0;
    parts.forEach((p, pi) => { for (let t = 0; t < p.index.length; t += 3) { tri++; const c = [0, 1].map(k => (uvs[pi][p.index[t] * 2 + k] + uvs[pi][p.index[t + 1] * 2 + k] + uvs[pi][p.index[t + 2] * 2 + k]) / 3); for (const x of c) { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(1); } const [a, b, d] = [0, 1, 2].map(k => p.index[t + k] * 2), U = uvs[pi], area = Math.abs((U[b] - U[a]) * (U[d + 1] - U[a + 1]) - (U[d] - U[a]) * (U[b + 1] - U[a + 1])) * side * side; if (area < 12) continue; const at = Math.floor(c[1] * side) * side + Math.floor(c[0] * side); if (grid[at]) clash++; grid[at] = 1; } });
    expect(clash / tri, id).toBeLessThan(0.01); }
});
it('a two-sided part gets its other side as triangles', () => {
  const p = cube(), t = { mat: {} as never, uv: p.uv }, one = prim(p, t), two = prim(p, { ...t, back: true }), n = p.position.length / 3; expect(one.index.length).toBe(36); expect(two.index.length).toBe(72); expect(two.position.length).toBe(n * 6);
  expect([...two.index.slice(36, 39)]).toEqual([p.index[0] + n, p.index[2] + n, p.index[1] + n]); expect(Math.max(...two.index)).toBeLessThan(n * 2);
});
it('merged, a character is one mesh plus the face and whatever is in the hands', () => {
  for (const id of ['knight', 'skelwarrior', 'draugr', 'foresttroll', 'grumpycarrot']) { const r = generate(id, 2), parts = build(r).parts, held = r.equipment.filter(e => /^(hand|shield)/.test(e.socket)).length, n = drawCalls(parts, r, true); expect(n, id).toBeLessThanOrEqual(4 + held); expect(n, id).toBeLessThanOrEqual(drawCalls(parts, r, false)); }
});

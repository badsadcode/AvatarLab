/**
 * Measuring and building tools for props. A prop is never placed by numbers alone: `Stage` plays the clip on the actual body and tells
 * where the hands, feet and seat really are, so a chair ends up under a dwarf as well as under an ogre.
 * Everything is in metres in the character's root space: +Z ahead, +X to the character's LEFT.
 */
import { Matrix4, Quaternion, Vector3 } from 'three';
import { evalClip, solve, type Clip, type Rig } from './anim';
import { EQUIP } from './equipment';
import { Builder, v3 } from './geo';
import { mat } from './materials';
import { clamp, lerp, smooth } from './rng';
import type { MatInst, Part } from './types';

/** where bones are at the moment, for things that travel with the body */
export type Sock = (bone: string) => Matrix4;
/** placement of a rigid piece at clip time t; null = not there right now */
export type At = (t: number, sock: Sock) => Matrix4 | null;
export interface PropNode { name: string; parts: Part[]; at: At }
export type Paint = (m: MatInst, fn: (g: Builder) => void) => void;
export type V2 = [number, number];
const Y = v3(0, 1, 0), ONE = v3(1, 1, 1);

export const M = (x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) => new Matrix4().makeTranslation(x, y, z).multiply(new Matrix4().makeRotationY(ry)).multiply(new Matrix4().makeRotationX(rx)).multiply(new Matrix4().makeRotationZ(rz));
export const pos = (m: Matrix4) => new Vector3().setFromMatrixPosition(m);
/** unit stick along +Y stretched from a to b */
export const span = (a: Vector3, b: Vector3) => { const d = b.clone().sub(a), l = d.length() || 1e-4; return new Matrix4().compose(a, new Quaternion().setFromUnitVectors(Y, d.divideScalar(l)), v3(1, l, 1)); };
/** same, without the stretching */
export const along = (a: Vector3, b: Vector3) => new Matrix4().compose(a, new Quaternion().setFromUnitVectors(Y, b.clone().sub(a).normalize()), ONE);

export class Stage {
  readonly nodes: PropNode[] = []; readonly L: number; readonly H: number; /** size against a 1.75 m person */ readonly s: number; readonly dur: number;
  /** hands taken by this set: whatever the character holds there is put away */ hands = new Set<'l' | 'r'>(); /** equipment this set brings along: the same thing carried on the back or hip is put away */ lent = new Set<string>(); /** draws the bow string itself, so that it can bend */ strung = false;
  private cache = new Map<number, Matrix4[]>(); private skins = new Map<number, Vector3[]>();
  constructor(readonly R: Rig, readonly clip: Clip, readonly low: boolean) { this.L = R.b.legLen; this.H = R.b.height; this.s = this.H / 1.75; this.dur = clip.dur; }
  /** all bones, sockets included, u = 0..1 through the clip */
  bones(u: number): Matrix4[] {
    const key = Math.round(clamp(u, 0, 1) * 480); let m = this.cache.get(key); if (m) return m; const f = solve(this.R, evalClip(this.clip, (key / 480) * this.dur)), B = this.R.b.bones; m = [];
    for (let i = 0; i < this.R.n; i++) { const p = B[i].parent, l = new Matrix4().compose(p < 0 ? f.root : i === this.R.I.pelvis ? f.pelvis : B[i].offset, f.rot[i], ONE); m[i] = p < 0 ? l : m[p].clone().multiply(l); }
    this.cache.set(key, m); return m;
  }
  bone(name: string, u: number) { return this.bones(u)[this.R.I[name]]; }
  p(name: string, u: number) { return pos(this.bone(name, u)); }
  hand(s: 'l' | 'r', u: number) { return this.p(`hand_${s}_socket`, u); }
  mid(u: number) { return this.hand('l', u).add(this.hand('r', u)).multiplyScalar(0.5); }
  /** points of the skin in the pose at u */
  skin(u: number): Vector3[] {
    const key = Math.round(u * 480); let o = this.skins.get(key); if (o) return o; const { b } = this.R, h = b.human, W = this.bones(u).map((m, i) => { const x = b.bones[i]; return m.clone().multiply(new Matrix4().compose(x.bindPos, x.bindRot, ONE).invert()); }); o = []; const step = Math.max(1, Math.floor(h.bodyVerts / 1500));
    for (let i = 0; i < h.bodyVerts; i += step) { const v = v3(b.pos[i * 3], b.pos[i * 3 + 1], b.pos[i * 3 + 2]), q = v3(); for (let k = 0; k < 4; k++) { const w = h.skinWeight[i * 4 + k]; if (w) q.addScaledVector(v.clone().applyMatrix4(W[h.skinIndex[i * 4 + k]]), w); } o.push(q); }
    this.skins.set(key, o); return o;
  }
  /** furthest the body gets along an axis, over some moments of the clip */
  reach(axis: 'x' | 'y' | 'z', sign: 1 | -1, us: number[] = [0, 0.25, 0.5, 0.75], keep: (p: Vector3) => boolean = () => true) { let r = -Infinity; for (const u of us) for (const p of this.skin(u)) if (keep(p)) r = Math.max(r, p[axis] * sign); return r * sign; }
  /** top of whatever is being sat on */
  seat(u: number) { const p = this.p('pelvis', u); return this.reach('y', -1, [u], q => Math.abs(q.z - p.z) < 0.1 * this.s && Math.abs(q.x - p.x) < 0.2 * this.s); }
  /** the spot along the path that is passed highest, and how high */
  gap(from = 0.12): { z: number; y: number } { let best = { z: 0, y: 0 }; const us = Array.from({ length: 25 }, (_, i) => i / 24), end = this.p('pelvis', 1).z, d = 0.05 * this.s; for (let i = 0; i <= 16; i++) { const z = lerp(from * this.s, end - 0.1 * this.s, i / 16), y = this.reach('y', -1, us, p => Math.abs(p.z - z) < d); if (Number.isFinite(y) && y > best.y) best = { z, y }; } return best; }
  // ---- pieces
  node(name: string, at: At | Matrix4, build: (paint: Paint) => void) {
    const parts: Part[] = []; build((m, fn) => { const g = new Builder(0, this.low); fn(g); if (g.idx.length) parts.push(g.toPart(`prop:${this.nodes.length}:${parts.length}`, name, 'equipment', { kind: m.type === 'glass' ? 'glass' : 'surface', name, mat: m }, this.low ? 14 : 38)); });
    this.nodes.push({ name, parts, at: at instanceof Matrix4 ? () => at : at });
  }
  /** something from the equipment list in the character's hand */
  held(type: string, side: 'l' | 'r' = 'r', at?: At, grow = 1) { const d = EQUIP[type], k = this.R.k * grow; this.hands.add(side); this.lent.add(type); this.node(d.label, at ?? ((_t, s) => s(`hand_${side}_socket`)), paint => d.build((i, fn) => this.strung && d.mats[i][0] === 'String' ? undefined : paint(d.mats[i][1], g => { g.push(m => m.scale(v3(k, k, k))); fn(g); g.pop(); }), this.low)); }
  rope(name: string, a: (t: number, s: Sock) => Vector3 | null, b: (t: number, s: Sock) => Vector3, r = 0.008, m = mat('linen', '#b79c6c')) { this.node(name, (t, s) => { const p = a(t, s); return p && span(p, b(t, s)); }, paint => paint(m, g => g.cyl(r, r, 1, 6))); }
}
/** eased 0..1 between two moments */
export const ease = (a: number, b: number, u: number) => smooth(a, b, u);
/** box given by its corners */
export const slab = (g: Builder, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, bevel = 0.008) => g.at((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, 0, 0, 0, () => g.box(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), bevel));
/** wheel or any round thing with its axle along X */
export const wheel = (g: Builder, x: number, y: number, z: number, r: number, w: number, n = 12) => g.at(x - w / 2, y, z, 0, 0, -Math.PI / 2, () => g.cyl(r, r, w, n, Math.min(w, r) * 0.18));

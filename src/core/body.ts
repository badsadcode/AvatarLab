/**
 * Recipe -> anatomical surface + skeleton.
 *   1. macro + detail morph targets on the base mesh
 *   2. fantasy deformers (ears, muzzle, eyes, cranium)
 *   3. proportion rig: per-bone scaling that moves joints with the flesh
 *   4. uniform scale to the exact requested height, feet on the ground
 *   5. re-pose into the chosen bind pose (A or T)
 */
import { Matrix4, Quaternion, Vector3 } from 'three';
import { Human } from './human';
import type { AnyHuman } from './base';
import { BLOCK_PROPS } from './block';
import type { Chain } from './chains';
import { frameProps } from './frames';
import type { Recipe } from './types';
import { SLIDERS, EXPRESSIONS } from './sliders';
import { clamp, smooth } from './rng';

export interface Bone {
  name: string; parent: number; socket: boolean;
  native: Vector3;       // joint position in the modelled pose
  rNat: Quaternion;      // bone frame in the modelled pose: Y runs along the bone
  q: Quaternion;         // modelled pose -> reference pose (arms straight out, legs straight down)
  offset: Vector3;       // constant local translation
  bindPos: Vector3; bindRot: Quaternion; bindE: Quaternion;
  /** part of a tentacle, tail or stalk that a creature feature added, see chains.ts */ chain?: Chain;
}
export interface BodyState {
  human: AnyHuman; recipe: Recipe;
  bones: Bone[]; boneIndex: Record<string, number>;
  pos: Float32Array;     // bind pose, metres, position-level (all base vertices incl. helpers)
  nrm: Float32Array;
  scale: number;         // decimetre -> metre factor actually applied
  headScale: number;     // extra head factor, for blend shape deltas
  height: number; legLen: number; armLen: number; hipHalf: number; chestDepth: number;
  ground: number;        // lift added for shoe soles
  /** no hands and feet to keep out of the floor: a spider, a bundle of tentacles */ limbless?: boolean;
  gone?: Set<number>;    // bones whose flesh and clothes a creature feature replaced, such as the hand where a tentacle grows
}

export const SOCKETS = ['hand_r_socket', 'hand_l_socket', 'shield_socket', 'back_socket', 'back_l_socket', 'hip_l_socket', 'hip_r_socket', 'head_socket', 'face_socket', 'chest_socket', 'belt_socket', 'shoulder_l_socket', 'shoulder_r_socket'] as const;

/** Real-world years -> MakeHuman age weights. The app only models adults. */
export function applyShape(h: Human, r: Recipe): Float32Array {
  const out = h.base.slice(), m = r.macro;
  const old = clamp((m.age - 25) / 65, 0, 1), ages: [string, number][] = [['young', 1 - old], ['old', old]];
  const genders: [string, number][] = [['female', 1 - m.gender], ['male', m.gender]];
  const tri = (v: number, lo: string, hi: string): [string, number][] => {
    const x = (v - 0.5) * 2; return x < 0 ? [[lo + 'min', -x], [lo + 'avg', 1 + x]] : [[hi + 'avg', 1 - x], [hi + 'max', x]];
  };
  const word = { min: 'min', avg: 'average', max: 'max' } as Record<string, string>;
  const fix = (a: [string, number][], s: string) => a.map(([k, w]) => [word[k] + s, w] as [string, number]);
  const mus = fix(tri(m.muscle, '', ''), 'muscle'), wei = fix(tri(m.weight, '', ''), 'weight');
  const sum = m.african + m.asian + m.european || 1;
  const hv = clamp((m.height - 172) / 28, -1, 1);
  for (const [g, gw] of genders) for (const [a, aw] of ages) {
    const ga = gw * aw; if (!ga) continue;
    for (const [rc, rw] of [['african', m.african], ['asian', m.asian], ['caucasian', m.european]] as [string, number][]) h.apply(out, `${rc}-${g}-${a}`, ga * rw / sum);
    for (const [mu, mw] of mus) for (const [we, ww] of wei) {
      const w = ga * mw * ww; if (!w) continue; const k = `${g}-${a}-${mu}-${we}`;
      h.apply(out, `universal-${k}`, w);
      if (hv) h.apply(out, `${k}-${hv < 0 ? 'min' : 'max'}height`, w * Math.abs(hv) * 0.55);
      const p = (m.proportion - 0.5) * 2; if (p) h.apply(out, `${k}-${p < 0 ? 'uncommon' : 'ideal'}proportions`, w * Math.abs(p));
      const c = (m.chest - 0.5) * 2; if (c && g === 'female') h.apply(out, `${k}-${c < 0 ? 'min' : 'max'}cup-averagefirmness`, w * Math.abs(c));
    }
  }
  // the macro targets stay close to average, so the ends of Weight and Muscle also lean on the local shapes
  const f = clamp((m.weight - 0.5) * 2, -1, 1), u = clamp((m.muscle - 0.5) * 2, -1, 1), F = Math.max(0, f), T = Math.max(0, -f), U = Math.max(0, u);
  const push: Record<string, number> = { belly: 0.62 * F, waist: 0.75 * F - 0.08 * T, hips: 0.55 * F - 0.2 * T, glutes: 0.4 * F, torsoDepth: 0.45 * F - 0.12 * T, ulegF: 0.85 * F - 0.4 * T, uarmF: 0.85 * F - 0.4 * T, hFat: 0.6 * F - 0.2 * T, neckD: 0.5 * F, neckC: 0.45 * F + 0.35 * U, uarmM: 0.6 * U, deltM: 0.55 * U, larmM: 0.45 * U, ulegM: 0.45 * U, llegM: 0.4 * U, lats: 0.5 * U, pecs: 0.4 * U, vshape: 0.35 * U * (1 - F) };
  for (const s of SLIDERS) {
    if (!s.t) continue; const v = (r.morph[s.id] ?? 0) + (push[s.id] ?? 0); if (!v) continue;
    const t = v < 0 ? s.t[0] : s.t[1]; if (!t) continue; const w = Math.abs(v) * (s.k ?? 1);
    if (t.startsWith('?')) { h.apply(out, 'l' + t.slice(1), w); h.apply(out, 'r' + t.slice(1), w); } else h.apply(out, t, w);
  }
  fantasyDeform(h, r, out);
  for (const e of EXPRESSIONS) { const v = r.expression[e.id]; if (v) for (const [t, w] of e.parts) h.apply(out, t, v * w); }
  return out;
}

let earMask: Float32Array | null = null;
function fantasyDeform(h: Human, r: Recipe, p: Float32Array) {
  const P = r.prop, ear = P.earPoint || 0, sweep = P.earOut || 0;
  if (ear > 0) {
    earMask ??= h.targetMask(['l-ear-scale-incr', 'r-ear-scale-incr', 'l-ear-scale-vert-incr', 'r-ear-scale-vert-incr']);
    for (const s of [1, -1]) {
      let y0 = 1e9, y1 = -1e9, zc = 0, c = 0;
      for (let i = 0; i < h.bodyVerts; i++) if (earMask[i] > 0.12 && h.base[i * 3] * s > 0) { const y = p[i * 3 + 1]; y0 = Math.min(y0, y); y1 = Math.max(y1, y); zc += p[i * 3 + 2]; c++; }
      zc /= c || 1;
      for (let i = 0; i < h.bodyVerts; i++) {
        if (earMask[i] <= 0.12 || h.base[i * 3] * s <= 0) continue;
        const t = clamp((p[i * 3 + 1] - y0) / (y1 - y0), 0, 1), k = Math.pow(smooth(0.35, 1.0, t), 1.6) * smooth(0.12, 0.4, earMask[i]) * ear;
        const L = 0.95; // decimetres at full strength
        p[i * 3] += s * k * L * (0.35 + 1.0 * sweep); p[i * 3 + 1] += k * L * (1.0 - 0.72 * sweep); p[i * 3 + 2] -= k * L * 0.45;
        p[i * 3 + 2] += (zc - p[i * 3 + 2]) * k * 0.55; // taper towards a point
      }
    }
  }
  const eyeC = ['l', 'r'].map(s => Human.mean(p, h.cube(`joint-${s}-eye`)));
  const mouth = Human.mean(p, h.cube('joint-mouth'));
  const big = P.eyeBig || 0, snout = P.snout || 0, cr = P.cranium || 0;
  if (!big && !snout && !cr) return;
  const eyeY = eyeC[0][1], eyeZ = eyeC[0][2], jawY = mouth[1];
  const hIdx = h.fields.headW;
  for (let i = 0; i < h.n; i++) {
    if (hIdx[i] < 0.05) continue; const hw = hIdx[i];
    let x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2];
    if (big) { const e = eyeC[x > 0 ? 0 : 1], dx = x - e[0], dy = y - e[1], dz = z - e[2], d = Math.hypot(dx, dy, dz), f = 1 + big * 0.85 * (1 - smooth(0.12, 0.62, d)); x = e[0] + dx * f + (x > 0 ? 1 : -1) * big * 0.05; y = e[1] + dy * f; z = e[2] + dz * (1 + (f - 1) * 0.55); }
    if (snout) { const front = smooth(eyeZ - 0.4, eyeZ + 0.35, z), v = Math.exp(-(((y - (jawY + 0.12)) / 0.42) ** 2)), k = front * v * snout * hw; z += k * 0.75; x *= 1 - k * 0.12; y -= k * 0.1; }
    if (cr) { const k = smooth(eyeY - 0.1, eyeY + 0.9, y) * cr * hw; x *= 1 + k * 0.42; y += (y - eyeY) * k * 0.42; z = (z - 0) * (1 + k * 0.25) - k * 0.12; }
    p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z;
  }
}

const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
const basis = (y: Vector3, zHint: Vector3) => {
  const yy = y.clone().normalize(), x = yy.clone().cross(zHint).normalize(), z = x.clone().cross(yy);
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, yy, z));
};

export function evaluateBody(h: AnyHuman, r: Recipe, soleLift = 0): BodyState {
  const nb = h.bones.length, I = h.boneIndex, blk = h.kind === 'block' ? h.shape(r) : null, p = blk ? blk.pos : applyShape(h as Human, r);
  const jp = h.bones.map(b => (blk ? new Vector3(...blk.joint(b.name)) : b.head ? new Vector3(...Human.mean(p, b.head)) : new Vector3())); jp[0].set(0, 0, 0);
  if (!blk) jp[I.jaw] = new Vector3(0, jp[I.head].y * 0.55 + jp[I.eye_l].y * 0.45, jp[I.head].z * 0.65 + jp[I.eye_l].z * 0.35); // hinge just in front of the ears
  const tail = (i: number) => { const b = h.bones[i];
    const child: Record<string, string> = { pelvis: 'spine_01', spine_01: 'spine_02', spine_02: 'spine_03', spine_03: 'neck_01', neck_01: 'head' };
    if (child[b.name]) return jp[I[child[b.name]]].clone();
    if (b.name === 'head') return jp[i].clone().add(Y);
    if (b.name === 'jaw') return jp[i].clone().add(new Vector3(0, -0.4, 1));
    if (b.name.startsWith('eye')) return jp[i].clone().add(Z);
    if (blk) { const t = blk.tail(b.name); if (t) return new Vector3(...t); const kid = h.bones.findIndex(x => x.parent === b.name && !/^(thumb|index|ring|pinky)_01/.test(x.name)); return kid > 0 ? jp[kid].clone() : jp[i].clone().add(Y); }
    return b.tail ? new Vector3(...Human.mean(p, b.tail)) : jp[i].clone().add(Y); };
  // modelled bone frames
  const isArm = (n: string) => /^(clavicle|upperarm|lowerarm|hand|index|middle|ring|pinky|thumb)/.test(n);
  const rNat = h.bones.map((b, i) => {
    if (!b.parent) return new Quaternion();
    const d = tail(i).sub(jp[i]); if (d.lengthSq() < 1e-8) d.set(0, 1, 0);
    if (isArm(b.name)) { const s = b.name.slice(-1); // Z = back of the hand, so X is the finger hinge
      const lat = jp[I['index_01_' + s]].clone().sub(jp[I['pinky_01_' + s]]); const fwd = jp[I['middle_01_' + s]].clone().sub(jp[I['hand_' + s]]);
      const up = lat.clone().cross(fwd).multiplyScalar(s === 'l' ? 1 : -1); return basis(d, /^(clavicle|upperarm)/.test(b.name) ? Y : up); }
    if (/^(foot|ball)/.test(b.name)) return basis(d, Y);
    if (b.name.startsWith('eye')) return basis(d, Y);
    return basis(d, Z);
  });
  // ---- proportion rig
  const own = frameProps(r.features), P: Record<string, number> = blk || own ? { ...r.prop } : r.prop; if (blk) for (const k in BLOCK_PROPS) P[k] = (P[k] || 0) + BLOCK_PROPS[k]; if (own) for (const k in own) P[k] = (P[k] || 0) + own[k];
  const f = (k: string, s: number) => Math.exp((P[k] || 0) * s);
  const M: Float32Array[] = [], np = jp.map(v => v.clone());
  const asym = P.asymArm || 0;
  const A = h.bones.map((b, i) => {
    const n = b.name, S = new Matrix4(), local = (len: number, th: number) => { const R = new Matrix4().makeRotationFromQuaternion(rNat[i]); return R.clone().multiply(S.makeScale(th, len, th)).multiply(R.clone().transpose()); };
    const side = n.endsWith('_r') ? 1 + 0.55 * asym : 1 - 0.18 * asym;
    if (n === 'pelvis') return new Matrix4().makeScale(f('hipW', 0.3), 1, f('hipW', 0.12));
    if (n === 'spine_01') return new Matrix4().makeScale(f('waistW', 0.3), f('torsoLen', 0.3), f('waistW', 0.3));
    if (n === 'spine_02') return new Matrix4().makeScale(f('waistW', 0.15) * f('chestW', 0.18), f('torsoLen', 0.3), f('waistW', 0.15) * f('chestD', 0.18));
    if (n === 'spine_03') return new Matrix4().makeScale(f('chestW', 0.35), f('torsoLen', 0.25), f('chestD', 0.35));
    if (n === 'neck_01') return new Matrix4().makeScale(f('neckThick', 0.4), f('neckLen', 0.6), f('neckThick', 0.4));
    if (/^(head|jaw|eye)/.test(n)) { const s = f('headSize', 0.4); return new Matrix4().makeScale(s, s, s); }
    if (n.startsWith('clavicle')) return local(f('shoulderW', 0.45), 1);
    if (n.startsWith('upperarm')) return local(f('armLen', 0.35), f('armThick', 0.4) * side);
    if (n.startsWith('lowerarm')) return local(f('armLen', 0.35), f('foreThick', 0.4) * side);
    if (/^(hand|index|middle|ring|pinky|thumb)/.test(n)) { const s = f('handSize', 0.4) * side; return new Matrix4().makeScale(s, s, s); }
    if (n.startsWith('thigh')) return local(f('legLen', 0.35), f('thighThick', 0.35));
    if (n.startsWith('calf')) return local(f('legLen', 0.35), f('calfThick', 0.35));
    if (/^(foot|ball)/.test(n)) { const s = f('footSize', 0.4); return new Matrix4().makeScale(s, s, s); }
    return new Matrix4();
  });
  for (let i = 0; i < nb; i++) {
    const par = h.bones[i].parent ? I[h.bones[i].parent] : -1;
    if (par > 0) np[i] = jp[i].clone().sub(jp[par]).applyMatrix4(A[par]).add(np[par]);
    M[i] = affine(A[i], jp[i], np[i]);
  }
  if (Object.keys(P).some(k => P[k])) skin(p, h.skinIndex, h.skinWeight, M, p);
  // ---- exact height, grounded
  let y0 = 1e9, y1 = -1e9, cx = 0;
  for (let i = 0; i < h.bodyVerts; i++) { const y = p[i * 3 + 1]; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const top = earless(h, p); y1 = top;
  const s = r.macro.height / 100 / (y1 - y0);
  const pz = np[I.pelvis].z; cx = 0;
  for (let i = 0; i < h.n; i++) { p[i * 3] = (p[i * 3] - cx) * s; p[i * 3 + 1] = (p[i * 3 + 1] - y0) * s + soleLift; p[i * 3 + 2] = (p[i * 3 + 2] - pz) * s; }
  for (const v of np) { v.set(v.x * s, (v.y - y0) * s + soleLift, (v.z - pz) * s); } np[0].set(0, 0, 0);

  // ---- reference pose rotations
  const q = h.bones.map(() => new Quaternion());
  for (const [sd, sg] of [['l', 1], ['r', -1]] as const) {
    const ax = X.clone().multiplyScalar(sg), g = (n: string) => np[I[`${n}_${sd}`]];
    const qu = new Quaternion().setFromUnitVectors(g('lowerarm').clone().sub(g('upperarm')).normalize(), ax);
    const fd = g('hand').clone().sub(g('lowerarm')).normalize().applyQuaternion(qu);
    const qf = new Quaternion().setFromUnitVectors(fd, ax).multiply(qu);
    const hd = g('middle_01').clone().sub(g('hand')).normalize(), lat = g('index_01').clone().sub(g('pinky_01')).normalize();
    const up = lat.clone().cross(hd).multiplyScalar(sg).normalize(), la = hd.clone().cross(up).multiplyScalar(sg).normalize();
    const Bn = new Matrix4().makeBasis(hd, up, la.clone().multiplyScalar(1)), Br = new Matrix4().makeBasis(ax, Y, Z);
    const fixDet = (m: Matrix4) => m; // both bases share handedness, so the product is a pure rotation
    const qh = new Quaternion().setFromRotationMatrix(fixDet(Br).multiply(fixDet(Bn).transpose()));
    h.bones.forEach((b, i) => { if (!b.name.endsWith('_' + sd)) return;
      if (b.name.startsWith('upperarm')) q[i] = qu; else if (b.name.startsWith('lowerarm')) q[i] = qf; else if (/^(hand|index|middle|ring|pinky|thumb)/.test(b.name)) q[i] = qh; });
    const dn = Y.clone().negate();
    q[I['thigh_' + sd]] = new Quaternion().setFromUnitVectors(g('calf').clone().sub(g('thigh')).normalize(), dn);
    q[I['calf_' + sd]] = new Quaternion().setFromUnitVectors(g('foot').clone().sub(g('calf')).normalize(), dn);
    const fv = g('ball').clone().sub(g('foot')); const yaw = new Quaternion().setFromAxisAngle(Y, -Math.atan2(fv.x, fv.z));
    q[I['foot_' + sd]] = yaw; q[I['ball_' + sd]] = yaw.clone();
  }
  // ---- bones + sockets
  // hips 4 mm behind the root's axis: Blender's FBX importer glues a child to its parent when they line up exactly, and then drops the child's movement
  np[I.pelvis] = np[I.pelvis].clone().add(new Vector3(0, 0, -0.004));
  const bones: Bone[] = h.bones.map((b, i) => ({ name: b.name, parent: b.parent ? I[b.parent] : -1, socket: false, native: np[i], rNat: rNat[i], q: q[i], offset: new Vector3(), bindPos: new Vector3(), bindRot: new Quaternion(), bindE: new Quaternion() }));
  const boneIndex: Record<string, number> = { ...I };
  const addSocket = (name: string, parent: string, pos: Vector3, refY = Y, refZ = Z) => {
    const pi = I[parent], refRot = basis(refY, refZ); boneIndex[name] = bones.length;
    bones.push({ name, parent: pi, socket: true, native: pos, rNat: q[pi].clone().invert().multiply(refRot), q: q[pi].clone(), offset: new Vector3(), bindPos: new Vector3(), bindRot: new Quaternion(), bindE: new Quaternion() });
  };
  for (const [sd, sg] of [['r', -1], ['l', 1]] as const) {
    const g = (n: string) => np[I[`${n}_${sd}`]], k = g('index_01').clone().add(g('pinky_01')).add(g('middle_01')).add(g('ring_01')).multiplyScalar(0.25), len = k.distanceTo(g('hand'));
    const down = Y.clone().negate().applyQuaternion(q[I['hand_' + sd]].clone().invert());
    addSocket(`hand_${sd}_socket`, `hand_${sd}`, g('hand').clone().lerp(k, 0.93).addScaledVector(down, len * 0.34), Z, X.clone().multiplyScalar(sg));
  }
  const bodyBox = (bone: string, dir: Vector3, dy = 0, span = 0.03) => { // surface point from a joint along dir
    const c = np[I[bone]].clone().add(new Vector3(0, dy, 0)); let best = 0;
    for (let i = 0; i < h.bodyVerts; i++) { if (h.fields.armW[i] > 0.05) continue; if (Math.abs(p[i * 3 + 1] - c.y) > span * 1.5) continue; const x = p[i * 3] - c.x, z = p[i * 3 + 2] - c.z, d = x * dir.x + z * dir.z, off = Math.abs(x * dir.z - z * dir.x); if (off < span * 1.6 && d > best) best = d; }
    return c.addScaledVector(dir, best); };
  { const g = (n: string) => np[I[n]], mid = g('lowerarm_l').clone().lerp(g('hand_l'), 0.6), out = Y.clone().applyQuaternion(q[I.lowerarm_l].clone().invert());
  /** how far the forearm bulges past its axis, plus room for a sleeve: the shield has to clear all of it */
  const armOut = (c: Vector3, dir: Vector3) => { let best = 0; for (let i = 0; i < h.bodyVerts; i++) { let w = 0; for (let k = 0; k < 4; k++) if (h.skinIndex[i * 4 + k] === I.lowerarm_l) w += h.skinWeight[i * 4 + k]; if (w > 0.45) best = Math.max(best, (p[i * 3] - c.x) * dir.x + (p[i * 3 + 1] - c.y) * dir.y + (p[i * 3 + 2] - c.z) * dir.z); } return best + 0.012; };
    addSocket('shield_socket', 'lowerarm_l', mid.addScaledVector(out, armOut(mid, out)), Z, Y); }
  const back = Z.clone().negate(), H = r.macro.height / 175;
  addSocket('back_socket', 'spine_03', bodyBox('spine_03', back, 0.06 * H), Y, back);
  addSocket('back_l_socket', 'spine_03', bodyBox('spine_03', back, 0.06 * H).add(new Vector3(0.08 * H, 0, 0)), Y, back);
  addSocket('hip_l_socket', 'pelvis', bodyBox('pelvis', X, 0.02), Y, X); addSocket('hip_r_socket', 'pelvis', bodyBox('pelvis', X.clone().negate(), 0.02), Y, X.clone().negate());
  addSocket('head_socket', 'head', new Vector3(0, (top - y0) * s + soleLift, np[I.head].z)); 
  const ey = np[I.eye_l].clone().add(np[I.eye_r]).multiplyScalar(0.5); addSocket('face_socket', 'head', ey);
  addSocket('chest_socket', 'spine_03', bodyBox('spine_03', Z, 0.03 * H)); addSocket('belt_socket', 'pelvis', bodyBox('pelvis', Z, 0.05 * H));
  addSocket('shoulder_l_socket', 'clavicle_l', np[I.upperarm_l].clone().add(new Vector3(0, 0.05 * H, 0))); addSocket('shoulder_r_socket', 'clavicle_r', np[I.upperarm_r].clone().add(new Vector3(0, 0.05 * H, 0)));

  for (const b of bones) if (b.parent >= 0) { const pb = bones[b.parent]; b.offset.copy(b.native).sub(pb.native).applyQuaternion(pb.rNat.clone().invert()); }
  // ---- bind pose: legs as modelled, arms at 0 (T) or 45 (A) degrees
  const drop = r.bindPose === 'T' ? 0 : Math.PI / 4;
  bones.forEach((b, i) => {
    const sd = b.name.replace('_socket', '').slice(-2), arm = /^(upperarm|lowerarm|hand|index|middle|ring|pinky|thumb|shield)/.test(b.name);
    if (arm) { const left = sd === '_l' || b.name.startsWith('shield'); b.bindE.setFromAxisAngle(Z, left ? -drop : drop).multiply(b.q); }
    b.bindRot.copy(b.bindE).multiply(b.rNat);
    if (b.parent < 0) b.bindPos.copy(b.native); else b.bindPos.copy(b.offset).applyQuaternion(bones[b.parent].bindRot).add(bones[b.parent].bindPos);
  });
  const Mb = h.bones.map((_, i) => affine(new Matrix4().makeRotationFromQuaternion(bones[i].bindE), bones[i].native, bones[i].bindPos));
  skin(p, h.skinIndex, h.skinWeight, Mb, p);
  const nrm = quadNormals(p, h.bodyQuads, h.n);
  let cd = 0; for (let i = 0; i < h.bodyVerts; i++) if (h.fields.armW[i] < 0.05 && Math.abs(p[i * 3 + 1] - bones[I.spine_03].bindPos.y) < 0.06) cd = Math.max(cd, p[i * 3 + 2]);
  const thigh = bones[I.thigh_l], calf = bones[I.calf_l], foot = bones[I.foot_l], ua = bones[I.upperarm_l], la = bones[I.lowerarm_l], ha = bones[I.hand_l];
  return { human: h, recipe: r, bones, boneIndex, pos: p, nrm, scale: s, headScale: f('headSize', 0.4), height: r.macro.height / 100, ground: soleLift,
    legLen: thigh.native.distanceTo(calf.native) + calf.native.distanceTo(foot.native), armLen: ua.native.distanceTo(la.native) + la.native.distanceTo(ha.native), hipHalf: Math.abs(thigh.native.x), chestDepth: cd };
}
/** top of the skull ignoring long pointed ears */
function earless(h: AnyHuman, p: Float32Array) { let t = -1e9; for (let i = 0; i < h.bodyVerts; i++) if (Math.abs(h.base[i * 3]) < 0.5 && p[i * 3 + 1] > t) t = p[i * 3 + 1]; return t; }

/** v -> A (v - from) + to, packed 3x4 */
export function affine(A: Matrix4, from: Vector3, to: Vector3) {
  const e = A.elements, t = from.clone().applyMatrix4(A).negate().add(to);
  return new Float32Array([e[0], e[4], e[8], t.x, e[1], e[5], e[9], t.y, e[2], e[6], e[10], t.z]);
}
export function skin(src: Float32Array, si: ArrayLike<number>, sw: Float32Array, M: Float32Array[], out: Float32Array) {
  const n = src.length / 3;
  for (let i = 0; i < n; i++) {
    const x = src[i * 3], y = src[i * 3 + 1], z = src[i * 3 + 2]; let ox = 0, oy = 0, oz = 0;
    for (let k = 0; k < 4; k++) { const w = sw[i * 4 + k]; if (!w) continue; const m = M[si[i * 4 + k]];
      ox += w * (m[0] * x + m[1] * y + m[2] * z + m[3]); oy += w * (m[4] * x + m[5] * y + m[6] * z + m[7]); oz += w * (m[8] * x + m[9] * y + m[10] * z + m[11]); }
    out[i * 3] = ox; out[i * 3 + 1] = oy; out[i * 3 + 2] = oz;
  }
}
export function quadNormals(p: Float32Array, quads: ArrayLike<number>, n: number) {
  const o = new Float32Array(n * 3);
  for (let i = 0; i < quads.length; i += 4) {
    const a = quads[i] * 3, b = quads[i + 1] * 3, c = quads[i + 2] * 3, d = quads[i + 3] * 3;
    const ux = p[c] - p[a], uy = p[c + 1] - p[a + 1], uz = p[c + 2] - p[a + 2], vx = p[d] - p[b], vy = p[d + 1] - p[b + 1], vz = p[d + 2] - p[b + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const k of [a, b, c, d]) { o[k] += x; o[k + 1] += y; o[k + 2] += z; }
  }
  return normalizeAll(o);
}
export function normalizeAll(o: Float32Array) { for (let i = 0; i < o.length; i += 3) { const l = Math.hypot(o[i], o[i + 1], o[i + 2]) || 1; o[i] /= l; o[i + 1] /= l; o[i + 2] /= l; } return o; }
export function triNormals(p: Float32Array, idx: ArrayLike<number>) {
  const o = new Float32Array(p.length);
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const k of [a, b, c]) { o[k] += x; o[k + 1] += y; o[k + 2] += z; }
  }
  return normalizeAll(o);
}

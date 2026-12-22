/** Loads the compiled CC0 human data pack and derives per-vertex region fields used by clothing, hair and skin. */
import { gunzipSync } from 'fflate';

export interface BoneDef { name: string; parent: string; head?: number[]; tail?: number[] | null }
interface Meta {
  vertexCount: number; arrays: Record<string, { off: number; len: number; type: string }>;
  bones: BoneDef[]; targets: Record<string, number>; cubes: Record<string, number[]>;
}
export interface SubMesh { src: Uint16Array; uv: Float32Array; quads: Uint16Array }
export interface Fields {
  armW: Float32Array;    // total arm weight (upperarm..fingers)
  shoulderW: Float32Array; // upperarm and below
  armT: Float32Array;    // 0 shoulder, 1 elbow, 2 wrist, 3 finger tips; -1 off the arm
  legT: Float32Array;    // 0 hip, 1 knee, 2 ankle, >2 foot; -1 off the legs
  headW: Float32Array;
  neckW: Float32Array;
}

export class Human {
  readonly kind = 'anatomic' as const;
  readonly n: number;
  readonly base: Float32Array;
  readonly bones: BoneDef[];
  readonly boneIndex: Record<string, number> = {};
  readonly skinIndex: Uint8Array;
  readonly skinWeight: Float32Array;
  readonly mesh: Record<'body' | 'cloth' | 'tights' | 'skirt' | 'hair' | 'teeth' | 'tongue' | 'lashes' | 'eyes', SubMesh>;
  readonly fields: Fields;
  readonly bodyVerts = 13380;
  /** position-level adjacency of the body surface */
  readonly bodyQuads: Uint16Array;

  constructor(private meta: Meta, private buf: ArrayBuffer) {
    this.n = meta.vertexCount;
    this.base = this.arr('positions') as Float32Array;
    this.bones = meta.bones;
    meta.bones.forEach((b, i) => (this.boneIndex[b.name] = i));
    this.skinIndex = this.arr('skinIndex') as Uint8Array;
    this.skinWeight = this.arr('skinWeight') as Float32Array;
    const m: any = {};
    for (const k of ['body', 'tights', 'skirt', 'hair', 'teeth', 'tongue', 'lashes', 'eyes'])
      m[k] = { src: this.arr(k + '.src'), uv: this.arr(k + '.uv'), quads: this.arr(k + '.quads') };
    m.cloth = m.body; this.mesh = m;
    const q = this.mesh.body.quads, s = this.mesh.body.src;
    this.bodyQuads = new Uint16Array(q.length); for (let i = 0; i < q.length; i++) this.bodyQuads[i] = s[q[i]];
    this.fields = computeFields(this, b => Human.mean(this.base, this.cube(FIELD_JOINTS[b.slice(0, -2)].replace('?', b.slice(-1)))));
  }
  static fromBytes(json: string, gz: Uint8Array) {
    const raw = gz[0] === 0x1f && gz[1] === 0x8b ? gunzipSync(gz) : gz;
    const b = raw.byteOffset % 4 === 0 && raw.byteLength === raw.buffer.byteLength ? raw.buffer : raw.slice().buffer;
    return new Human(JSON.parse(json), b as ArrayBuffer);
  }
  arr(name: string): Float32Array | Uint16Array | Int16Array | Uint8Array {
    const a = this.meta.arrays[name];
    if (!a) throw new Error('missing array ' + name);
    const C = ({ float32: Float32Array, uint16: Uint16Array, int16: Int16Array, uint8: Uint8Array } as any)[a.type];
    return new C(this.buf, a.off, a.len);
  }
  hasTarget(n: string) { return n in this.meta.targets; }
  targetNames() { return Object.keys(this.meta.targets); }
  target(n: string) { return { ids: this.arr(`t:${n}:i`) as Uint16Array, d: this.arr(`t:${n}:d`) as Int16Array }; }
  /** out += target * w. Units: decimetres. */
  apply(out: Float32Array, n: string, w: number) {
    if (!w || !(n in this.meta.targets)) return;
    const { ids, d } = this.target(n), k = w / 1000;
    for (let i = 0, j = 0; i < ids.length; i++, j += 3) { const o = ids[i] * 3; out[o] += d[j] * k; out[o + 1] += d[j + 1] * k; out[o + 2] += d[j + 2] * k; }
  }
  cube(name: string) { return this.meta.cubes[name]; }
  static mean(p: Float32Array, ids: number[]): [number, number, number] {
    let x = 0, y = 0, z = 0; for (const i of ids) { x += p[i * 3]; y += p[i * 3 + 1]; z += p[i * 3 + 2]; }
    return [x / ids.length, y / ids.length, z / ids.length];
  }
  /** per-vertex displacement magnitude of a target, normalised to 0..1: handy as a ready-made anatomical mask */
  targetMask(names: string[]) {
    const m = new Float32Array(this.n);
    for (const n of names) { if (!this.hasTarget(n)) continue; const { ids, d } = this.target(n); let mx = 0; const t = new Float32Array(ids.length);
      for (let i = 0; i < ids.length; i++) { t[i] = Math.hypot(d[i * 3], d[i * 3 + 1], d[i * 3 + 2]); mx = Math.max(mx, t[i]); }
      for (let i = 0; i < ids.length; i++) m[ids[i]] = Math.max(m[ids[i]], t[i] / mx); }
    return m;
  }
}
const FIELD_JOINTS: Record<string, string> = { upperarm: 'joint-?-shoulder', lowerarm: 'joint-?-elbow', hand: 'joint-?-hand', middle_tip: 'joint-?-finger-3-4', thigh: 'joint-?-upper-leg', calf: 'joint-?-knee', foot: 'joint-?-ankle', toe: 'joint-?-foot-2' };
/** scalar fields along limbs, measured in neutral space */
export function computeFields(self: Pick<Human, 'n' | 'bones' | 'base' | 'skinIndex' | 'skinWeight'>, J: (b: string) => number[]): Fields {
    const n = self.n, f = () => new Float32Array(n), F: Fields = { armW: f(), shoulderW: f(), armT: f().fill(-1), legT: f().fill(-1), headW: f(), neckW: f() };
    const isArm = self.bones.map(b => /^(upperarm|lowerarm|hand|index|middle|ring|pinky|thumb)/.test(b.name));
    const isLeg = self.bones.map(b => /^(thigh|calf|foot|ball)/.test(b.name));
    const isHead = self.bones.map(b => /^(head|jaw|eye)/.test(b.name)), isNeck = self.bones.map(b => b.name === 'neck_01');
    const chains: Record<string, number[][][]> = {};
    for (const s of ['l', 'r']) chains[s] = [['upperarm_', 'lowerarm_', 'hand_', 'middle_tip_'].map(n => J(n + s)), ['thigh_', 'calf_', 'foot_', 'toe_'].map(n => J(n + s))];
    const along = (p: number[], c: number[][]) => { // nearest param on polyline, extrapolated at the start
      let best = 1e9, bt = 0;
      for (let i = 0; i < c.length - 1; i++) {
        const d = [0, 1, 2].map(k => c[i + 1][k] - c[i][k]), L = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
        let t = ((p[0] - c[i][0]) * d[0] + (p[1] - c[i][1]) * d[1] + (p[2] - c[i][2]) * d[2]) / L;
        const tc = Math.max(i === 0 ? -1 : 0, Math.min(i === c.length - 2 ? 2 : 1, t));
        const e = [0, 1, 2].reduce((a, k) => a + (p[k] - c[i][k] - d[k] * tc) ** 2, 0);
        if (e < best) { best = e; bt = i + tc; }
      } return bt; };
    for (let i = 0; i < n; i++) {
      let a = 0, l = 0;
      for (let k = 0; k < 4; k++) { const b = self.skinIndex[i * 4 + k], w = self.skinWeight[i * 4 + k]; if (isArm[b]) a += w; if (isLeg[b]) l += w; if (isHead[b]) F.headW[i] += w; if (isNeck[b]) F.neckW[i] += w; }
      F.armW[i] = a; F.shoulderW[i] = a;
      const p = [self.base[i * 3], self.base[i * 3 + 1], self.base[i * 3 + 2]], s = p[0] >= 0 ? 'l' : 'r';
      if (a > 0.02) F.armT[i] = along(p, chains[s][0]);
      if (l > 0.02 && a < 0.5) F.legT[i] = along(p, chains[s][1]);
    }
    return F;
  }

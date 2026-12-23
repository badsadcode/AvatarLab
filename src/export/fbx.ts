/** Binary FBX 7.4 writer. Centimetres, Y up, one animation stack per clip, embedded textures. */
import { Euler, Quaternion } from 'three';
import { zlibSync } from 'fflate';
import { imagesOf, materialsOf, type XMesh, type XScene } from './model';

// ---- node tree ------------------------------------------------------------------------------
type Prop = { t: string; v: any };
interface Node { n: string; p: Prop[]; c: Node[] }
const I = (v: number): Prop => ({ t: 'I', v }), L = (v: number): Prop => ({ t: 'L', v }), D = (v: number): Prop => ({ t: 'D', v }), S = (v: string): Prop => ({ t: 'S', v }), R = (v: Uint8Array): Prop => ({ t: 'R', v }), B = (v: boolean): Prop => ({ t: 'C', v });
const dA = (v: ArrayLike<number>): Prop => ({ t: 'd', v }), iA = (v: ArrayLike<number>): Prop => ({ t: 'i', v }), lA = (v: ArrayLike<number>): Prop => ({ t: 'l', v }), fA = (v: ArrayLike<number>): Prop => ({ t: 'f', v });
const N = (n: string, p: Prop[] = [], c: Node[] = []): Node => ({ n, p, c });
/** Properties70 rows */
const props = (rows: Prop[][]) => N('Properties70', [], rows.map(r => N('P', r)));
const pd = (name: string, type: string, sub: string, flags: string, ...v: Prop[]) => [S(name), S(type), S(sub), S(flags), ...v];
const obj = (name: string, cls: string) => S(`${name}\x00\x01${cls}`);

class Out {
  b = new Uint8Array(1 << 20); v = new DataView(this.b.buffer); o = 0;
  need(n: number) { if (this.o + n <= this.b.length) return; let s = this.b.length; while (s < this.o + n) s *= 2; const b = new Uint8Array(s); b.set(this.b.subarray(0, this.o)); this.b = b; this.v = new DataView(b.buffer); }
  u8(x: number) { this.need(1); this.b[this.o++] = x; } u32(x: number) { this.need(4); this.v.setUint32(this.o, x, true); this.o += 4; }
  raw(x: Uint8Array) { this.need(x.length); this.b.set(x, this.o); this.o += x.length; }
}
const enc = new TextEncoder();
function prop(o: Out, { t, v }: Prop) {
  o.u8(t.charCodeAt(0)); o.need(16);
  if (t === 'I') { o.v.setInt32(o.o, v, true); o.o += 4; } else if (t === 'L') { o.v.setBigInt64(o.o, BigInt(v), true); o.o += 8; } else if (t === 'D') { o.v.setFloat64(o.o, v, true); o.o += 8; } else if (t === 'C') o.u8(v ? 1 : 0);
  else if (t === 'S' || t === 'R') { const b: Uint8Array = t === 'S' ? enc.encode(v) : v; o.u32(b.length); o.raw(b); }
  else { const a = v as ArrayLike<number>, w = t === 'd' || t === 'l' ? 8 : 4, b = new Uint8Array(a.length * w), dv = new DataView(b.buffer);
    for (let i = 0; i < a.length; i++) { if (t === 'd') dv.setFloat64(i * 8, a[i], true); else if (t === 'f') dv.setFloat32(i * 4, a[i], true); else if (t === 'i') dv.setInt32(i * 4, a[i], true); else dv.setBigInt64(i * 8, BigInt(a[i]), true); }
    const z = b.length > 256 ? zlibSync(b, { level: 4 }) : null; o.u32(a.length); o.u32(z ? 1 : 0); o.u32(z ? z.length : b.length); o.raw(z ?? b); }
}
function write(o: Out, n: Node) {
  const at = o.o; o.u32(0); o.u32(n.p.length); o.u32(0); const name = enc.encode(n.n); o.u8(name.length); o.raw(name);
  const p0 = o.o; n.p.forEach(p => prop(o, p)); o.v.setUint32(at + 8, o.o - p0, true);
  if (n.c.length || !n.p.length) { n.c.forEach(c => write(o, c)); o.raw(new Uint8Array(13)); } o.v.setUint32(at, o.o, true);
}

// ---- scene -> objects -----------------------------------------------------------------------
const TICK = 46186158000, CM = 100, DEG = 180 / Math.PI, q0 = new Quaternion(), e0 = new Euler();
const eul = (q: ArrayLike<number>, at = 0): [number, number, number] => { e0.setFromQuaternion(q0.set(q[at], q[at + 1], q[at + 2], q[at + 3]).normalize(), 'ZYX'); return [e0.x * DEG, e0.y * DEG, e0.z * DEG]; };
/** the euler triple closest to the previous key: either solution, plus any number of full turns */
function near(e: [number, number, number], p: [number, number, number]): [number, number, number] {
  const wrap = (x: number, r: number) => x + Math.round((r - x) / 360) * 360, a = e.map((x, i) => wrap(x, p[i])), b = [e[0] + 180, 180 - e[1], e[2] + 180].map((x, i) => wrap(x, p[i])), d = (x: number[]) => x.reduce((s, y, i) => s + Math.abs(y - p[i]), 0);
  return (d(a) <= d(b) + 1e-6 ? a : b) as [number, number, number];
}
const matCm = (m: Float32Array) => { const o = Array.from(m); o[12] *= CM; o[13] *= CM; o[14] *= CM; return o; };
const invert = (m: number[]) => { const o = new Array(16).fill(0); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[c * 4 + r] = m[r * 4 + c]; for (let r = 0; r < 3; r++) o[12 + r] = -(m[r * 4] * m[12] + m[r * 4 + 1] * m[13] + m[r * 4 + 2] * m[14]); o[15] = 1; return o; };

export function writeFBX(s: XScene, o: { fps?: number; texturePath?: string } = {}): Uint8Array {
  let next = 100000; const id = () => ++next, objects: Node[] = [], links: Node[] = [], count: Record<string, number> = {}, add = (type: string, n: Node) => { objects.push(n); count[type] = (count[type] ?? 0) + 1; };
  const oo = (a: number, b: number) => links.push(N('C', [S('OO'), L(a), L(b)])), op = (a: number, b: number, p: string) => links.push(N('C', [S('OP'), L(a), L(b), S(p)]));
  // skeleton
  const boneId = s.bones.map(() => id());
  let figure = 0; if (s.figure && s.bones.length) { figure = id(); const at = id(), k = s.figure.scale; add('NodeAttribute', N('NodeAttribute', [L(at), obj('Figure', 'NodeAttribute'), S('Null')], [N('TypeFlags', [S('Null')])])); add('Model', N('Model', [L(figure), obj('Figure', 'Model'), S('Null')], [N('Version', [I(232)]), props([pd('InheritType', 'enum', '', '', I(1)), pd('DefaultAttributeIndex', 'int', 'Integer', '', I(0)), pd('Lcl Translation', 'Lcl Translation', '', 'A', D(0), D(s.figure.lift * CM), D(0)), pd('Lcl Scaling', 'Lcl Scaling', '', 'A', D(k), D(k), D(k))]), N('Shading', [B(true)]), N('Culling', [S('CullingOff')])])); oo(at, figure); oo(figure, 0); }
  s.bones.forEach((b, i) => { const at = id(), r = eul(b.r); add('NodeAttribute', N('NodeAttribute', [L(at), obj(b.name, 'NodeAttribute'), S('LimbNode')], [props([pd('Size', 'double', 'Number', '', D(3))]), N('TypeFlags', [S('Skeleton')])]));
    add('Model', N('Model', [L(boneId[i]), obj(b.name, 'Model'), S('LimbNode')], [N('Version', [I(232)]), props([pd('InheritType', 'enum', '', '', I(1)), pd('DefaultAttributeIndex', 'int', 'Integer', '', I(0)), pd('Lcl Translation', 'Lcl Translation', '', 'A', ...b.t.map(x => D(x * CM))), pd('Lcl Rotation', 'Lcl Rotation', '', 'A', ...r.map(D)), pd('Lcl Scaling', 'Lcl Scaling', '', 'A', D(1), D(1), D(1))]), N('Shading', [B(true)]), N('Culling', [S('CullingOff')])]));
    oo(at, boneId[i]); oo(boneId[i], b.parent < 0 ? figure : boneId[b.parent]); });
  // textures and materials
  const imgs = imagesOf(s), vid = imgs.map(i => { const v = id(), f = `${o.texturePath ?? 'textures'}/${i.name}.png`; add('Video', N('Video', [L(v), obj(i.name, 'Video'), S('Clip')], [N('Type', [S('Clip')]), props([pd('Path', 'KString', 'XRefUrl', '', S(f))]), N('UseMipMap', [I(0)]), N('Filename', [S(f)]), N('RelativeFilename', [S(f)]), N('Content', [R(i.png)])])); return v; });
  const mats = materialsOf(s), matId = mats.map(m => { const x = id(), c = m.color, blend = m.alpha === 'BLEND' ? 1 - c[3] : 0, shin = (1 - (m.orm ? 0.75 : m.rough)) ** 2 * 100, n3 = (v: number[]) => v.slice(0, 3).map(D);
    add('Material', N('Material', [L(x), obj(m.name, 'Material'), S('')], [N('Version', [I(102)]), N('ShadingModel', [S('phong')]), N('MultiLayer', [I(0)]), props([pd('DiffuseColor', 'Color', '', 'A', ...n3(m.map ? [1, 1, 1] : c)), pd('DiffuseFactor', 'Number', '', 'A', D(1)), pd('SpecularColor', 'Color', '', 'A', D(0.2), D(0.2), D(0.2)), pd('SpecularFactor', 'Number', '', 'A', D(0.25)), pd('Shininess', 'Number', '', 'A', D(shin)), pd('ShininessExponent', 'Number', '', 'A', D(shin)), pd('ReflectionFactor', 'Number', '', 'A', D(m.orm ? 0 : m.metal)), pd('EmissiveColor', 'Color', '', 'A', ...n3(m.emissive)), pd('EmissiveFactor', 'Number', '', 'A', D(m.emissive.some(e => e > 0) ? m.emissiveStrength : 0)), pd('TransparencyFactor', 'Number', '', 'A', D(blend)), pd('Opacity', 'Number', '', 'A', D(1 - blend))])]));
    const tex = (i: number, slot: string, tag: string) => { const t = id(), im = imgs[i], f = `${o.texturePath ?? 'textures'}/${im.name}.png`; add('Texture', N('Texture', [L(t), obj(im.name + tag, 'Texture'), S('')], [N('Type', [S('TextureVideoClip')]), N('Version', [I(202)]), N('TextureName', [obj(im.name + tag, 'Texture')]), props([pd('UVSet', 'KString', '', '', S('UVMap')), pd('UseMaterial', 'bool', '', '', I(1))]), N('Media', [obj(im.name, 'Video')]), N('FileName', [S(f)]), N('RelativeFilename', [S(f)]), N('ModelUVTranslation', [D(0), D(0)]), N('ModelUVScaling', [D(1), D(1)]), N('Texture_Alpha_Source', [S('None')])])); op(t, x, slot); oo(vid[i], t); };
    if (m.map) { tex(imgs.indexOf(m.map), 'DiffuseColor', '_D'); if (m.alpha === 'MASK') tex(imgs.indexOf(m.map), 'TransparentColor', '_A'); } if (m.normal) tex(imgs.indexOf(m.normal), 'NormalMap', '_N'); if (m.emissiveMap) tex(imgs.indexOf(m.emissiveMap), 'EmissiveColor', '_E'); return x; });
  // meshes
  const poses: [number, number[]][] = s.bones.map((b, i) => [boneId[i], matCm(b.world)]); const ident = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  for (const m of s.meshes) {
    const g = control(m), geo = id(), mod = id(), used = [...new Set(m.prims.map(p => mats.indexOf(p.material)))];
    const uvIdx = new Int32Array(g.corner.length).map((_, i) => i);
    add('Geometry', N('Geometry', [L(geo), obj(m.name, 'Geometry'), S('Mesh')], [N('GeometryVersion', [I(124)]), N('Vertices', [dA(g.pos)]), N('PolygonVertexIndex', [iA(g.poly)]),
      N('LayerElementNormal', [I(0)], [N('Version', [I(101)]), N('Name', [S('')]), N('MappingInformationType', [S('ByPolygonVertex')]), N('ReferenceInformationType', [S('Direct')]), N('Normals', [dA(g.nrm)])]),
      N('LayerElementUV', [I(0)], [N('Version', [I(101)]), N('Name', [S('UVMap')]), N('MappingInformationType', [S('ByPolygonVertex')]), N('ReferenceInformationType', [S('IndexToDirect')]), N('UV', [dA(g.uv)]), N('UVIndex', [iA(uvIdx)])]),
      N('LayerElementMaterial', [I(0)], [N('Version', [I(101)]), N('Name', [S('')]), N('MappingInformationType', [S('ByPolygon')]), N('ReferenceInformationType', [S('IndexToDirect')]), N('Materials', [iA(g.mat.map(x => used.indexOf(mats.indexOf(m.prims[x].material))))])]),
      N('Layer', [I(0)], [N('Version', [I(100)]), ...['LayerElementNormal', 'LayerElementUV', 'LayerElementMaterial'].map(t => N('LayerElement', [], [N('Type', [S(t)]), N('TypedIndex', [I(0)])]))])]));
    add('Model', N('Model', [L(mod), obj(m.name, 'Model'), S('Mesh')], [N('Version', [I(232)]), props([pd('InheritType', 'enum', '', '', I(1)), pd('DefaultAttributeIndex', 'int', 'Integer', '', I(0)), pd('Lcl Translation', 'Lcl Translation', '', 'A', D(0), D(0), D(0)), pd('Lcl Rotation', 'Lcl Rotation', '', 'A', D(0), D(0), D(0)), pd('Lcl Scaling', 'Lcl Scaling', '', 'A', D(1), D(1), D(1))]), N('Shading', [B(true)]), N('Culling', [S('CullingOff')])]));
    oo(mod, 0); oo(geo, mod); used.forEach(u => oo(matId[u], mod)); poses.push([mod, ident]);
    if (s.skinned) { const sk = id(); add('Deformer', N('Deformer', [L(sk), obj(m.name, 'Deformer'), S('Skin')], [N('Version', [I(101)]), N('Link_DeformAcuracy', [D(50)])])); oo(sk, geo);
      g.groups.forEach((list, b) => { if (!list) return; const c = id(), w = matCm(s.bones[b].world); add('Deformer', N('Deformer', [L(c), obj(s.bones[b].name, 'SubDeformer'), S('Cluster')], [N('Version', [I(100)]), N('UserData', [S(''), S('')]), N('Indexes', [iA(list.map(x => x[0]))]), N('Weights', [dA(list.map(x => x[1]))]), N('Transform', [dA(invert(w))]), N('TransformLink', [dA(w)])])); oo(c, sk); oo(boneId[b], c); }); }
    if (g.morphs.length) { const bs = id(); add('Deformer', N('Deformer', [L(bs), obj(m.name, 'Deformer'), S('BlendShape')], [N('Version', [I(101)])])); oo(bs, geo);
      for (const mo of g.morphs) { const ch = id(), sh = id(); add('Deformer', N('Deformer', [L(ch), obj(mo.name, 'SubDeformer'), S('BlendShapeChannel')], [N('Version', [I(100)]), props([pd('DeformPercent', 'Number', '', 'A', D(0))]), N('DeformPercent', [D(0)]), N('FullWeights', [dA([100])])])); add('Geometry', N('Geometry', [L(sh), obj(mo.name, 'Geometry'), S('Shape')], [N('Version', [I(100)]), N('Indexes', [iA(mo.idx)]), N('Vertices', [dA(mo.d)]), N('Normals', [dA(new Array(mo.d.length).fill(0))])])); oo(ch, bs); oo(sh, ch); } }
  }
  if (s.meshes.length && s.skinned) add('Pose', N('Pose', [L(id()), obj('BIND_POSES', 'Pose'), S('BindPose')], [N('Type', [S('BindPose')]), N('Version', [I(100)]), N('NbPoseNodes', [I(poses.length)]), ...poses.map(([n, m]) => N('PoseNode', [], [N('Node', [L(n)]), N('Matrix', [dA(m)])]))]));
  // animation
  const takes: Node[] = []; let longest = 0;
  for (const c of s.clips) { const st = id(), la = id(), end = Math.round(c.times[c.count - 1] * TICK), T = Array.from(c.times, t => Math.round(t * TICK)); longest = Math.max(longest, end); const span = [pd('LocalStart', 'KTime', 'Time', '', L(0)), pd('LocalStop', 'KTime', 'Time', '', L(end)), pd('ReferenceStart', 'KTime', 'Time', '', L(0)), pd('ReferenceStop', 'KTime', 'Time', '', L(end))];
    add('AnimationStack', N('AnimationStack', [L(st), obj(c.clip.id, 'AnimStack'), S('')], [props(span)])); add('AnimationLayer', N('AnimationLayer', [L(la), obj(c.clip.id, 'AnimLayer'), S('')])); oo(la, st);
    const curves = (bone: number, prp: string, short: string, v: number[][]) => { const cn = id(); add('AnimationCurveNode', N('AnimationCurveNode', [L(cn), obj(short, 'AnimCurveNode'), S('')], [props(['X', 'Y', 'Z'].map((a, k) => pd('d|' + a, 'Number', '', 'A', D(v[k][0]))))])); oo(cn, la); op(cn, boneId[bone], prp);
      v.forEach((val, k) => { const still = val.every(x => Math.abs(x - val[0]) < 1e-4), vv = still ? [val[0]] : val, tt = still ? [0] : T, cu = id(); add('AnimationCurve', N('AnimationCurve', [L(cu), obj('', 'AnimCurve'), S('')], [N('Default', [D(val[0])]), N('KeyVer', [I(4008)]), N('KeyTime', [lA(tt)]), N('KeyValueFloat', [fA(vv)]), N('KeyAttrFlags', [iA([24836])]), N('KeyAttrDataFloat', [fA([0, 0, 9.419963346924634e-30, 0])]), N('KeyAttrRefCount', [iA([vv.length])])])); op(cu, cn, 'd|' + 'XYZ'[k]); }); };
    s.bones.forEach((b, i) => { const rest = eul(b.r), v: number[][] = [[], [], []]; let p = rest, moved = false; for (let f = 0; f < c.count; f++) { p = near(eul(c.rot[i], f * 4), p); p.forEach((x, k) => { v[k].push(x); if (Math.abs(x - rest[k]) > 1e-3) moved = true; }); } if (c.only ? c.only.has(i) : moved || i < 2) curves(i, 'Lcl Rotation', 'R', v);
      if (i < 2 && !c.only) { const src = i ? c.pelvis : c.root; curves(i, 'Lcl Translation', 'T', [0, 1, 2].map(k => Array.from({ length: c.count }, (_, f) => src[f * 3 + k] * CM))); } });
    takes.push(N('Take', [S(c.clip.id)], [N('FileName', [S(c.clip.id + '.tak')]), N('LocalTime', [L(0), L(end)]), N('ReferenceTime', [L(0), L(end)])])); }
  // file
  const file = new Out(); file.raw(enc.encode('Kaydara FBX Binary  \x00')); file.raw(new Uint8Array([0x1a, 0])); file.u32(7400);
  const now = new Date(), docs = id(); const top: Node[] = [
    N('FBXHeaderExtension', [], [N('FBXHeaderVersion', [I(1003)]), N('FBXVersion', [I(7400)]), N('EncryptionType', [I(0)]), N('CreationTimeStamp', [], [N('Version', [I(1000)]), N('Year', [I(now.getFullYear())]), N('Month', [I(now.getMonth() + 1)]), N('Day', [I(now.getDate())]), N('Hour', [I(0)]), N('Minute', [I(0)]), N('Second', [I(0)]), N('Millisecond', [I(0)])]), N('Creator', [S('AvatarLab')]), N('SceneInfo', [obj('GlobalInfo', 'SceneInfo'), S('UserData')], [N('Type', [S('UserData')]), N('Version', [I(100)]), props([pd('Original|ApplicationName', 'KString', '', '', S('AvatarLab'))])])]),
    N('FileId', [R(new Uint8Array([0x28, 0xb3, 0x2a, 0xeb, 0xb6, 0x24, 0xcc, 0xc2, 0xbf, 0xc8, 0xb0, 0x2a, 0xa9, 0x2b, 0xfc, 0xf1]))]), N('CreationTime', [S('1970-01-01 10:00:00:000')]), N('Creator', [S('AvatarLab')]),
    N('GlobalSettings', [], [N('Version', [I(1000)]), props([['UpAxis', 1], ['UpAxisSign', 1], ['FrontAxis', 2], ['FrontAxisSign', 1], ['CoordAxis', 0], ['CoordAxisSign', 1], ['OriginalUpAxis', 1], ['OriginalUpAxisSign', 1]].map(([k, v]) => pd(k as string, 'int', 'Integer', '', I(v as number))).concat([pd('UnitScaleFactor', 'double', 'Number', '', D(1)), pd('OriginalUnitScaleFactor', 'double', 'Number', '', D(1)), pd('TimeMode', 'enum', '', '', I(({ 24: 11, 30: 6, 60: 3 } as Record<number, number>)[o.fps ?? 30] ?? 14)), pd('CustomFrameRate', 'double', 'Number', '', D(o.fps ?? 30)), pd('TimeSpanStart', 'KTime', 'Time', '', L(0)), pd('TimeSpanStop', 'KTime', 'Time', '', L(longest || TICK))]))]),
    N('Documents', [], [N('Count', [I(1)]), N('Document', [L(docs), S('Scene'), S('Scene')], [N('RootNode', [L(0)])])]), N('References'),
    N('Definitions', [], [N('Version', [I(100)]), N('Count', [I(Object.values(count).reduce((a, b) => a + b, 1))]), N('ObjectType', [S('GlobalSettings')], [N('Count', [I(1)])]), ...Object.entries(count).map(([k, v]) => N('ObjectType', [S(k)], [N('Count', [I(v)])]))]),
    N('Objects', [], objects), N('Connections', [], links), N('Takes', [], [N('Current', [S('')]), ...takes])];
  top.forEach(n => write(file, n)); file.raw(new Uint8Array(13));
  file.raw(new Uint8Array([0xfa, 0xbc, 0xab, 0x09, 0xd0, 0xc8, 0xd4, 0x66, 0xb1, 0x76, 0xfb, 0x83, 0x1c, 0xf7, 0x26, 0x7e])); file.raw(new Uint8Array(4)); file.raw(new Uint8Array((16 - (file.o % 16)) || 16)); file.u32(7400); file.raw(new Uint8Array(120)); file.raw(new Uint8Array([0xf8, 0x5a, 0x8c, 0x6a, 0xde, 0xf5, 0xd9, 0x7e, 0xec, 0xe9, 0x0c, 0xe3, 0x75, 0x8f, 0x29, 0x0b])); return file.b.slice(0, file.o);
}
/** FBX keeps normals and UVs per corner, so vertices that were only split for those can be joined back into a clean, editable surface */
function control(m: XMesh) {
  const seen = new Map<string, number>(), pos: number[] = [], groups: ([number, number][] | undefined)[] = [], corner: number[] = [], poly: number[] = [], nrm: number[] = [], uv: number[] = [], mat: number[] = [], names = [...new Set(m.prims.flatMap(p => p.morphs?.map(x => x.name) ?? []))], morphs = names.map(name => ({ name, idx: [] as number[], d: [] as number[] }));
  m.prims.forEach((p, pi) => { const nv = p.position.length / 3, to = new Int32Array(nv);
    for (let v = 0; v < nv; v++) { let k = ''; for (let a = 0; a < 3; a++) k += Math.round(p.position[v * 3 + a] * 1e5) + ','; for (let a = 0; a < 4; a++) if (p.skinWeight[v * 4 + a] > 0.002) k += p.skinIndex[v * 4 + a] + ':' + Math.round(p.skinWeight[v * 4 + a] * 100) + ',';
      let c = seen.get(k); if (c === undefined) { c = pos.length / 3; seen.set(k, c); for (let a = 0; a < 3; a++) pos.push(p.position[v * 3 + a] * CM); let sum = 0; for (let a = 0; a < 4; a++) sum += p.skinWeight[v * 4 + a]; for (let a = 0; a < 4; a++) { const w = p.skinWeight[v * 4 + a] / (sum || 1), b = p.skinIndex[v * 4 + a]; if (w > 1e-4) (groups[b] ??= []).push([c, w]); }
        p.morphs?.forEach(mo => { const x = mo.position[v * 3], y = mo.position[v * 3 + 1], z = mo.position[v * 3 + 2]; if (Math.abs(x) + Math.abs(y) + Math.abs(z) > 1e-6) { const t = morphs[names.indexOf(mo.name)]; t.idx.push(c!); t.d.push(x * CM, y * CM, z * CM); } }); } to[v] = c; }
    for (let i = 0; i < p.index.length; i += 3) { const a = to[p.index[i]], b = to[p.index[i + 1]], c = to[p.index[i + 2]]; if (a === b || b === c || a === c) continue; poly.push(a, b, ~c); mat.push(pi); for (let k = 0; k < 3; k++) { const v = p.index[i + k]; corner.push(v); nrm.push(p.normal[v * 3], p.normal[v * 3 + 1], p.normal[v * 3 + 2]); uv.push(p.uv[v * 2], p.uv[v * 2 + 1]); } } });
  for (let b = 0; b < groups.length; b++) groups[b] ??= undefined; return { pos, groups, corner, poly, nrm, uv, mat, morphs: morphs.filter(x => x.idx.length) };
}

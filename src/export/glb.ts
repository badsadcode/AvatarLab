/** glTF 2.0 binary writer. */
import { imagesOf, materialsOf, type XImage, type XScene } from './model';

export function writeGLB(s: XScene): Uint8Array {
  const chunks: Uint8Array[] = []; let size = 0;
  const views: any[] = [], accessors: any[] = [];
  const view = (b: Uint8Array, target?: number) => { const pad = (4 - (size % 4)) % 4; if (pad) { chunks.push(new Uint8Array(pad)); size += pad; } views.push({ buffer: 0, byteOffset: size, byteLength: b.length, ...(target ? { target } : {}) }); chunks.push(b); size += b.length; return views.length - 1; };
  const bytes = (a: ArrayBufferView) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
  const N: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
  const acc = (a: Float32Array | Uint8Array | Uint16Array | Uint32Array, type: string, o: { target?: number; range?: boolean; norm?: boolean } = {}) => {
    const n = N[type], ct = a instanceof Float32Array ? 5126 : a instanceof Uint8Array ? 5121 : a instanceof Uint16Array ? 5123 : 5125, x: any = { bufferView: view(bytes(a), o.target), componentType: ct, count: a.length / n, type }; if (o.norm) x.normalized = true;
    if (o.range) { const lo = Array(n).fill(Infinity), hi = Array(n).fill(-Infinity); for (let i = 0; i < a.length; i++) { const k = i % n; if (a[i] < lo[k]) lo[k] = a[i]; if (a[i] > hi[k]) hi[k] = a[i]; } x.min = lo; x.max = hi; } accessors.push(x); return accessors.length - 1;
  };
  // ---- textures & materials
  const imgs = imagesOf(s), images = imgs.map(i => (i.uri ? { name: i.name, uri: i.uri } : { name: i.name, mimeType: 'image/png', bufferView: view(i.png) })), tex = (i?: XImage) => (i ? { index: imgs.indexOf(i) } : undefined);
  const mats = materialsOf(s); let strong = false;
  const materials = mats.map(m => { const o: any = { name: m.name, pbrMetallicRoughness: { baseColorFactor: m.color, metallicFactor: m.metal, roughnessFactor: m.rough, ...(m.map ? { baseColorTexture: tex(m.map) } : {}), ...(m.orm ? { metallicRoughnessTexture: tex(m.orm) } : {}) } };
    if (m.normal) o.normalTexture = tex(m.normal); if (m.orm) o.occlusionTexture = tex(m.orm); if (m.emissive.some(x => x > 0)) { o.emissiveFactor = m.emissive; if (m.emissiveMap) o.emissiveTexture = tex(m.emissiveMap); if (m.emissiveStrength > 1) { strong = true; o.extensions = { KHR_materials_emissive_strength: { emissiveStrength: m.emissiveStrength } }; } }
    if (m.alpha !== 'OPAQUE') { o.alphaMode = m.alpha; if (m.alpha === 'MASK') o.alphaCutoff = 0.42; } if (m.double) o.doubleSided = true; return o; });
  // ---- skeleton
  const nodes: any[] = s.bones.map(b => ({ name: b.name, translation: b.t, rotation: b.r })); s.bones.forEach((b, i) => { if (b.parent >= 0) (nodes[b.parent].children ??= []).push(i); });
  const roots = s.bones.map((b, i) => (b.parent < 0 ? i : -1)).filter(i => i >= 0); let skins: any[] | undefined; const tops = [...roots]; if (s.figure && roots.length) { const k = s.figure.scale; nodes.push({ name: 'Figure', children: roots, translation: [0, s.figure.lift, 0], scale: [k, k, k] }); tops.splice(0, tops.length, nodes.length - 1); }
  if (s.skinned && s.bones.length) { const ibm = new Float32Array(s.bones.length * 16); s.bones.forEach((b, i) => ibm.set(invertRigid(b.world), i * 16)); skins = [{ name: s.name + '_Skeleton', joints: s.bones.map((_, i) => i), skeleton: roots[0], inverseBindMatrices: acc(ibm, 'MAT4') }]; }
  // ---- meshes
  const meshes = s.meshes.map(m => {
    const names = [...new Set(m.prims.flatMap(p => p.morphs?.map(x => x.name) ?? []))];
    const primitives = m.prims.map(p => { const nv = p.position.length / 3, uv = new Float32Array(p.uv.length); for (let i = 0; i < uv.length; i += 2) { uv[i] = p.uv[i]; uv[i + 1] = 1 - p.uv[i + 1]; }
      const attributes: any = { POSITION: acc(p.position, 'VEC3', { target: 34962, range: true }), NORMAL: acc(unit(p.normal), 'VEC3', { target: 34962 }), TEXCOORD_0: acc(uv, 'VEC2', { target: 34962 }) };
      if (s.skinned) { const [j, w] = bytesWeights(p.skinIndex, p.skinWeight); attributes.JOINTS_0 = acc(j, 'VEC4', { target: 34962 }); attributes.WEIGHTS_0 = acc(w, 'VEC4', { target: 34962, norm: true }); }
      const o: any = { attributes, indices: acc(nv < 65535 ? new Uint16Array(p.index) : p.index, 'SCALAR', { target: 34963 }), material: mats.indexOf(p.material) };
      if (names.length) o.targets = names.map(n => ({ POSITION: acc(p.morphs?.find(x => x.name === n)?.position ?? new Float32Array(nv * 3), 'VEC3', { target: 34962, range: true }) })); return o; });
    return { name: m.name, primitives, ...(names.length ? { weights: names.map(() => 0), extras: { targetNames: names } } : {}) };
  });
  const meshNodes = meshes.map((m, i) => { const v = s.meshes[i].move; nodes.push({ name: m.name, mesh: i, ...(skins ? { skin: 0 } : {}), ...(v ? { translation: [...v.t.slice(0, 3)], rotation: [...v.r.slice(0, 4)], scale: [...v.s.slice(0, 3)] } : {}) }); return nodes.length - 1; });
  // skinned meshes sit at the scene root: the spec ignores their parents' transforms, so importers warn otherwise
  // ---- animations: channels that never leave the rest pose are dropped, constant ones keep a single key
  const timeAcc = new Map<string, number>(), one = () => { if (!timeAcc.has('0')) timeAcc.set('0', acc(new Float32Array([0]), 'SCALAR', { range: true })); return timeAcc.get('0')!; };
  const animations = s.clips.map(c => { const samplers: any[] = [], channels: any[] = [], key = c.count + '|' + c.times[c.count - 1]; if (!timeAcc.has(key)) timeAcc.set(key, acc(c.times, 'SCALAR', { range: true })); const full = timeAcc.get(key)!;
    const put = (node: number, path: string, v: Float32Array, n: number, rest: number[]) => { let still = true, same = true; for (let i = 0; i < v.length; i++) { if (Math.abs(v[i] - v[i % n]) > 1e-5) still = false; if (Math.abs(v[i] - rest[i % n]) > 1e-5) same = false; } if (same && !c.only) return; if (c.only) still = false; samplers.push({ input: still ? one() : full, output: acc(still ? v.slice(0, n) : v, n === 4 ? 'VEC4' : 'VEC3'), interpolation: 'LINEAR' }); channels.push({ sampler: samplers.length - 1, target: { node, path } }); };
    s.bones.forEach((b, i) => { if (c.only) { if (c.only.has(i)) put(i, 'rotation', c.rot[i], 4, b.r); return; } if (i === 0) put(i, 'translation', c.root, 3, b.t); if (i === 1) put(i, 'translation', c.pelvis, 3, b.t); put(i, 'rotation', c.rot[i], 4, b.r); });
    return { name: c.clip.id, samplers, channels, extras: { label: c.clip.label, category: c.clip.cat, loop: c.clip.loop } }; }).filter(a => a.channels.length);
  // props: whole meshes that move
  if (s.meshes.some(m => m.move)) { const samplers: any[] = [], channels: any[] = [], full = acc(s.meshes.find(m => m.move)!.move!.times, 'SCALAR', { range: true }); s.meshes.forEach((m, i) => { if (!m.move) return; for (const [path, v, n] of [['translation', m.move.t, 3], ['rotation', m.move.r, 4], ['scale', m.move.s, 3]] as [string, Float32Array, number][]) { if (!v.some((x, k) => Math.abs(x - v[k % n]) > 1e-5)) continue; samplers.push({ input: full, output: acc(v, n === 4 ? 'VEC4' : 'VEC3'), interpolation: 'LINEAR' }); channels.push({ sampler: samplers.length - 1, target: { node: meshNodes[i], path } }); } }); if (channels.length) animations.push({ name: s.name, samplers, channels } as any); }
  const pad = (4 - (size % 4)) % 4; if (pad) { chunks.push(new Uint8Array(pad)); size += pad; }
  const json: any = { asset: { version: '2.0', generator: 'AvatarLab' }, scene: 0, scenes: [{ name: s.name, nodes: [...tops, ...meshNodes] }], nodes, buffers: [{ byteLength: size }], bufferViews: views, accessors };
  if (meshes.length) json.meshes = meshes; if (materials.length) json.materials = materials; if (imgs.length) { json.images = images; json.samplers = [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }]; json.textures = imgs.map((_, i) => ({ sampler: 0, source: i })); } if (skins) json.skins = skins; if (animations.length) json.animations = animations; if (strong) json.extensionsUsed = ['KHR_materials_emissive_strength'];
  let js = new TextEncoder().encode(JSON.stringify(json)); if (js.length % 4) { const p = new Uint8Array(js.length + 4 - (js.length % 4)).fill(32); p.set(js); js = p; }
  const out = new Uint8Array(12 + 8 + js.length + 8 + size), dv = new DataView(out.buffer); dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, out.length, true); dv.setUint32(12, js.length, true); dv.setUint32(16, 0x4e4f534a, true); out.set(js, 20); let o = 20 + js.length; dv.setUint32(o, size, true); dv.setUint32(o + 4, 0x004e4942, true); o += 8; for (const c of chunks) { out.set(c, o); o += c.length; } return out;
}
const unit = (n: Float32Array) => { const o = new Float32Array(n.length); for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]); if (l > 1e-8) { o[i] = n[i] / l; o[i + 1] = n[i + 1] / l; o[i + 2] = n[i + 2] / l; } else o[i + 1] = 1; } return o; };
/** 8-bit weights that still add up to exactly one; unused slots point at joint 0 */
function bytesWeights(j: Uint8Array, w: Float32Array): [Uint8Array, Uint8Array] {
  const J = new Uint8Array(j.length), W = new Uint8Array(w.length);
  for (let i = 0; i < j.length; i += 4) { let s = 0, best = 0, sum = 0; for (let k = 0; k < 4; k++) sum += w[i + k]; for (let k = 0; k < 4; k++) { W[i + k] = Math.round((w[i + k] / (sum || 1)) * 255); s += W[i + k]; const d = w[i + k] - w[i + best]; if (d > 1e-4 || (d > -1e-4 && j[i + k] < j[i + best])) best = k; /* ties go by bone: both sides of a seam must round the same way, or pinholes open */ } W[i + best] += 255 - s; for (let k = 0; k < 4; k++) J[i + k] = W[i + k] ? j[i + k] : 0; }
  return [J, W];
}
export function invertRigid(m: Float32Array): Float32Array { const o = new Float32Array(16); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[c * 4 + r] = m[r * 4 + c]; for (let r = 0; r < 3; r++) o[12 + r] = -(m[r * 4] * m[12] + m[r * 4 + 1] * m[13] + m[r * 4 + 2] * m[14]); o[15] = 1; return o; }

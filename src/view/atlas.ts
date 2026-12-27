/** GPU side of texture export: reads material sets back, and packs everything a character wears into a single atlas. */
import * as THREE from 'three';
import type { Part, Recipe } from '../core/types';
import { MATERIALS, toLinear } from '../core/materials';
import { mixHex } from '../core/materials';
import type { BodyState } from '../core/body';
import { visible } from '../core/paint';
import { GLOW, Painter } from './painter';
import type { Viewport } from './viewport';
import type { XImage, XMaterial } from '../export/model';
import { encodeGrey, encodePNG } from '../export/png';
import { drawKinds, kindOf, type KindRect } from '../export/kinds';
import { safe } from '../export/names';

export type TextureMode = 'tiled' | 'atlas' | 'palette';
/** everything the exporter needs to know about how a part is shaded */
/** `back`: the material shows one side only, so this part needs its other side as triangles of its own (exporter.ts, prim) */
export interface Dressed { mat: XMaterial; uv: Float32Array; back?: boolean }
interface Look { kind: number; key: string; name: string; rep: number; wrap: boolean; map?: THREE.Texture; normal?: THREE.Texture; orm?: THREE.Texture; color: string; rough: number; metal: number; opacity: number; mask: boolean; blend: boolean; double: boolean; emissive: string | null; strength: number; emissiveMap?: THREE.Texture }

const BLIT_VS = 'varying vec2 vUv;uniform vec4 src;void main(){vUv=src.xy+uv*src.zw;gl_Position=vec4(position.xy,0.,1.);}';
// pass 0 base colour, 1 normal, 2 occlusion/roughness/metal, 3 emissive
const BLIT_FS = `varying vec2 vUv;uniform sampler2D map;uniform vec4 fac;uniform int pass;uniform bool has;
void main(){vec4 t=has?texture2D(map,vUv):vec4(1.);if(pass==1){gl_FragColor=has?vec4(normalize(t.xyz*2.-1.)*.5+.5,1.):vec4(.5,.5,1.,1.);return;}gl_FragColor=t*fac;}`;

const NO_BAKER = { skin: () => ({}), eye: () => ({}), hair: () => ({}), surface: () => ({}), image: () => undefined };
export class TextureExporter {
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: BLIT_VS, fragmentShader: BLIT_FS, depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: { src: { value: new THREE.Vector4() }, map: { value: null }, fac: { value: new THREE.Vector4(1, 1, 1, 1) }, pass: { value: 0 }, has: { value: true } } }));
  private scene = new THREE.Scene(); private cam = new THREE.Camera(); private images = new Map<string, Promise<XImage>>();
  /** `human`: needed when the character is not the one on stage */
  constructor(private vp: Viewport, private r: Recipe, private size: number, private dx: boolean, private human: any = vp.body?.human, /** also say which spots are skin, cloth, leather and hair */ private masks = false) { this.quad.frustumCulled = false; this.scene.add(this.quad); }

  /** `flat`: colours only, skips painting the textures */
  look(p: Part, r = this.r, flat = false): Look {
    const k = p.material.kind, b = (flat ? NO_BAKER : this.vp.baker) as Viewport['baker'], d = !!p.material.doubleSided, base = { kind: kindOf(p), rep: 1, wrap: false, color: '#ffffff', rough: 1, metal: 1, opacity: 1, mask: false, blend: false, double: d, emissive: null, strength: 0 };
    if (k === 'skin') { const t = b.skin(this.human, r, this.size); return { ...base, key: 'skin', name: 'Skin', map: t.map, normal: t.normalMap, orm: t.ormMap }; }
    if (k === 'eye') { const t = b.eye(r); return { ...base, key: 'eye', name: 'Eyes', map: t.map, rough: 0.16, metal: 0, emissive: r.eyes.glow ? r.eyes.color : null, strength: r.eyes.glow * 1.2, emissiveMap: r.eyes.glow ? t.map : undefined }; }
    if (k === 'teeth') { const tongue = p.id === 'tongue', c = tongue ? '#8a3b3b' : r.skin.type === 'rotten' || r.skin.type === 'green' ? '#a08f5c' : '#d9d0c0'; return { ...base, key: 'teeth' + c, name: tongue ? 'Tongue' : 'Teeth', color: c, rough: 0.35, metal: 0 }; }
    if (k === 'lash') { const t = b.hair('lash', '#120c08', '#120c08', 1); return { ...base, key: 'lash', name: 'Lashes', map: t.map, rough: 0.8, metal: 0, mask: true, double: true }; }
    if (k === 'hair') { const c = p.material.mat!, solid = !p.material.alpha, t = b.hair(p.id, c.color, c.color2 ?? c.color, solid ? 2 : 0, 0.8 + 0.6 * r.hair.density); return { ...base, key: 'hair' + p.id, name: 'Hair_' + safe(p.name), map: t.map, normal: t.normalMap, orm: t.ormMap, metal: 0, mask: !solid, double: solid ? d : true }; }
    const c = p.material.mat!, D = MATERIALS[c.type] ?? MATERIALS.cotton, t = b.surface(c, Math.min(1024, this.size)), em = c.emissive ?? (c.type === 'glow' ? 1 : 0);
    const o: Look = { ...base, key: JSON.stringify([c, d]), name: safe(D.label) + '_' + c.color.replace('#', ''), mask: !!(p.material.alpha && c.map), rep: 1 / (D.tile * (c.scale ?? 1)), wrap: true, map: c.map ? b.image(c.map, true) : t.map, normal: c.normalMap ? b.image(c.normalMap, false) : t.normalMap, orm: t.ormMap, emissive: em ? c.color : null, strength: em * 1.6 };
    if (D.alpha) Object.assign(o, { blend: true, opacity: D.alpha, orm: undefined, metal: 0.1, rough: c.rough ?? 0.06 }); return o;
  }
  private target(w: number, h: number, srgb: boolean) { return new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, colorSpace: srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace }); }
  private draw(rt: THREE.WebGLRenderTarget, x: number, y: number, w: number, h: number, src: [number, number, number, number], tex: THREE.Texture | undefined, fac: [number, number, number, number], pass: number) { const u = (this.quad.material as THREE.ShaderMaterial).uniforms; u.src.value.set(...src); u.map.value = tex ?? null; u.has.value = !!tex; u.fac.value.set(...fac); u.pass.value = pass; rt.viewport.set(x, y, w, h); rt.scissor.set(x, y, w, h); rt.scissorTest = true; const R = this.vp.renderer; R.setRenderTarget(rt); R.render(this.scene, this.cam); }
  private async png(rt: THREE.WebGLRenderTarget, name: string, normal: boolean): Promise<XImage> {
    const w = rt.width, h = rt.height, a = new Uint8Array(w * h * 4), o = new Uint8Array(a.length); this.vp.renderer.readRenderTargetPixels(rt, 0, 0, w, h, a); this.vp.renderer.setRenderTarget(null); rt.dispose();
    for (let y = 0; y < h; y++) o.set(a.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); if (normal && this.dx) for (let i = 1; i < o.length; i += 4) o[i] = 255 - o[i]; return { name, w, h, png: await encodePNG(o, w, h) };
  }
  /** wait for imported pictures, otherwise their first export would be blank */
  private async ready(l: Look) { for (const t of [l.map, l.normal]) if (t && !(t as any).isRenderTargetTexture && !t.image) await new Promise<void>(res => { let n = 0; const w = () => (t.image || n++ > 100 ? res() : setTimeout(w, 50)); w(); }); }
  private clear(rt: THREE.WebGLRenderTarget, c: number, a = 1) { const R = this.vp.renderer, cc = R.getClearColor(new THREE.Color()), ca = R.getClearAlpha(); rt.scissorTest = false; rt.viewport.set(0, 0, rt.width, rt.height); R.setRenderTarget(rt); R.setClearColor(c, a); R.clear(); R.setClearColor(cc, ca); }
  private guard<T>(f: () => T): T { const R = this.vp.renderer, ac = R.autoClear; R.autoClear = false; try { return f(); } finally { R.autoClear = ac; R.setRenderTarget(null); } }

  // ---- tiled: one texture set per distinct material --------------------------------------------
  private one(tex: THREE.Texture, pass: number, name: string) { let p = this.images.get(name); if (!p) { const im = tex.image as any, s = Math.min(this.size, Math.max(im?.width ?? 512, 4)), rt = this.target(s, s, pass === 0); this.guard(() => { this.clear(rt, 0, 1); this.draw(rt, 0, 0, s, s, [0, 0, 1, 1], tex, [1, 1, 1, 1], pass); }); this.images.set(name, (p = this.png(rt, name, pass === 1))); } return p; }
  private mats = new Map<string, Promise<XMaterial>>();
  async tiled(p: Part): Promise<{ mat: XMaterial; uv: Float32Array }> {
    const l = this.look(p); let m = this.mats.get(l.key); if (!m) { const used = this.mats.size, name = this.names.has(l.name) ? `${l.name}_${used}` : l.name; this.names.add(name); this.mats.set(l.key, (m = this.material(l, name))); }
    const uv = p.uv.map(x => x * l.rep) as Float32Array; return { mat: await m, uv };
  }
  private names = new Set<string>();
  private async material(l: Look, name: string): Promise<XMaterial> { await this.ready(l); const c = toLinear(l.color), map = l.map && this.one(l.map, 0, name + '_BaseColor'), normal = l.normal && this.one(l.normal, 1, name + '_Normal'), orm = l.orm && this.one(l.orm, 2, name + '_ORM'); return { name, color: [...c, l.opacity], rough: l.rough, metal: l.metal, map: await map, normal: await normal, orm: await orm, emissive: l.emissive ? toLinear(l.emissive) : [0, 0, 0], emissiveStrength: l.strength, emissiveMap: l.emissiveMap ? await map : undefined, alpha: l.blend ? 'BLEND' : l.mask ? 'MASK' : 'OPAQUE', double: l.double }; }

  private async kinds(name: string, side: number, rects: KindRect[]): Promise<XImage | undefined> { return this.masks ? { name: name + '_Mask', w: side, h: side, png: await encodeGrey(drawKinds(side, rects), side, side) } : undefined; }

  /**
   * Opaque, cut-out and glass surfaces have to stay separate materials, but they share the same textures. Every material is a draw call, so one-sided and
   * two-sided cloth share one: the few parts that show their inside get it as geometry. Cut-outs (hair cards) are two-sided anyway.
   */
  private shared(name: string, im: { map?: XImage; normal?: XImage; orm?: XImage; em?: XImage; kinds?: XImage; strength: number }) { const by = new Map<string, XMaterial>(); return (l: Look): XMaterial => { const alpha = l.blend ? 'BLEND' : l.mask ? 'MASK' : 'OPAQUE', k = alpha; let m = by.get(k); if (!m) by.set(k, (m = { name: name + (alpha === 'OPAQUE' ? '' : alpha === 'MASK' ? '_Cutout' : '_Glass'), color: [1, 1, 1, 1], rough: 1, metal: 1, map: im.map, normal: im.normal, orm: im.orm, emissive: im.em ? [1, 1, 1] : [0, 0, 0], emissiveStrength: im.em ? im.strength : 0, emissiveMap: im.em, kinds: im.kinds, alpha, double: alpha === 'MASK' })); return m; }; }

  // ---- palette: every material becomes one flat swatch in a tiny texture ------------------------
  /** `who`: whose parts these are, when several people share the palette */
  async palette(parts: Part[], name: string, who: (p: Part) => Recipe = () => this.r): Promise<Dressed[]> {
    const looks = parts.map(p => { const r = who(p), l = this.look(p, r, true); return { ...l, key: l.key + (l.key === 'skin' ? r.skin.tone : l.key === 'eye' ? r.eyes.sclera : p.material.kind === 'hair' ? JSON.stringify(p.material.mat) : '') }; }), keys = [...new Set(looks.map(l => l.key))], cell = 8, side = Math.max(32, 2 ** Math.ceil(Math.log2(Math.ceil(Math.sqrt(keys.length)) * cell))), n = side / cell, em = looks.some(l => l.emissive), strength = Math.max(0, ...looks.map(l => l.strength));
    const px = [0, 1, 2].map(() => new Uint8Array(side * side * 4)), at = new Map<string, [number, number]>(), s8 = (x: number) => Math.round(Math.max(0, Math.min(1, x)) * 255);
    for (let i = 3; i < side * side * 4; i += 4) for (const p of px) p[i] = 255;
    keys.forEach((k, i) => { const j = looks.findIndex(l => l.key === k), l = looks[j], m = parts[j].material.mat, D = m && MATERIALS[m.type]; const c = !m ? (parts[j].material.kind === 'skin' ? who(parts[j]).skin.tone : parts[j].material.kind === 'eye' ? who(parts[j]).eyes.sclera : l.color) : l.emissive ? l.emissive : mixHex(m.color, m.color2 ?? D!.color2, 0.18), hex = parseInt(c.slice(1), 16), cx = i % n, cy = Math.floor(i / n); at.set(k, [(cx + 0.5) / n, 1 - (cy + 0.5) / n]);
      const orm = m && !l.blend ? [255, s8(m.rough ?? D!.rough), s8(m.metal ?? D!.metal)] : [255, s8(l.rough), s8(l.metal === 1 ? 0 : l.metal)], e = l.emissive ? parseInt(l.emissive.slice(1), 16) : 0;
      for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) { const o = ((cy * cell + y) * side + cx * cell + x) * 4; px[0].set([hex >> 16, (hex >> 8) & 255, hex & 255, s8(l.opacity)], o); px[1].set([...orm, 255], o); px[2].set([e >> 16, (e >> 8) & 255, e & 255, 255], o); } });
    const mk = async (d: Uint8Array, suffix: string): Promise<XImage> => ({ name: name + suffix, w: side, h: side, png: await encodePNG(d, side, side) }), get = this.shared(name, { map: await mk(px[0], '_BaseColor'), orm: await mk(px[1], '_ORM'), em: em ? await mk(px[2], '_Emissive') : undefined, strength,
      kinds: await this.kinds(name, side, keys.map((k, i) => ({ x: (i % n) * cell, y: side - (Math.floor(i / n) + 1) * cell, w: cell, h: cell, kind: looks.find(l => l.key === k)!.kind }))) });
    return parts.map((p, i) => { const uv = new Float32Array(p.uv.length), [u, v] = at.get(looks[i].key)!; for (let k = 0; k < uv.length; k += 2) { uv[k] = u; uv[k + 1] = v; } return { mat: get(looks[i].mask ? { ...looks[i], mask: false } : looks[i]), uv, back: looks[i].double }; });
  }

  // ---- atlas ----------------------------------------------------------------------------------
  /**
   * A tiled material looks the same at any whole-tile offset, so a UV island only needs its own space if nothing already packed for the same
   * material covers it. That keeps texel density high even though a character has hundreds of islands.
   * `unique` gives every island its own space instead: less sharp, but paint on one boot no longer shows up on the other.
   */
  async atlas(parts: Part[], name: string, side: number, unique = false, /** also bakes the paint layers in; needs `unique` */ body?: BodyState): Promise<{ out: Dressed[]; density: number }> {
    interface Rect { look: Look; x: number; y: number; w: number; h: number; ax: number; ay: number; aw: number; ah: number } // x,y,w,h in repeats of the source texture
    const looks = parts.map(p => this.look(p)); for (const l of looks) await this.ready(l); const rects: Rect[] = [], place: { rect: Rect; dx: number; dy: number }[][] = [], comp: Int32Array[] = [], all: { pi: number; ci: number; x: number; y: number; w: number; h: number }[] = [];
    parts.forEach((p, pi) => { const l = looks[pi], c = islands(p, unique), boxes: [number, number, number, number][] = []; comp.push(c); place.push([]); for (let v = 0; v < c.length; v++) { const b = (boxes[c[v]] ??= [Infinity, Infinity, -Infinity, -Infinity]), x = p.uv[v * 2] * l.rep, y = p.uv[v * 2 + 1] * l.rep; b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); } boxes.forEach((b, ci) => all.push({ pi, ci, x: b[0], y: b[1], w: b[2] - b[0], h: b[3] - b[1] })); });
    all.sort((a, b) => b.w * b.h - a.w * a.h);
    for (const a of all) { const l = looks[a.pi]; let hit: { rect: Rect; dx: number; dy: number } | undefined; if (!unique) for (const r of rects) { if (r.look.key !== l.key) continue; const dx = l.wrap ? Math.ceil(r.x - a.x - 1e-6) : 0, dy = l.wrap ? Math.ceil(r.y - a.y - 1e-6) : 0; if (a.x + dx >= r.x - 1e-6 && a.y + dy >= r.y - 1e-6 && a.x + dx + a.w <= r.x + r.w + 1e-6 && a.y + dy + a.h <= r.y + r.h + 1e-6) { hit = { rect: r, dx, dy }; break; } }
      if (!hit) { const rect: Rect = { look: l, x: a.x, y: a.y, w: Math.max(a.w, 1e-4), h: Math.max(a.h, 1e-4), ax: 0, ay: 0, aw: 0, ah: 0 }; rects.push(rect); hit = { rect, dx: 0, dy: 0 }; } place[a.pi][a.ci] = hit; }
    // pixels wanted per source repeat, then the largest common scale that still fits
    const native = (l: Look) => (l.wrap ? 1 / l.rep : l.key === 'skin' ? 1.5 : l.key.startsWith('hair') ? 0.35 : l.key === 'eye' ? 0.12 : 0.05) * 1000, pad = side >= 2048 ? 4 : 2; // ~metres covered, in millimetres
    const fit = (k: number) => { for (const r of rects) { const n = native(r.look) * k; r.aw = Math.min(side - 2 * pad, Math.max(2, Math.ceil(r.w * n))); r.ah = Math.min(side - 2 * pad, Math.max(2, Math.ceil(r.h * n))); } return pack(rects, side, pad); };
    let lo = 0.005, hi = 8; for (let i = 0; i < 16; i++) { const m = Math.sqrt(lo * hi); if (fit(m)) lo = m; else hi = m; } fit(lo);
    const shine = body && unique ? Math.max(0, ...visible(this.r).map(l => (l.surface?.glow ?? 0) * GLOW)) : 0, anyE = shine > 0 || looks.some(l => l.emissive), strength = Math.max(shine, ...looks.map(l => l.strength)), rts = [0, 1, 2, ...(anyE ? [3] : [])].map(i => this.target(side, side, i === 0 || i === 3));
    this.guard(() => rts.forEach((rt, pass) => { this.clear(rt, [0x7f7f7f, 0x8080ff, 0xffff00, 0][pass], 1); for (const r of rects) { const l = r.look, ex = (pad * r.w) / r.aw, ey = (pad * r.h) / r.ah, src: [number, number, number, number] = [r.x - ex, r.y - ey, r.w + 2 * ex, r.h + 2 * ey], c = toLinear(l.color), e = l.emissive ? toLinear(l.emissive) : [0, 0, 0];
      const tex = pass === 0 ? l.map : pass === 1 ? l.normal : pass === 2 ? l.orm : l.emissiveMap, fac: [number, number, number, number] = pass === 0 ? [c[0], c[1], c[2], l.opacity] : pass === 2 ? [1, l.rough, l.metal, 1] : pass === 3 ? [(e[0] * l.strength) / (strength || 1), (e[1] * l.strength) / (strength || 1), (e[2] * l.strength) / (strength || 1), 1] : [1, 1, 1, 1]; this.draw(rt, r.ax - pad, r.ay - pad, r.aw + 2 * pad, r.ah + 2 * pad, src, tex, fac, pass); } }));
    const out = parts.map((p, pi) => { const l = looks[pi], uv = new Float32Array(p.uv.length); for (let v = 0; v < uv.length / 2; v++) { const { rect: r, dx, dy } = place[pi][comp[pi][v]]; uv[v * 2] = (r.ax + ((p.uv[v * 2] * l.rep + dx - r.x) / r.w) * r.aw) / side; uv[v * 2 + 1] = (r.ay + ((p.uv[v * 2 + 1] * l.rep + dy - r.y) / r.h) * r.ah) / side; } return uv; });
    if (body && unique) { const art = new Painter(this.vp.renderer), c = art.lay(parts, out, body, side, pad); await art.ready(this.r); const coat = art.draw(c, this.r); rts.forEach((rt, pass) => pass !== 1 && art.bake(coat, rt, pass, GLOW / (strength || 1))); coat.dispose(); c.rt.dispose(); art.dispose(); }
    const im: XImage[] = []; for (let i = 0; i < rts.length; i++) im.push(await this.png(rts[i], name + ['_BaseColor', '_Normal', '_ORM', '_Emissive'][i], i === 1)); const get = this.shared(name, { map: im[0], normal: im[1], orm: im[2], em: im[3], strength,
      kinds: await this.kinds(name, side, rects.map(r => ({ x: r.ax - pad, y: r.ay - pad, w: r.aw + 2 * pad, h: r.ah + 2 * pad, kind: r.look.kind }))) });
    return { out: parts.map((_, i) => ({ mat: get(looks[i]), uv: out[i], back: looks[i].double && !looks[i].mask })), density: lo * 1000 };
  }
}
/** same place on the model and in the texture = same point, even where the mesh is split for hard edges */
const spot = (p: Part, i: number) => `${Math.round(p.uv[i * 2] * 1e5)},${Math.round(p.uv[i * 2 + 1] * 1e5)},${Math.round(p.position[i * 3] * 1e4)},${Math.round(p.position[i * 3 + 1] * 1e4)},${Math.round(p.position[i * 3 + 2] * 1e4)}`;
/** paintable pieces, per triangle: joined along an edge and lying the same way round. Mirrored halves, linings and legs that only touch in one point fall apart. */
function charts(p: Part): Int32Array {
  const n = p.uv.length / 2, m = p.index.length / 3, u = p.uv, ids = new Map<string, number>(), at = new Int32Array(n), up = new Int32Array(m).map((_, i) => i), find = (a: number) => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; }, edge = new Map<string, number>();
  for (let i = 0; i < n; i++) { const k = spot(p, i); let q = ids.get(k); if (q === undefined) ids.set(k, (q = ids.size)); at[i] = q; }
  for (let t = 0; t < m; t++) { const v = [0, 1, 2].map(k => p.index[t * 3 + k]), [a, b, c] = v.map(x => x * 2), w = (u[b] - u[a]) * (u[c + 1] - u[a + 1]) - (u[c] - u[a]) * (u[b + 1] - u[a + 1]) < 0 ? 1 : 0; for (let k = 0; k < 3; k++) { const x = at[v[k]], y = at[v[(k + 1) % 3]], key = `${w},${Math.min(x, y)},${Math.max(x, y)}`, o = edge.get(key); if (o === undefined) edge.set(key, t); else up[find(t)] = find(o); } }
  const id = new Map<number, number>(); return new Int32Array(m).map((_, t) => { const r = find(t); let k = id.get(r); if (k === undefined) id.set(r, (k = id.size)); return k; });
}
/** gives every paintable piece vertices of its own, so it can be moved to a free spot in the texture */
export function unfold(p: Part): Part {
  const n = p.position.length / 3, src = Array.from({ length: n }, (_, i) => i), first = new Int32Array(n).fill(-1), twin = new Map<string, number>(), index = p.index.slice(), C = charts(p);
  for (let i = 0; i < index.length; i++) { const v = p.index[i], c = C[(i / 3) | 0]; if (first[v] < 0) first[v] = c; if (first[v] === c) continue; const k = v + ',' + c; let q = twin.get(k); if (q === undefined) { q = src.length; twin.set(k, q); src.push(v); } index[i] = q; }
  if (!twin.size) return p; const take = <T extends Float32Array | Uint8Array>(a: T, k: number): T => { const o = new (a.constructor as new (l: number) => T)(src.length * k); src.forEach((s, i) => { for (let c = 0; c < k; c++) o[i * k + c] = a[s * k + c]; }); return o; };
  return { ...p, index, position: take(p.position, 3), normal: take(p.normal, 3), uv: take(p.uv, 2), skinIndex: take(p.skinIndex, 4), skinWeight: take(p.skinWeight, 4), morphs: p.morphs?.map(m => ({ name: m.name, position: take(m.position, 3) })) };
}
/** connected pieces of the UV layout, per vertex; `cut` expects a part that went through unfold() */
function islands(p: Part, cut = false): Int32Array {
  if (cut) { const C = charts(p), o = new Int32Array(p.uv.length / 2).fill(-1); p.index.forEach((v, i) => (o[v] = C[(i / 3) | 0])); let k = C.reduce((a, b) => Math.max(a, b), -1); return o.map(x => (x < 0 ? ++k : x)); }
  const n = p.uv.length / 2, up = new Int32Array(n).map((_, i) => i), find = (a: number) => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; }, seen = new Map<string, number>();
  for (let i = 0; i < n; i++) { const k = spot(p, i), s = seen.get(k); if (s === undefined) seen.set(k, i); else up[find(i)] = find(s); }
  for (let i = 0; i < p.index.length; i += 3) { const a = find(p.index[i]); up[find(p.index[i + 1])] = a; up[find(p.index[i + 2])] = a; }
  const id = new Map<number, number>(), o = new Int32Array(n); for (let i = 0; i < n; i++) { const r = find(i); let k = id.get(r); if (k === undefined) id.set(r, (k = id.size)); o[i] = k; } return o;
}
/** skyline bottom-left packing; false when it does not fit */
function pack(rects: { aw: number; ah: number; ax: number; ay: number }[], side: number, pad: number): boolean {
  const area = rects.reduce((s, r) => s + (r.aw + 2 * pad) * (r.ah + 2 * pad), 0); if (area > side * side) return false; const sky: { x: number; y: number; w: number }[] = [{ x: 0, y: 0, w: side }];
  for (const r of [...rects].sort((a, b) => b.ah - a.ah || b.aw - a.aw)) { const w = r.aw + 2 * pad, h = r.ah + 2 * pad; let best = -1, by = Infinity;
    for (let i = 0; i < sky.length; i++) { if (sky[i].x + w > side) break; let y = 0, left = w; for (let j = i; left > 0; j++) { y = Math.max(y, sky[j].y); left -= sky[j].w; } if (y + h <= side && y < by) { by = y; best = i; } }
    if (best < 0) return false; const x = sky[best].x; r.ax = x + pad; r.ay = by + pad; const seg = { x, y: by + h, w }; let i = best, left = w; while (left > 0 && i < sky.length) { if (sky[i].w <= left) { left -= sky[i].w; sky.splice(i, 1); } else { sky[i].x += left; sky[i].w -= left; left = 0; } } sky.splice(best, 0, seg);
    for (let k = sky.length - 2; k >= 0; k--) if (sky[k].y === sky[k + 1].y) { sky[k].w += sky[k + 1].w; sky.splice(k + 1, 1); } }
  return true;
}
/** a place of its own for every piece of these parts (which went through unfold), in proportion to its real size */
export function spread(parts: Part[], side: number, pad = 3): Float32Array[] {
  const all: { pi: number; x: number; y: number; w: number; h: number; k: number; ax: number; ay: number; aw: number; ah: number }[] = [], of: Int32Array[] = [], first: number[] = [];
  parts.forEach((p, pi) => { const c = islands(p, true), n = c.reduce((a, b) => Math.max(a, b), -1) + 1, box = Array.from({ length: n }, () => [Infinity, Infinity, -Infinity, -Infinity]), real = new Float64Array(n), flat = new Float64Array(n), P = p.position, U = p.uv; of.push(c); first.push(all.length);
    c.forEach((q, v) => { const b = box[q], x = U[v * 2], y = U[v * 2 + 1]; b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); });
    for (let t = 0; t < p.index.length; t += 3) { const [i, j, k] = [p.index[t], p.index[t + 1], p.index[t + 2]], e = (a: number, o: number) => P[a * 3 + o] - P[i * 3 + o], cx = e(j, 1) * e(k, 2) - e(j, 2) * e(k, 1), cy = e(j, 2) * e(k, 0) - e(j, 0) * e(k, 2), cz = e(j, 0) * e(k, 1) - e(j, 1) * e(k, 0); real[c[i]] += Math.hypot(cx, cy, cz); flat[c[i]] += Math.abs((U[j * 2] - U[i * 2]) * (U[k * 2 + 1] - U[i * 2 + 1]) - (U[k * 2] - U[i * 2]) * (U[j * 2 + 1] - U[i * 2 + 1])); }
    box.forEach((b, q) => all.push({ pi, x: b[0], y: b[1], w: Math.max(b[2] - b[0], 1e-5), h: Math.max(b[3] - b[1], 1e-5), k: flat[q] > 1e-12 ? Math.min(100, Math.sqrt(real[q] / flat[q])) : 0.01, ax: 0, ay: 0, aw: 0, ah: 0 })); });
  const fit = (s: number) => { for (const r of all) { r.aw = Math.min(side - 2 * pad, Math.max(2, Math.ceil(r.w * r.k * s))); r.ah = Math.min(side - 2 * pad, Math.max(2, Math.ceil(r.h * r.k * s))); } return pack(all, side, pad); }; let lo = 5, hi = 8000; for (let i = 0; i < 12; i++) { const m = Math.sqrt(lo * hi); if (fit(m)) lo = m; else hi = m; } fit(lo);
  return parts.map((p, pi) => { const o = new Float32Array(p.uv.length); for (let v = 0; v < o.length / 2; v++) { const r = all[first[pi] + of[pi][v]]; o[v * 2] = (r.ax + ((p.uv[v * 2] - r.x) / r.w) * r.aw) / side; o[v * 2 + 1] = (r.ay + ((p.uv[v * 2 + 1] - r.y) / r.h) * r.ah) / side; } return o; });
}

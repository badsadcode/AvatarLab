/** Bakes every texture on the GPU. Results are plain render-target textures, usable in the viewport and readable for export. */
import * as THREE from 'three';
import type { MatInst, Recipe } from '../core/types';
import type { Human } from '../core/human';
import { MATERIALS, toLinear } from '../core/materials';
import { clamp, smooth } from '../core/rng';
import { quadNormals } from '../core/body';
import { scalpField } from '../core/scalp';
import * as SH from './shaders';

export interface TexSet { map: THREE.Texture; normalMap: THREE.Texture; ormMap: THREE.Texture; targets: THREE.WebGLRenderTarget[] }
const PAINT: Record<string, number> = { none: 0, warband: 1, stripes: 2, half: 3, tattoo: 4, shadow: 5 };
export const SKIN_KIND: Record<string, number> = { human: 0, green: 1, rotten: 2, scales: 3, smooth: 4, bark: 5 };

export class Baker {
  private scene = new THREE.Scene(); private cam = new THREE.Camera(); private quad: THREE.Mesh;
  private mats = new Map<string, THREE.ShaderMaterial>(); private cache = new Map<string, TexSet>(); private order: string[] = [];
  private skinGeo?: THREE.BufferGeometry; private skinRT = new Map<number, TexSet>(); private skinKey = ''; private eyeKey = ''; private images = new Map<string, THREE.Texture>();
  eyePos = new THREE.Vector3();
  onImage?: () => void;
  constructor(private r: THREE.WebGLRenderer) { this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad); }

  private shader(name: string, vs: string, fs: string, uniforms: Record<string, any>, defines: Record<string, number> = {}) {
    let m = this.mats.get(name); if (!m) { m = new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, defines, uniforms: {}, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.NoBlending }); this.mats.set(name, m); }
    for (const k in uniforms) (m.uniforms[k] ??= { value: null }).value = uniforms[k]; return m;
  }
  makeSet(size: number, wrap = true): TexSet {
    const mk = (srgb: boolean) => { const t = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, colorSpace: srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace }); t.texture.wrapS = t.texture.wrapT = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.texture.anisotropy = 8; return t; };
    const a = mk(true), b = mk(false), c = mk(false); return { map: a.texture, normalMap: b.texture, ormMap: c.texture, targets: [a, b, c] };
  }
  private run(set: TexSet, mat: THREE.ShaderMaterial, geo?: THREE.BufferGeometry) {
    const old = this.quad.geometry, prev = this.r.getRenderTarget(), ac = this.r.autoClear, cc = this.r.getClearColor(new THREE.Color()), ca = this.r.getClearAlpha(); if (geo) this.quad.geometry = geo; this.quad.material = mat;
    set.targets.forEach((t, i) => { mat.uniforms.pass = { value: i }; this.r.setRenderTarget(t); this.r.setClearColor(i === 1 ? 0x8080ff : 0x000000, 1); this.r.autoClear = true; this.r.render(this.scene, this.cam); });
    this.r.setRenderTarget(prev); this.r.autoClear = ac; this.r.setClearColor(cc, ca); this.quad.geometry = old;
  }
  /** resolution of tileable material sets in the viewport */
  tileSize = 512;
  surface(m: MatInst, size = this.tileSize): TexSet {
    const d = MATERIALS[m.type] ?? MATERIALS.cotton, key = [m.type, m.color, m.color2, m.rough, m.metal, m.wear, m.bump, size].join('|'); const hit = this.cache.get(key); if (hit) { this.order.splice(this.order.indexOf(key), 1); this.order.push(key); return hit; }
    const set = this.makeSet(size);
    this.run(set, this.shader('surf' + d.id, SH.QUAD_VS, SH.SURFACE_FS, { c1: new THREE.Vector3(...toLinear(m.color)), c2: new THREE.Vector3(...toLinear(m.color2 ?? d.color2)), rough: m.rough ?? d.rough, metal: m.metal ?? d.metal, wear: m.wear ?? 0, bump: d.bump * (m.bump ?? 1) * (size / 512), texel: 1 / size }, { ID: d.id }));
    this.cache.set(key, set); this.order.push(key); if (this.order.length > 140) { const k = this.order.shift()!; this.cache.get(k)!.targets.forEach(t => t.dispose()); this.cache.delete(k); }
    return set;
  }
  image(url: string, srgb: boolean) { let t = this.images.get(url); if (!t) { t = new THREE.TextureLoader().load(url, () => this.onImage?.()); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; this.images.set(url, t); } return t; }

  /** neutral-space attributes that drive the skin shader; computed once */
  private buildSkinGeo(h: Human) {
    const { src, uv, quads } = h.mesh.body, n = src.length, B = h.base, N = quadNormals(B, h.bodyQuads, h.n), g = new THREE.BufferGeometry();
    const eye = [0, 1, 2].map(k => { const c = h.cube('joint-l-eye'); return c.reduce((a, i) => a + B[i * 3 + k], 0) / c.length; }); this.eyePos.set(eye[0], eye[1], eye[2]);
    const lipsV = h.targetMask(['mouth-lowerlip-volume-incr', 'mouth-upperlip-volume-incr']), noseV = h.targetMask(['nose-point-width-incr', 'nose-flaring-incr']), earV = h.targetMask(['l-ear-scale-incr', 'r-ear-scale-incr']), cheekV = h.targetMask(['l-cheek-volume-incr', 'r-cheek-volume-incr']), lidV = h.targetMask(['expr-eye-left-closure', 'expr-eye-right-closure']);
    // cavity: mean curvature proxy from neighbours
    const nb: number[][] = Array.from({ length: h.bodyVerts }, () => []); for (let i = 0; i < h.bodyQuads.length; i += 4) for (let k = 0; k < 4; k++) nb[h.bodyQuads[i + k]].push(h.bodyQuads[i + (k + 1) % 4], h.bodyQuads[i + (k + 3) % 4]);
    let cav = new Float32Array(h.n); for (let i = 0; i < h.bodyVerts; i++) { let s = 0, l = 0; for (const j of nb[i]) { const d = [0, 1, 2].map(k => B[j * 3 + k] - B[i * 3 + k]); const L = Math.hypot(d[0], d[1], d[2]) || 1; s += (d[0] * N[i * 3] + d[1] * N[i * 3 + 1] + d[2] * N[i * 3 + 2]) / L; l++; } cav[i] = clamp(0.62 - (s / (l || 1)) * 1.15, 0, 1); }
    for (let it = 0; it < 2; it++) { const c2 = cav.slice(); for (let i = 0; i < h.bodyVerts; i++) { let s = cav[i] * 2, w = 2; for (const j of nb[i]) { s += cav[j]; w++; } c2[i] = s / w; } cav = c2; }
    const ao = h.arr('ao');
    const handB = h.bones.map(b => /^(hand|index|middle|ring|pinky|thumb)/.test(b.name)), tipB = h.bones.map(b => /_03_/.test(b.name)), footB = h.bones.map(b => /^(foot|ball)/.test(b.name));
    const m1 = new Float32Array(n * 4), m2 = new Float32Array(n * 4), pos = new Float32Array(n * 3), nr = new Float32Array(n * 3);
    for (let r = 0; r < n; r++) { const i = src[r], x = B[i * 3], y = B[i * 3 + 1], z = B[i * 3 + 2]; for (let k = 0; k < 3; k++) { pos[r * 3 + k] = B[i * 3 + k]; nr[r * 3 + k] = N[i * 3 + k]; }
      let hand = 0, tip = 0, foot = 0; for (let k = 0; k < 4; k++) { const b = h.skinIndex[i * 4 + k], w = h.skinWeight[i * 4 + k]; if (handB[b]) hand += w; if (tipB[b]) tip += w; if (footB[b]) foot += w; }
      const head = h.fields.headW[i], cx = Math.abs(x), ey = y - eye[1];
      m1[r * 4] = smooth(0.30, 0.62, lipsV[i]) ; m1[r * 4 + 1] = 0;
      m1[r * 4 + 2] = clamp(noseV[i] * 0.9 + earV[i] * 0.55 + cheekV[i] * 0.8 + (hand > 0.5 ? 0.35 : 0) + (foot > 0.5 ? 0.3 : 0), 0, 1);
      m1[r * 4 + 3] = head > 0.5 ? smooth(-0.05, 0.12, scalpField(x, y, z, eye)) : 0;
      const jaw = head > 0.3 ? smooth(-0.42, -0.62, ey) * smooth(-0.25, 0.1, z) * smooth(-1.75, -1.45, ey) : 0, cheekEdge = smooth(0.35, 0.62, cx) * smooth(-0.15, -0.4, ey) * smooth(0.0, 0.2, z) * (head > 0.5 ? 1 : 0);
      m2[r * 4] = clamp(cav[i] * 0.45 + ao[i] * 0.75 - 0.1, 0, 1) * smooth(0.12, 0.5, ao[i]); m2[r * 4 + 1] = clamp(Math.max(jaw, cheekEdge * 0.7), 0, 1) * (1 - m1[r * 4]); m2[r * 4 + 2] = lidV[i];
      m2[r * 4 + 3] = hand > 0.4 ? smooth(0.1, 0.5, -(N[i * 3] * (x > 0 ? -0.0 : 0.0) + palmDot(N, i, x))) : foot > 0.5 ? smooth(0.3, 0.7, -N[i * 3 + 1]) : 0; void tip; }
    const idx = new Uint32Array(quads.length / 4 * 6); for (let i = 0, o = 0; i < quads.length; i += 4) { idx[o++] = quads[i]; idx[o++] = quads[i + 1]; idx[o++] = quads[i + 2]; idx[o++] = quads[i]; idx[o++] = quads[i + 2]; idx[o++] = quads[i + 3]; }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aBase', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aBaseN', new THREE.BufferAttribute(nr, 3)); g.setAttribute('aMask', new THREE.BufferAttribute(m1, 4)); g.setAttribute('aMask2', new THREE.BufferAttribute(m2, 4)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1)); return g;
  }
  skinScale = 1;
  skin(h: Human, r: Recipe, size: number): TexSet { size *= this.skinScale;
    this.skinGeo ??= this.buildSkinGeo(h);
    let set = this.skinRT.get(size); const s = r.skin, key = JSON.stringify([s, r.brows, r.hair.color, r.hair.style === 'bald', r.style, r.macro.gender > 0.5, r.seed % 100, size]);
    if (set && key === this.skinKey) return set; if (!set) { set = this.makeSet(size, false); this.skinRT.set(size, set); } this.skinKey = key;
    const L = (c: string) => new THREE.Vector3(...toLinear(c));
    const m = this.shader('skin', SH.SKIN_VS, SH.SKIN_FS, { rect: new THREE.Vector4(0, 0, 1, 1), kind: SKIN_KIND[s.type] ?? 0, paint: PAINT[s.paint] ?? 0, tone: L(s.tone), accent: L(s.accent), browC: L(r.brows.color), hairC: L(r.hair.color), paintC: L(s.paintColor), rough: s.rough, detail: r.style === 'realistic' ? s.detail : s.detail * 0.45, freckles: s.freckles, wrinkles: s.wrinkles, blush: s.blush, stubble: s.stubble, dirt: s.dirt, blood: s.blood, veins: s.veins, pattern: s.pattern, scars: s.scars, lipsK: s.lips, browT: r.brows.thickness, gender: r.macro.gender, styl: r.style === 'realistic' ? 0 : r.style === 'stylized' ? 1 : 2, texel: 1 / size, scalpK: r.hair.style === 'bald' ? 0 : 0.9, seed: (r.seed % 100) * 0.37, eye: this.eyePos });
    // two passes: slightly fattened islands first so mip-mapping never bleeds background into seams
    const old = this.quad.geometry; void old; this.runSkin(set, m, size); return set;
  }
  private runSkin(set: TexSet, m: THREE.ShaderMaterial, size: number) {
    const prev = this.r.getRenderTarget(), ac = this.r.autoClear, old = this.quad.geometry; this.quad.geometry = this.skinGeo!; this.quad.material = m; this.r.autoClear = false;
    const e = 3 / size, offs = [[-e, 0], [e, 0], [0, -e], [0, e], [-e, -e], [e, e], [-e, e], [e, -e], [0, 0]];
    set.targets.forEach((t, i) => { m.uniforms.pass = { value: i }; t.texture.generateMipmaps = false; this.r.setRenderTarget(t); this.r.setClearColor(i === 1 ? 0x8080ff : 0x555555, 1); this.r.clear(); offs.forEach((o, k) => { if (k === offs.length - 1) t.texture.generateMipmaps = true; (m.uniforms.rect.value as THREE.Vector4).set(o[0], o[1], 1, 1); this.r.render(this.scene, this.cam); }); });
    this.r.setRenderTarget(prev); this.r.autoClear = ac; this.quad.geometry = old;
  }
  private eyeSet?: TexSet;
  eye(r: Recipe) { this.eyeSet ??= this.makeSet(512, false); const key = JSON.stringify([r.eyes, r.style]); if (key !== this.eyeKey) { this.eyeKey = key; this.run(this.eyeSet, this.shader('eye', SH.QUAD_VS, SH.EYE_FS, { iris: new THREE.Vector3(...toLinear(r.eyes.color)), sclera: new THREE.Vector3(...toLinear(r.eyes.sclera)), pupil: r.eyes.pupil === 'round' ? 0 : r.eyes.pupil === 'slit' ? 1 : 2, styl: r.style === 'realistic' ? 0 : 1, glow: r.eyes.glow })); } return this.eyeSet; }
  private hairSets = new Map<string, { key: string; set: TexSet }>();
  /** mode 0 strand cards, 1 lashes, 2 solid clumps */
  hair(slot: string, c1: string, c2: string, mode: number, dens = 1) { let e = this.hairSets.get(slot); if (!e) this.hairSets.set(slot, (e = { key: '', set: this.makeSet(mode === 1 ? 256 : 1024, false) })); const key = [c1, c2, mode, dens].join('|'); if (e.key !== key) { e.key = key; this.run(e.set, this.shader('hair', SH.QUAD_VS, SH.HAIR_FS, { c1: new THREE.Vector3(...toLinear(c1)), c2: new THREE.Vector3(...toLinear(c2)), mode, dens })); } return e.set; }
  read(t: THREE.WebGLRenderTarget) { const b = new Uint8Array(t.width * t.height * 4); this.r.readRenderTargetPixels(t, 0, 0, t.width, t.height, b); return b; }
}
function palmDot(N: Float32Array, i: number, x: number) { // back of the hand in the neutral pose points up and outwards
  const s = x > 0 ? 1 : -1; return N[i * 3] * s * 0.72 + N[i * 3 + 1] * 0.55 + N[i * 3 + 2] * 0.3; }

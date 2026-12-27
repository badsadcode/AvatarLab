/**
 * Draws the paint layers of a character (core/paint.ts) into textures, on the GPU.
 *
 * First the model is laid out flat: `lay` stores for every texel which spot of the model it is (place, direction, distance to sharp edges and inner corners).
 * Every layer is then one pass over that picture, whatever the model looks like. The stage and the exported atlas use the same code with other layouts,
 * so what is exported is what was painted, at any resolution.
 */
import * as THREE from 'three';
import type { BodyState } from '../core/body';
import { groupOf, sharpness, SPREADS, surfaceOf, takesPaint, unpin, visible, type PaintLayer, type Spread, type Stroke } from '../core/paint';
import type { Part, Recipe } from '../core/types';

const SPOTS = 48, KINDS: Spread[] = ['brush', 'sticker', 'edges', 'creases', 'ground', 'above', 'spots', 'grain'];
const FLAT_VS = `in vec3 edge;in vec3 crease;in float part;uniform vec2 shift;out vec3 vP;out vec3 vN;out vec3 vE;out vec3 vC;flat out float vPart;
void main(){vP=position;vN=normal;vE=edge;vC=crease;vPart=part;gl_Position=vec4((uv+shift)*2.-1.,0.,1.);}`;
const FLAT_FS = `precision highp float;in vec3 vP;in vec3 vN;in vec3 vE;in vec3 vC;flat in float vPart;layout(location=0) out vec4 o0;layout(location=1) out vec4 o1;
vec2 fold(vec3 n){n/=abs(n.x)+abs(n.y)+abs(n.z);if(n.z<0.)n.xy=(1.-abs(n.yx))*vec2(n.x<0.?-1.:1.,n.y<0.?-1.:1.);return n.xy;}
void main(){o0=vec4(vP,vPart);o1=vec4(fold(normalize(vN)),min(vE.x,min(vE.y,vE.z)),min(vC.x,min(vC.y,vC.z)));}`;
const QUAD_VS = 'out vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const LAYER_FS = `precision highp float;in vec2 vUv;layout(location=0) out vec4 o0;layout(location=1) out vec4 o1;
uniform sampler2D g0;uniform sampler2D g1;uniform sampler2D who;uniform sampler2D pic;uniform int kind;uniform float H;uniform float low;uniform vec3 color;uniform float amount;uniform float size;uniform float soft;uniform float rough;uniform float seed;uniform vec4 surf;
uniform vec4 P[${SPOTS}];uniform vec4 D[${SPOTS}];uniform int count;uniform vec4 around;uniform float r;uniform float hard;uniform vec2 turn;uniform float aspect;
float hash(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
vec3 hash3(vec3 p){return vec3(hash(p),hash(p+17.3),hash(p+41.9));}
float noise(vec3 p){p+=100.+seed*7.31;vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){return noise(p)*.55+noise(p*2.1+5.)*.28+noise(p*4.3+9.)*.17;}
vec3 unfold(vec2 e){vec3 n=vec3(e,1.-abs(e.x)-abs(e.y));float t=max(-n.z,0.);n.xy+=vec2(n.x<0.?t:-t,n.y<0.?t:-t);return normalize(n);}
void main(){vec4 a=texture(g0,vUv);if(a.w<.5)discard;float on=texelFetch(who,ivec2(int(a.w+.5)-1,0),0).r;if(on<.5)discard;
vec4 b=texture(g1,vUv);vec3 p=a.xyz,n=unfold(b.xy),q=p/H;float c=0.;vec3 col=color;
if(kind==0){if(distance(p,around.xyz)>around.w)discard;for(int i=0;i<count;i++){vec3 s=P[i].xyz,e=D[i].w>.5&&i+1<count?P[i+1].xyz:s,l=e-s;float t=clamp(dot(p-s,l)/max(dot(l,l),1e-9),0.,1.),d=distance(p,s+l*t);if(d<r)c=max(c,(1.-smoothstep(r*min(hard,.96),r,d))*smoothstep(-.3,.1,dot(n,D[i].xyz)));}}
else if(kind==1){if(distance(p,around.xyz)>around.w)discard;vec3 z=D[0].xyz,y=abs(z.y)>.9?vec3(0,0,z.y>0.?-1:1):vec3(0,1,0);y=normalize(y-z*dot(y,z));vec3 x=cross(y,z),d=p-P[0].xyz;vec2 u=vec2(dot(d,x),dot(d,y));u=vec2(u.x*turn.x+u.y*turn.y,u.y*turn.x-u.x*turn.y)/(2.*r);u.x/=aspect;u+=.5;if(u.x<0.||u.x>1.||u.y<0.||u.y>1.||abs(dot(d,z))>r||dot(n,z)<.1)discard;vec4 t=textureLod(pic,u,0.);c=t.a;col=t.rgb*color;}
else if(kind==2||kind==3){float w=size*H,d=kind==2?b.z:b.w,u=fbm(q*160.)-.5;d+=u*rough*w*1.8;c=1.-smoothstep(w*(1.-soft)*.85,w*1.1,d);if(kind==3)c*=c;c*=mix(1.,smoothstep(.3,.62,fbm(q*22.+3.)),rough*.85);}
else if(kind==4){float h=(p.y-low)/H+(fbm(q*24.)-.5)*rough*.42;c=1.-smoothstep(size-soft*.4-.004,size+.004,h);}
else if(kind==5){float u=n.y+(fbm(q*30.)-.5)*rough*1.1;c=smoothstep(size,size+soft*.9+.03,u);}
else if(kind==6){vec3 g=q/size,i=floor(g);float wob=(fbm(q/size*3.)-.5)*rough;for(int x=-1;x<2;x++)for(int y=-1;y<2;y++)for(int z=-1;z<2;z++){vec3 k=i+vec3(x,y,z);float h=hash(k+seed*3.7+200.);if(h>.42)continue;vec3 m=k+.2+.6*hash3(k+seed*3.7+200.);float R=mix(.1,.62,h*h*5.6),d=distance(g,m)+wob*R*1.7;c=max(c,1.-smoothstep(R*(1.-soft)*.94,R,d));}}
else{float u=fbm(q/size),t=mix(.68,.4,rough);c=smoothstep(t-soft*.2-.006,t+soft*.2+.006,u);}
c*=amount;if(c<=0.)discard;o0=vec4(col*c,c);o1=vec4(surf.xyz*c,c)*surf.w;}`;
const OVER_FS = `precision highp float;in vec2 vUv;layout(location=0) out vec4 o0;layout(location=1) out vec4 o1;uniform sampler2D a;uniform sampler2D b;uniform float amount;void main(){o0=texture(a,vUv)*amount;o1=texture(b,vUv)*amount;}`;
/** paint onto a finished atlas; `pass` as in atlas.ts: 0 colour, 2 roughness and metal, 3 light */
const BAKE_FS = `precision highp float;in vec2 vUv;out vec4 o;uniform sampler2D a;uniform sampler2D b;uniform int pass;uniform float glow;
void main(){vec4 A=texture(a,vUv),B=texture(b,vUv);if(pass==0)o=vec4(A.rgb,A.a);else if(pass==2)o=vec4(B.a,B.r,B.g,B.a);else o=vec4(A.a>.004?A.rgb/A.a*B.b*glow:vec3(0.),B.a);}`;

/** the model laid out flat, ready to be painted on */
export interface Canvas { rt: THREE.WebGLRenderTarget; side: number; parts: Part[]; body: BodyState; /** where the ground is */ low: number }
type Pair = THREE.WebGLRenderTarget;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export class Painter {
  private scene = new THREE.Scene(); private cam = new THREE.Camera(); private quad: THREE.Mesh; private masks = new Map<string, THREE.DataTexture>(); private pics = new Map<string, THREE.Texture>(); private blank = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  private mat = (fs: string, u: Record<string, unknown>) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: QUAD_VS, fragmentShader: fs, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: Object.fromEntries(Object.entries(u).map(([k, value]) => [k, { value }])) });
  private paint = this.mat(LAYER_FS, { g0: null, g1: null, who: null, pic: this.blank, kind: 0, H: 1, low: 0, color: new THREE.Color(), amount: 1, size: 0, soft: 0, rough: 0, seed: 0, surf: new THREE.Vector4(), P: Array.from({ length: SPOTS }, () => new THREE.Vector4()), D: Array.from({ length: SPOTS }, () => new THREE.Vector4()), count: 0, around: new THREE.Vector4(), r: 1, hard: 0.5, turn: new THREE.Vector2(1, 0), aspect: 1 });
  private over = this.mat(OVER_FS, { a: null, b: null, amount: 1 }); private bakeMat = this.mat(BAKE_FS, { a: null, b: null, pass: 0, glow: 1 });
  /** finished brush layers, so a new stroke does not draw the old ones again */
  private kept = new Map<string, { rt: Pair; key: string; done: string[] }>(); private keptFor: Canvas | null = null;
  /** a picture has arrived */ onImage?: () => void;
  constructor(private R: THREE.WebGLRenderer) { this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.paint); this.quad.frustumCulled = false; this.scene.add(this.quad); this.blank.needsUpdate = true; }

  private pair(side: number, mips = false): Pair {
    const rt = new THREE.WebGLRenderTarget(side, side, { count: 2, depthBuffer: false, generateMipmaps: mips, minFilter: mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter }); rt.textures[0].colorSpace = THREE.SRGBColorSpace; if (mips) rt.textures.forEach(t => (t.anisotropy = 4)); return rt;
  }
  private guard<T>(f: () => T): T { const R = this.R, ac = R.autoClear, rt = R.getRenderTarget(), c = R.getClearColor(new THREE.Color()), a = R.getClearAlpha(); R.autoClear = false; R.setClearColor(0, 0); try { return f(); } finally { R.autoClear = ac; R.setClearColor(c, a); R.setRenderTarget(rt); } }
  private pass(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget) { this.quad.material = m; this.R.setRenderTarget(to); this.R.render(this.scene, this.cam); }

  /** `uvs`: where every vertex goes in the texture, 0..1, one list per part. No two spots may share a place; `pad` texels around every piece are filled as well */
  lay(parts: Part[], uvs: Float32Array[], body: BodyState, side: number, pad: number): Canvas {
    const n = parts.reduce((s, p) => s + p.index.length, 0), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), edge = new Float32Array(n * 3), crease = new Float32Array(n * 3), part = new Float32Array(n); let o = 0, low = Infinity;
    for (const p of parts) for (let i = 1; i < p.position.length; i += 3) low = Math.min(low, p.position[i]);
    parts.forEach((p, pi) => { const s = sharpness(p); edge.set(s.edge, o * 3); crease.set(s.crease, o * 3); p.index.forEach((v, i) => { const k = o + i; for (let c = 0; c < 3; c++) { pos[k * 3 + c] = p.position[v * 3 + c]; nor[k * 3 + c] = p.normal[v * 3 + c]; } uv[k * 2] = uvs[pi][v * 2]; uv[k * 2 + 1] = uvs[pi][v * 2 + 1]; part[k] = pi + 1; }); o += p.index.length; });
    const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['edge', edge, 3], ['crease', crease, 3], ['part', part, 1]] as const) g.setAttribute(k, new THREE.BufferAttribute(a, s));
    const rt = new THREE.WebGLRenderTarget(side, side, { count: 2, depthBuffer: false, type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FLAT_VS, fragmentShader: FLAT_FS, side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: { shift: { value: new THREE.Vector2() } } }), mesh = new THREE.Mesh(g, m), scene = new THREE.Scene(); mesh.frustumCulled = false; scene.add(mesh);
    this.guard(() => { this.R.setRenderTarget(rt); this.R.clear(); const at = (x: number, y: number) => { m.uniforms.shift.value.set(x / side, y / side); this.R.render(scene, this.cam); }; for (let d = pad; d > 0; d--) for (let i = 0; i < 8; i++) at(Math.round(Math.cos((i * Math.PI) / 4)) * d, Math.round(Math.sin((i * Math.PI) / 4)) * d); at(0, 0); });
    g.dispose(); m.dispose(); return { rt, side, parts, body, low: n ? low : 0 };
  }
  private mask(c: Canvas, on: string, only?: string): THREE.DataTexture {
    const key = on + '|' + (only ?? ''); let t = this.masks.get(key); if (t) return t; const d = new Uint8Array(c.parts.length * 4); c.parts.forEach((p, i) => { if (takesPaint(p) && (on === 'all' || surfaceOf(p) === on) && (!only || groupOf(p) === only)) d[i * 4] = 255; });
    t = new THREE.DataTexture(d, c.parts.length, 1); t.needsUpdate = true; this.masks.set(key, t); return t;
  }
  private pic(url: string): THREE.Texture { let t = this.pics.get(url); if (!t) { t = new THREE.TextureLoader().load(url, () => this.onImage?.()); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; this.pics.set(url, t); } return t; }
  /** stickers are pictures, and pictures load a moment later */
  async ready(r: Recipe) { for (const l of visible(r)) if (l.image) { const t = this.pic(l.image); for (let i = 0; i < 100 && !t.image; i++) await new Promise(f => setTimeout(f, 30)); } }

  private common(c: Canvas, l: PaintLayer) {
    const u = this.paint.uniforms, S = SPREADS[l.spread].sizes, B = c.body; u.g0.value = c.rt.textures[0]; u.g1.value = c.rt.textures[1]; u.kind.value = KINDS.indexOf(l.spread); u.H.value = B.height; u.low.value = c.low; u.color.value.set(l.color); u.amount.value = l.amount; u.size.value = S ? mix(S[0], S[1], l.size) : 0; u.soft.value = l.soft; u.rough.value = l.rough; u.seed.value = l.seed;
    u.surf.value.set(l.surface?.rough ?? 0, l.surface?.metal ?? 0, l.surface?.glow ?? 0, l.surface ? 1 : 0); return u;
  }
  private stroke(c: Canvas, l: PaintLayer, s: Stroke, to: Pair) {
    const u = this.common(c, l), at = unpin(s, c.body), n = at.length / 6, r = s.r * c.body.height; if (!n) return; u.who.value = this.mask(c, l.on, s.only); u.r.value = r; u.hard.value = s.hard; u.amount.value = 1; if (l.spread === 'brush') u.color.value.set(s.color); if (s.erase) u.surf.value.set(0, 0, 0, 1);
    this.paint.blendSrc = s.erase ? THREE.ZeroFactor : THREE.OneFactor;
    if (l.spread === 'sticker') { const t = this.pic(l.image!), im = t.image as { width: number; height: number } | undefined; if (!im?.width) return; const a = ((l.turn ?? 0) * Math.PI) / 180; u.pic.value = t; u.aspect.value = im.width / im.height; u.turn.value.set(Math.cos(a), Math.sin(a)); }
    const P = u.P.value as THREE.Vector4[], D = u.D.value as THREE.Vector4[], lo = new THREE.Vector3(), hi = new THREE.Vector3(), v = new THREE.Vector3(), w = new THREE.Vector3(), gap = r * 3 + 0.03 * c.body.height;
    // a long stroke goes in pieces, each starting where the last one ended
    for (let i = 0; i < n; i += SPOTS - 1) { const m = Math.min(SPOTS, n - i); lo.setScalar(Infinity); hi.setScalar(-Infinity); for (let k = 0; k < m; k++) { const o = (i + k) * 6; v.fromArray(at, o); lo.min(v); hi.max(v); P[k].set(v.x, v.y, v.z, 0); const next = k + 1 < m && w.fromArray(at, o + 6).distanceTo(v) < gap; D[k].set(at[o + 3], at[o + 4], at[o + 5], next ? 1 : 0); }
      u.count.value = m; v.copy(lo).add(hi).multiplyScalar(0.5); u.around.value.set(v.x, v.y, v.z, hi.distanceTo(v) + r * (l.spread === 'sticker' ? 1.5 * Math.max(1, u.aspect.value) : 1)); this.pass(this.paint, to); if (l.spread === 'sticker' || i + m >= n) break; }
    this.paint.blendSrc = THREE.OneFactor;
  }
  /** draws all layers into `to` (or a new pair of textures). `live`: a stroke that is still being drawn, for the layer of that id */
  draw(c: Canvas, r: Recipe, to = this.pair(c.side, true), live?: { layer: string; strokes: Stroke[] }): Pair {
    if (this.keptFor !== c) this.forget(); this.keptFor = c; const all = (r.paint ?? []).filter(l => !l.hidden && l.amount > 0), seen = new Set<string>();
    this.guard(() => { this.R.setRenderTarget(to); this.R.clear();
      for (const l of all) { if (l.spread === 'sticker' && !l.image) continue; if (l.spread !== 'brush' && l.spread !== 'sticker') { this.common(c, l).who.value = this.mask(c, l.on); this.pass(this.paint, to); continue; }
        const key = JSON.stringify([l.on, l.surface, l.image, l.turn, l.spread === 'sticker' && l.color]), ids = l.strokes?.map(s => s.id) ?? [], now = live?.layer === l.id ? live.strokes : []; if (!ids.length && !now.length) continue; seen.add(l.id); let k = this.kept.get(l.id);
        if (!k || k.key !== key || k.done.some((x, i) => x !== ids[i]) || l.spread === 'sticker') { k = { rt: k?.rt ?? this.pair(c.side), key, done: [] }; this.kept.set(l.id, k); this.R.setRenderTarget(k.rt); this.R.clear(); }
        for (const s of l.strokes!.slice(k.done.length)) this.stroke(c, l, s, k.rt); k.done = ids; let from = k.rt; if (now.length) { from = this.scratch(c.side); this.R.setRenderTarget(from); this.R.clear(); this.lay2(k.rt, from, 1); for (const s of now) this.stroke(c, l, s, from); }
        this.lay2(from, to, l.amount); } });
    for (const [id, k] of this.kept) if (!seen.has(id)) { k.rt.dispose(); this.kept.delete(id); } return to;
  }
  private spare: Pair | null = null; private scratch(side: number) { if (this.spare?.width !== side) { this.spare?.dispose(); this.spare = this.pair(side); } return this.spare!; }
  private lay2(from: Pair, to: Pair, amount: number) { const u = this.over.uniforms; u.a.value = from.textures[0]; u.b.value = from.textures[1]; u.amount.value = amount; this.pass(this.over, to); }
  /** onto a finished atlas texture; `glow`: what full glow is worth there */
  bake(coat: Pair, to: THREE.WebGLRenderTarget, pass: number, glow = 1) { const u = this.bakeMat.uniforms; u.a.value = coat.textures[0]; u.b.value = coat.textures[1]; u.pass.value = pass; u.glow.value = glow; to.scissorTest = false; to.viewport.set(0, 0, to.width, to.height); this.guard(() => this.pass(this.bakeMat, to)); }
  forget() { this.kept.forEach(k => k.rt.dispose()); this.kept.clear(); this.masks.forEach(t => t.dispose()); this.masks.clear(); this.keptFor = null; }
  dispose() { this.forget(); this.spare?.dispose(); this.pics.forEach(t => t.dispose()); this.paint.dispose(); this.over.dispose(); this.bakeMat.dispose(); this.quad.geometry.dispose(); this.blank.dispose(); }
}
/** shows a coat of paint on a material of three */
export function wear(m: THREE.MeshStandardMaterial, coat: Pair) {
  const was = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, R) => { was.call(m, s, R); s.uniforms.coatA = { value: coat.textures[0] }; s.uniforms.coatB = { value: coat.textures[1] }; s.vertexShader = 'attribute vec2 coatUv;varying vec2 vCoat;\n' + s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvCoat=coatUv;');
    s.fragmentShader = 'uniform sampler2D coatA;uniform sampler2D coatB;varying vec2 vCoat;\n' + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\nvec4 cA=texture2D(coatA,vCoat),cB=texture2D(coatB,vCoat);diffuseColor.rgb=diffuseColor.rgb*(1.-cA.a)+cA.rgb;').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=roughnessFactor*(1.-cB.a)+cB.r;').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor=metalnessFactor*(1.-cB.a)+cB.g;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance=totalEmissiveRadiance*(1.-cB.a)+(cA.a>.004?cA.rgb/cA.a*cB.b*${GLOW.toFixed(1)}:vec3(0.));`); };
  m.customProgramCacheKey = () => key + '|coat';
}
/** how bright paint is that glows fully */
export const GLOW = 1.6;

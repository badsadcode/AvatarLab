/** Real-time viewport: owns the renderer, skeleton, part meshes, lights and cameras. Knows nothing about React. */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Part, Recipe } from '../core/types';
import type { BodyState } from '../core/body';
import type { Human } from '../core/human';
import { MATERIALS } from '../core/materials';
import { Baker } from './baker';
import type { Yard } from './yard';
import type { PropNode } from '../core/props-kit';
import { Rack } from './rack';
import { Guest } from './guest';
import { painted, takesPaint, type Stroke } from '../core/paint';
import { spread, unfold } from './atlas';
import { Painter, wear, type Canvas } from './painter';

export type Shading = 'pbr' | 'clay' | 'solid' | 'wire' | 'normals';
export interface ViewOptions { shading: Shading; wireOverlay: boolean; skeleton: boolean; joints: boolean; sockets: boolean; grid: boolean; shadows: boolean; env: string; envIntensity: number; keyIntensity: number; keyAngle: number; exposure: number; ortho: boolean; background: boolean; autoRotate: boolean }
export const DEFAULT_VIEW: ViewOptions = { shading: 'pbr', wireOverlay: false, skeleton: false, joints: false, sockets: false, grid: true, shadows: true, env: 'studio', envIntensity: 1.05, keyIntensity: 1, keyAngle: 38, exposure: 1, ortho: false, background: true, autoRotate: false };
interface Env { label: string; sky: string; horizon: string; ground: string; key: string; keyI: number; fill: number; soft: [number, number, number, number, number, string][]; bgTop: string; bgBot: string }
export const ENVIRONMENTS: Record<string, Env> = {
  studio: { label: 'Studio', sky: '#4b4f57', horizon: '#6a6d73', ground: '#35322f', key: '#fff1e0', keyI: 2.6, fill: 1, soft: [[-4, 4, 4, 3, 9, '#ffffff'], [5, 3, 1, 2, 5, '#cfdcff'], [0, 6, -4, 5, 6, '#ffe2c4']], bgTop: '#3a3c40', bgBot: '#232427' },
  daylight: { label: 'Daylight', sky: '#7fa6d8', horizon: '#d5dfe8', ground: '#6b6353', key: '#fff4dc', keyI: 3.4, fill: 1.2, soft: [], bgTop: '#8fa8c2', bgBot: '#59636c' },
  sunset: { label: 'Golden hour', sky: '#5b6a92', horizon: '#f0a463', ground: '#4a3b32', key: '#ffb066', keyI: 3.6, fill: 1, soft: [[6, 1.4, 3, 3, 14, '#ffa04d']], bgTop: '#5d5a6d', bgBot: '#3a2f2e' },
  overcast: { label: 'Overcast', sky: '#b9c1c8', horizon: '#a9afb3', ground: '#5d5b56', key: '#e8eef5', keyI: 1.3, fill: 1.3, soft: [], bgTop: '#7b8287', bgBot: '#4b4f52' },
  night: { label: 'Moonlight', sky: '#1b2740', horizon: '#2b3a55', ground: '#12141a', key: '#9dbcff', keyI: 1.9, fill: 0.7, soft: [[-5, 3, -3, 2, 6, '#6fa0ff'], [5, 1, 3, 1.2, 4, '#ff9a4d']], bgTop: '#1c2434', bgBot: '#0d1017' },
  neon: { label: 'Neon', sky: '#1a1230', horizon: '#2a1c48', ground: '#101018', key: '#ffd9f4', keyI: 1.4, fill: 0.8, soft: [[-5, 2, 2, 3, 12, '#ff3aa8'], [5, 2, 0, 3, 12, '#21c8ff']], bgTop: '#251a3a', bgBot: '#0e0c18' },
};

/** what is under the pointer: the mesh, the place on it in the bind pose, and the bone that moves that place most */
export interface Pointed { part: Part; at: THREE.Vector3; bone: string; /** the way the surface faces there, bind pose */ normal: THREE.Vector3; /** metres from the camera */ far: number }
/** neutral light from high up on one side: relief shows, colour does not */
const CLAY_LIGHT = { key: '#ffffff', keyI: 3.1, fill: 0.55, env: 'studio' };
const EVERYWHERE = new THREE.Sphere(new THREE.Vector3(), 1e3);

export class Viewport {
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); baker: Baker;
  persp = new THREE.PerspectiveCamera(32, 1, 0.02, 60); orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, -20, 60); controls: OrbitControls;
  root = new THREE.Group(); bones: THREE.Bone[] = []; skeleton!: THREE.Skeleton; meshes = new Map<string, THREE.SkinnedMesh>(); body?: BodyState; recipe?: Recipe;
  opts: ViewOptions = { ...DEFAULT_VIEW }; onFrame?: (dt: number) => void; onPick?: (hit: Pointed | null) => void; /** called while the pointer moves over the canvas, if set */ onHover?: (hit: Pointed | null, x: number, y: number) => void; highlight: string | null = null;
  private key = new THREE.DirectionalLight(0xffffff, 3); private rim = new THREE.DirectionalLight(0xffffff, 1.2); private grid = new THREE.Group(); private skelLines!: THREE.LineSegments; private jointPts!: THREE.InstancedMesh; private socketG = new THREE.Group();
  private pmrem: THREE.PMREMGenerator; private envs = new Map<string, THREE.Texture>(); private bg!: THREE.Mesh; private dirty = 2; private last = performance.now(); private floor!: THREE.Mesh; private camAnim: { p0: THREE.Vector3; p1: THREE.Vector3; t0: THREE.Vector3; t1: THREE.Vector3; k: number } | null = null;
  fps = 0; running = true; /** right before a picture is drawn */ beforeRender?: () => void;
  /** things to work with, such as handles: on the screen, but not in pictures */ private tools: THREE.Object3D[] = []; addTool(o: THREE.Object3D) { this.tools = [...this.tools.filter(t => t.parent), o]; this.scene.add(o); }
  /** the playground, while it is open: it moves the character through the level and drives the camera itself */ yard: Yard | null = null;

  constructor(public canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap; this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.info.autoReset = false;
    this.baker = new Baker(this.renderer); this.baker.onImage = () => this.invalidate(); this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.persp.position.set(1.1, 1.35, 4.2); this.controls = new OrbitControls(this.persp, canvas); this.controls.target.set(0, 0.92, 0); this.controls.enableDamping = true; this.controls.dampingFactor = 0.12; this.controls.minDistance = 0.18; this.controls.maxDistance = 14; this.controls.addEventListener('change', () => this.invalidate());
    this.scene.add(this.root); this.setupStage(); this.pick(); this.applyOptions(this.opts); this.loop();
  }
  private setupStage() {
    const k = this.key; k.castShadow = true; k.shadow.mapSize.set(2048, 2048); k.shadow.camera.left = k.shadow.camera.bottom = -1.6; k.shadow.camera.right = k.shadow.camera.top = 1.6; k.shadow.camera.near = 0.5; k.shadow.camera.far = 12; k.shadow.bias = -0.0004; k.shadow.normalBias = 0.012; k.shadow.radius = 5; this.scene.add(k, k.target, this.rim);
    k.target.position.set(0, 0.9, 0);
    this.floor = new THREE.Mesh(new THREE.CircleGeometry(9, 64), new THREE.ShadowMaterial({ opacity: 0.42 })); this.floor.rotation.x = -Math.PI / 2; this.floor.receiveShadow = true; this.scene.add(this.floor);
    const lines = (step: number, c: number, o: number, skip: number) => { const p: number[] = []; const R = 5; for (let x = -R; x <= R + 1e-6; x += step) { if (skip && Math.abs(x / skip - Math.round(x / skip)) < 1e-4) continue; p.push(x, 0, -R, x, 0, R, -R, 0, x, R, 0, x); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); const m = new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false }); m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <project_vertex>', '#include <project_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a*=smoothstep(4.6,.6,length(vW.xz));'); }; return new THREE.LineSegments(g, m); };
    this.grid.add(lines(0.1, 0xffffff, 0.05, 1), lines(1, 0xffffff, 0.2, 0)); this.grid.position.y = 0.0005; this.scene.add(this.grid);
    this.bg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { a: { value: new THREE.Color() }, b: { value: new THREE.Color() } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,1.,1.);}', fragmentShader: 'varying vec2 v;uniform vec3 a,b;float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}void main(){float d=length((v-vec2(.5,.58))*vec2(1.1,1.));vec3 c=mix(a,b,smoothstep(.05,.85,d))+(h(gl_FragCoord.xy)-.5)/255.;gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}' })); this.bg.frustumCulled = false; this.bg.renderOrder = -1000; this.scene.add(this.bg);
    this.skelLines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffb547, depthTest: false, transparent: true })); this.skelLines.renderOrder = 998; this.skelLines.frustumCulled = false; this.scene.add(this.skelLines);
    this.jointPts = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true }), 256); this.jointPts.renderOrder = 999; this.jointPts.frustumCulled = false; this.scene.add(this.jointPts); this.scene.add(this.socketG);
  }
  private envMap(id: string) {
    let t = this.envs.get(id); if (t) return t; const e = ENVIRONMENTS[id], s = new THREE.Scene();
    s.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { a: { value: new THREE.Color(e.sky) }, h: { value: new THREE.Color(e.horizon) }, g: { value: new THREE.Color(e.ground) } }, vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 d;uniform vec3 a,h,g;void main(){float y=normalize(d).y;vec3 c=y>0.?mix(h,a,smoothstep(0.,.55,y)):mix(h,g,smoothstep(0.,-.18,y));gl_FragColor=vec4(c,1.);}' })));
    for (const [x, y, z, sz, i, c] of e.soft) { const m = new THREE.Mesh(new THREE.PlaneGeometry(sz, sz * 1.5), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 1, 0); s.add(m); }
    t = this.pmrem.fromScene(s, 0.03).texture; this.envs.set(id, t); return t;
  }
  applyOptions(o: ViewOptions) {
    const reshade = o.shading !== this.opts.shading || o.wireOverlay !== this.opts.wireOverlay; this.opts = { ...o }; const clay = o.shading === 'clay', e = clay ? { ...ENVIRONMENTS[CLAY_LIGHT.env], ...CLAY_LIGHT } : ENVIRONMENTS[o.env];
    this.scene.environment = this.envMap(clay ? CLAY_LIGHT.env : o.env); this.scene.environmentIntensity = o.envIntensity * e.fill; const a = (o.keyAngle * Math.PI) / 180; this.key.position.set(Math.sin(a) * 3.6, 4.1, Math.cos(a) * 3.6); this.key.color.set(e.key); this.key.intensity = e.keyI * o.keyIntensity; this.rim.position.set(-Math.sin(a) * 3, 2.6, -Math.cos(a) * 3.4); this.rim.color.set(e.sky).lerp(new THREE.Color('#ffffff'), 0.45); this.rim.intensity = 1.5 * o.keyIntensity;
    this.renderer.toneMappingExposure = o.exposure; this.key.castShadow = o.shadows; this.floor.visible = o.shadows; this.grid.visible = o.grid; const bm = (this.bg.material as THREE.ShaderMaterial).uniforms; bm.a.value.set(e.bgTop); bm.b.value.set(e.bgBot); this.bg.visible = o.background; this.skelLines.visible = o.skeleton; this.jointPts.visible = o.joints; this.socketG.visible = o.sockets; this.controls.autoRotate = o.autoRotate; this.controls.autoRotateSpeed = 1.6;
    if ((this.controls.object === this.orthoCam) !== o.ortho) { const c = o.ortho ? this.orthoCam : this.persp, from = this.controls.object; c.position.copy(from.position); this.controls.object = c as any; this.resize(true); } if (reshade) this.remat(); this.updateSkeletonVis(); if (this.yard) { this.grid.visible = this.floor.visible = false; this.controls.autoRotate = false; this.scene.fog = new THREE.Fog(new THREE.Color(e.bgTop).lerp(new THREE.Color(e.bgBot), 0.5), 14, 46); } this.invalidate();
  }
  get camera(): THREE.Camera { return this.opts.ortho && !this.yard ? this.orthoCam : this.persp; }
  resize(force = false) {
    const w = this.canvas.clientWidth || this.canvas.width, h = this.canvas.clientHeight || this.canvas.height; const s = this.renderer.getSize(new THREE.Vector2()); if (!force && s.x === w && s.y === h) return; if (!w || !h) return;
    this.renderer.setSize(w, h, false); this.persp.aspect = w / h; this.persp.updateProjectionMatrix(); const d = this.persp.position.distanceTo(this.controls.target), hh = Math.tan((this.persp.fov * Math.PI) / 360) * (this.opts.ortho ? 4.3 : d); this.orthoCam.left = -hh * w / h; this.orthoCam.right = hh * w / h; this.orthoCam.top = hh; this.orthoCam.bottom = -hh; this.orthoCam.updateProjectionMatrix(); this.invalidate();
  }
  view(name: string) {
    const h = this.body?.height ?? 1.75, t = new THREE.Vector3(0, h * 0.52, 0), d = h * 2.45, dirs: Record<string, [number, number, number]> = { front: [0, 0, 1], back: [0, 0, -1], left: [1, 0, 0], right: [-1, 0, 0], top: [0, 1, 0.0001], three: [0.42, 0.13, 0.9], face: [0.16, 0.0, 1], bust: [0.62, 0.06, 0.8], hands: [0.6, 0, 0.8], feet: [0.6, 0.35, 0.8] };
    let dist = d; const bp = (n: string) => new THREE.Vector3().setFromMatrixPosition(this.bones[this.body!.boneIndex[n]].matrixWorld);
    if (this.body && name === 'face') { t.copy(bp('eye_l')).add(bp('eye_r')).multiplyScalar(0.5); t.y -= 0.015; t.z -= 0.06; dist = h * 0.52 * this.body.headScale; } if (this.body && name === 'bust') { t.copy(bp('neck_01')); t.y += h * 0.035; dist = h * 0.95; } if (this.body && name === 'hands') { t.copy(bp('hand_l_socket')); dist = 0.75; } if (this.body && name === 'feet') { t.set(0, 0.12, 0.03); dist = 1.1; }
    this.camAnim = { p0: this.controls.object.position.clone(), p1: t.clone().add(new THREE.Vector3(...dirs[name]).normalize().multiplyScalar(dist)), t0: this.controls.target.clone(), t1: t, k: 0 }; this.orthoCam.zoom = name === 'face' ? 4 : name === 'bust' ? 2.4 : name === 'hands' || name === 'feet' ? 3 : 1; this.orthoCam.updateProjectionMatrix(); this.invalidate();
  }
  snapView(name: string) { this.view(name); this.controls.object.position.copy(this.camAnim!.p1); this.controls.target.copy(this.camAnim!.t1); this.camAnim = null; this.controls.update(); this.invalidate(); }
  invalidate() { this.dirty = 2; }

  // ---- props -----------------------------------------------------------------------------------
  /** chairs, doors and balls of the running clip */
  rack: Rack | null = null; private racks = new Set<Rack>();
  makeRack(nodes: PropNode[]) { const r = new Rack(nodes, toGeometry, (p, o) => this.material(p, o), () => this.racks.delete(r)); this.racks.add(r); this.scene.add(r.group); return r; }
  setProps(nodes: PropNode[] | null) { this.rack?.dispose(); this.rack = nodes ? this.makeRack(nodes) : null; if (this.rack) { this.rack.group.position.copy(this.root.position); this.rack.group.rotation.copy(this.root.rotation); } this.invalidate(); }
  boneAt = (name: string) => this.bones[this.body!.boneIndex[name]].matrixWorld;
  /** a model from outside that the figure sits in; `see` = how solid it is drawn, 0.25 shows who is inside */
  vehicle: THREE.Object3D | null = null;
  setVehicle(o: THREE.Object3D | null, see = 1) { if (this.vehicle && this.vehicle !== o) this.scene.remove(this.vehicle); this.vehicle = o; if (o) { if (o.parent !== this.scene) this.scene.add(o); o.traverse(x => { const m = x as THREE.Mesh; if (!m.isMesh) return; m.castShadow = m.receiveShadow = see === 1; for (const y of [m.material].flat()) { const was = (y.userData.was ??= { t: y.transparent, o: y.opacity, d: y.depthWrite }); y.transparent = was.t || see < 1; y.opacity = was.o * see; y.depthWrite = was.d && see === 1; y.needsUpdate = true; } }); } this.invalidate(); }
  /** the partner in an animation for two. Has textures of its own: the baker keeps one skin and one pair of eyes at a time */
  guest: Guest | null = null; private guestBaker?: Baker;
  setGuest(b: BodyState | null, parts: Part[] = [], r?: Recipe) { this.guest?.dispose(); this.guest = null; if (b && r) { this.guest = new Guest(b, parts, r, toGeometry, (p, o) => this.asGuest(b, r, () => this.material(p, o))); this.scene.add(this.guest.group); } this.invalidate(); }
  private asGuest<T>(b: BodyState, r: Recipe, fn: () => T): T { const was = { body: this.body, recipe: this.recipe, baker: this.baker }; if (!this.guestBaker) { this.guestBaker = new Baker(this.renderer); this.guestBaker.skinScale = this.baker.skinScale; this.guestBaker.tileSize = this.baker.tileSize; this.guestBaker.onImage = this.baker.onImage; } Object.assign(this, { body: b, recipe: r, baker: this.guestBaker }); try { return fn(); } finally { Object.assign(this, was); } }
  moveProps(t: number) { if (this.rack && this.body) this.rack.move(t, this.boneAt); }
  /** keep the character in sight */
  private uncover(r: Rack) { if (!this.body) return; r.clear(this.camera.position, ['head', 'spine_03', 'pelvis'].map(b => new THREE.Vector3().setFromMatrixPosition(this.boneAt(b)))); }

  // ---- playground ----------------------------------------------------------------------------
  enterYard(y: Yard) { this.yard = y; this.scene.add(y.group); this.controls.enabled = false; this.camAnim = null; this.applyOptions(this.opts); this.shadowBox(6.5, 26); this.lens(50); }
  leaveYard() { this.yard?.dispose(); this.yard = null; this.root.position.set(0, 0, 0); this.root.rotation.set(0, 0, 0); this.root.updateMatrixWorld(true); this.scene.fog = null; this.key.target.position.set(0, 0.9, 0); this.shadowBox(1.6, 12); this.controls.enabled = true; this.lens(32); this.applyOptions(this.opts); this.snapView('three'); }
  private lens(fov: number) { this.persp.fov = fov; this.persp.updateProjectionMatrix(); }
  private shadowBox(r: number, far: number) { const c = this.key.shadow.camera; c.left = c.bottom = -r; c.right = c.top = r; c.far = far; c.updateProjectionMatrix(); this.key.shadow.normalBias = r > 2 ? 0.03 : 0.012; }
  /** put the character somewhere in the level; the light and its shadow window travel along */
  place(p: THREE.Vector3, yaw: number) { this.root.position.copy(p); this.root.rotation.set(0, yaw, 0); const a = (this.opts.keyAngle * Math.PI) / 180, g = 0.25, t = this.key.target.position.set(Math.round(p.x / g) * g, Math.round(p.y / g) * g + 0.9, Math.round(p.z / g) * g); this.key.position.set(t.x + Math.sin(a) * 8, t.y + 11, t.z + Math.cos(a) * 8); this.rim.position.set(t.x - Math.sin(a) * 3, t.y + 1.7, t.z - Math.cos(a) * 3.4); this.rim.target.position.copy(t); this.rim.target.updateMatrixWorld(); this.key.target.updateMatrixWorld(); }
  look(from: THREE.Vector3, at: THREE.Vector3) { this.persp.position.copy(from); this.persp.lookAt(at); this.persp.updateMatrixWorld(true); this.controls.target.copy(at); this.invalidate(); }
  /** run something that expects the character alone at the origin, such as a portrait, while the playground is open */
  aside<T>(fn: () => T): T { const y = this.yard; if (!y) return fn(); const p = this.root.position.clone(), r = this.root.rotation.y, f = this.scene.fog; y.group.visible = false; this.lens(32); this.scene.fog = null; this.root.position.set(0, 0, 0); this.root.rotation.y = 0; this.root.updateMatrixWorld(true); try { return fn(); } finally { y.group.visible = true; this.lens(50); this.scene.fog = f; this.root.position.copy(p); this.root.rotation.y = r; this.root.updateMatrixWorld(true); } }

  // ---- character ---------------------------------------------------------------------------
  setCharacter(b: BodyState, parts: Part[], r: Recipe) { this.aside(() => this.bindCharacter(b, parts, r)); }
  /** somebody is about to paint, so the model gets its paint texture even while it is empty */ easel = false;
  private art?: Painter; private coat: { canvas: Canvas; rt: THREE.WebGLRenderTarget; ids: Set<string> } | null = null;
  /** gives the model a texture for paint. Returns the parts as they have to be drawn: seams cut, so no two spots share a place in it */
  private prime(b: BodyState, parts: Part[], r: Recipe): { parts: Part[]; uv: Map<string, Float32Array> } {
    this.coat?.canvas.rt.dispose(); this.coat?.rt.dispose(); this.coat = null; if (!this.easel && !painted(r)) return { parts, uv: new Map() };
    const cut = parts.map(p => (takesPaint(p) ? unfold(p) : p)), some = cut.filter(takesPaint), side = 2048, uvs = spread(some, side), art = (this.art ??= new Painter(this.renderer)); art.onImage = () => this.repaint(this.recipe!); const canvas = art.lay(some, uvs, b, side, 3);
    this.coat = { canvas, rt: art.draw(canvas, r), ids: new Set(some.map(p => p.id)) }; return { parts: cut, uv: new Map(some.map((p, i) => [p.id, uvs[i]])) };
  }
  /** only the paint has changed; false: there is no texture for it yet. `live`: strokes still being drawn */
  repaint(r: Recipe, live?: { layer: string; strokes: Stroke[] }): boolean { this.recipe = r; if (!this.coat) return !painted(r); this.art!.draw(this.coat.canvas, r, this.coat.rt, live); this.invalidate(); return true; }
  private bindCharacter(b: BodyState, whole: Part[], r: Recipe) {
    this.body = b; this.recipe = r; const { parts, uv } = this.prime(b, whole, r);
    if (this.bones.length !== b.bones.length || b.bones.some((x, i) => x.name !== this.bones[i].name)) { this.bones.forEach(x => x.removeFromParent()); this.bones = b.bones.map(x => { const o = new THREE.Bone(); o.name = x.name; return o; }); b.bones.forEach((x, i) => (x.parent < 0 ? this.root : this.bones[x.parent]).add(this.bones[i])); this.meshes.forEach(m => { m.removeFromParent(); m.geometry.dispose(); }); this.meshes.clear(); }
    this.toBind(); this.root.updateMatrixWorld(true);
    const inv = this.bones.map(x => x.matrixWorld.clone().invert()); this.skeleton = new THREE.Skeleton(this.bones, inv);
    const seen = new Set<string>();
    for (const p of parts) { seen.add(p.id); let m = this.meshes.get(p.id); const g = toGeometry(p), at = uv.get(p.id); if (at) g.setAttribute('coatUv', new THREE.BufferAttribute(at, 2));
      if (!m) { m = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial()); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.name = p.id; this.root.add(m); this.meshes.set(p.id, m); } else { m.geometry.dispose(); m.geometry = g; }
      m.userData.part = p; m.bind(this.skeleton, new THREE.Matrix4()); m.material = this.material(p, m.material as THREE.Material); m.castShadow = p.material.kind !== 'lash'; }
    for (const [id, m] of this.meshes) if (!seen.has(id)) { m.removeFromParent(); m.geometry.dispose(); this.meshes.delete(id); }
    this.updateSkeletonVis(); this.invalidate();
  }
  /** scroll the ground under a character that walks in place */
  /** the ground slides under a walking character; its lines get stronger then, or walking reads as marching on the spot */
  setTravel(x: number, z: number, moving = false) { this.grid.position.set(-(x % 1), 0.0005, -(z % 1)); this.grid.children.forEach((l, i) => (((l as THREE.LineSegments).material as THREE.LineBasicMaterial).opacity = moving ? [0.1, 0.6][i] : [0.05, 0.2][i])); }
  toBind() { const b = this.body!; b.bones.forEach((x, i) => { const o = this.bones[i]; o.position.copy(x.parent < 0 ? x.bindPos : x.offset); o.quaternion.copy(x.parent < 0 ? x.bindRot : b.bones[x.parent].bindRot.clone().invert().multiply(x.bindRot)); }); }
  /** local rotations + pelvis/root position from the animation sampler */
  setPose(rot: THREE.Quaternion[], root: THREE.Vector3, pelvis: THREE.Vector3) { for (let i = 0; i < rot.length; i++) this.bones[i].quaternion.copy(rot[i]); this.bones[0].position.copy(root); this.bones[1].position.copy(pelvis); this.root.updateMatrixWorld(true); this.updateSkeletonVis(); this.invalidate(); }
  private updateSkeletonVis() {
    if (!this.body) return; const P = this.bones.map(b => new THREE.Vector3().setFromMatrixPosition(b.matrixWorld));
    if (this.opts.skeleton) { const v: number[] = []; this.body.bones.forEach((b, i) => { if (b.parent > 0 && !b.socket) v.push(...P[b.parent].toArray(), ...P[i].toArray()); }); this.skelLines.geometry.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); }
    if (this.opts.joints) { const m = new THREE.Matrix4(); let c = 0; this.body.bones.forEach((b, i) => { if (b.socket) return; const s = /_0[123]_|eye|jaw/.test(b.name) ? 0.0035 : 0.0085; m.makeScale(s, s, s).setPosition(P[i]); this.jointPts.setMatrixAt(c++, m); }); this.jointPts.count = c; this.jointPts.instanceMatrix.needsUpdate = true; }
    if (this.opts.sockets) { let k = 0; this.body.bones.forEach((b, i) => { if (!b.socket) return; let a = this.socketG.children[k++] as THREE.AxesHelper; if (!a) { a = new THREE.AxesHelper(0.07); (a.material as THREE.Material).depthTest = false; a.renderOrder = 1000; this.socketG.add(a); } a.position.copy(P[i]); a.quaternion.setFromRotationMatrix(new THREE.Matrix4().extractRotation(this.bones[i].matrixWorld)); }); }
  }
  private remat() { this.meshes.forEach(m => (m.material = this.material(m.userData.part, m.material as THREE.Material))); this.racks.forEach(r => r.repaint()); this.guest?.repaint(); }
  private material(p: Part, old: THREE.Material): THREE.Material {
    const r = this.recipe!, sh = this.opts.shading; old.dispose();
    if (sh === 'normals') return new THREE.MeshNormalMaterial({ side: p.material.doubleSided ? 2 : 0 });
    if (sh === 'wire') return new THREE.MeshBasicMaterial({ color: p.kind === 'body' ? 0xe8c9a8 : p.kind === 'garment' ? 0x9fc4ff : 0xd8d8d8, wireframe: true });
    if (sh === 'clay') return this.clay(p, r);
    if (sh === 'solid') return new THREE.MeshStandardMaterial({ color: p.kind === 'body' ? 0xb9b4ae : 0x9a9ea6, roughness: 0.75, side: p.material.doubleSided ? 2 : 0 });
    const m = this.pbr(p, r); if (this.coat?.ids.has(p.id) && this.coat.canvas.body === this.body) wear(m, this.coat.rt);
    if (this.highlight && this.highlight === p.uid) { m.emissive = new THREE.Color(0xffb547); m.emissiveIntensity = 0.12; m.emissiveMap = null; }
    return m;
  }
  /** one matte clay for everything: no colours, textures or shine, so only the form is left to judge. Creases are darkened and ridges lightened a little. */
  private clay(p: Part, r: Recipe): THREE.Material {
    const m = new THREE.MeshStandardMaterial({ color: 0xb7a797, roughness: 0.92, metalness: 0, envMapIntensity: 0.8, side: p.material.doubleSided ? 2 : 0 }), cut = !!p.material.alpha, see = p.material.kind === 'glass' || !!MATERIALS[p.material.mat?.type ?? '']?.alpha;
    if (p.material.kind === 'lash') { m.visible = false; return m; }
    if (cut) { const t = this.pbr(p, r); m.map = t.map; m.alphaTest = 0.42; m.side = 2; t.dispose(); } if (see) { m.transparent = true; m.opacity = 0.35; m.depthWrite = false; }
    m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', cut ? '#ifdef USE_MAP\ndiffuseColor.a*=texture2D(map,vMapUv).a;\n#endif' : '').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nfloat bend=(dFdx(normal.x)+dFdy(normal.y))/max(length(fwidth(vViewPosition.xy)),1e-6);\ndiffuseColor.rgb*=1.+clamp(bend*.006,-.32,.16);'); }; m.customProgramCacheKey = () => 'clay' + cut; return m;
  }
  pbr(p: Part, r: Recipe): THREE.MeshStandardMaterial {
    const side = p.material.doubleSided ? THREE.DoubleSide : THREE.FrontSide, k = p.material.kind, tex = (t: { map: THREE.Texture; normalMap: THREE.Texture; ormMap: THREE.Texture }) => ({ map: t.map, normalMap: t.normalMap, roughnessMap: t.ormMap, metalnessMap: t.ormMap, aoMap: t.ormMap, roughness: 1, metalness: 1 });
    if (k === 'skin') { const t = this.baker.skin(this.body!.human as Human, r, r.style === 'realistic' ? r.mesh.textureSize : 1024); return new THREE.MeshPhysicalMaterial({ ...tex(t), normalScale: new THREE.Vector2(1, 1), sheen: 0.35, sheenRoughness: 0.55, sheenColor: new THREE.Color(r.skin.type === 'human' ? '#c2563c' : r.skin.tone).multiplyScalar(0.5), specularIntensity: 0.75, side }); }
    if (k === 'eye') { const t = this.baker.eye(r); return new THREE.MeshPhysicalMaterial({ map: t.map, roughness: 0.16, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03, emissive: new THREE.Color(r.eyes.color), emissiveIntensity: r.eyes.glow * 1.2, emissiveMap: t.map }); }
    if (k === 'teeth') return new THREE.MeshStandardMaterial({ color: p.id === 'tongue' ? '#8a3b3b' : r.skin.type === 'rotten' || r.skin.type === 'green' ? '#a08f5c' : '#d9d0c0', roughness: 0.35 });
    if (k === 'lash') { const t = this.baker.hair('lash', '#120c08', '#120c08', 1); return new THREE.MeshStandardMaterial({ map: t.map, roughness: 0.8, transparent: true, alphaTest: 0.05, side: 2, depthWrite: false }); }
    if (k === 'hair') { const c = p.material.mat!, solid = !p.material.alpha, t = this.baker.hair(p.id, c.color, c.color2 ?? c.color, solid ? 2 : 0, 0.8 + 0.6 * r.hair.density); return new THREE.MeshPhysicalMaterial({ ...tex(t), metalness: 0, metalnessMap: null, alphaTest: solid ? 0 : 0.42, alphaToCoverage: !solid, side: solid ? side : 2, sheen: 0.25, sheenColor: new THREE.Color(c.color2 ?? c.color), sheenRoughness: 0.4, specularIntensity: solid ? 0.6 : 0.4 }); }
    const c = p.material.mat!, d = MATERIALS[c.type] ?? MATERIALS.cotton, t = this.baker.surface(c), m = new THREE.MeshPhysicalMaterial({ ...tex(t), side });
    const rep = 1 / (d.tile * (c.scale ?? 1)), set = (x: THREE.Texture) => { const y = x.clone(); y.repeat.set(rep, rep); y.needsUpdate = false; return y; };
    // clones share the GPU texture; three keys the upload on the source, which render targets satisfy through __webglTexture
    void set; scaleUv(p, rep); if (c.map) { m.map = this.baker.image(c.map, true); m.color.set('#ffffff'); if (p.material.alpha) { m.alphaTest = 0.42; m.alphaToCoverage = true; } } if (c.normalMap) m.normalMap = this.baker.image(c.normalMap, false);
    if (d.sheen) { m.sheen = d.sheen; m.sheenRoughness = 0.4; m.sheenColor = new THREE.Color(c.color).lerp(new THREE.Color('#ffffff'), 0.25); } if (d.alpha) { m.transparent = true; m.opacity = d.alpha; m.metalnessMap = null; m.metalness = 0.1; m.roughnessMap = null; m.roughness = c.rough ?? 0.06; m.envMapIntensity = 1.6; }
    const em = c.emissive ?? (c.type === 'glow' ? 1 : 0); if (em) { m.emissive = new THREE.Color(c.color); m.emissiveIntensity = em * 1.6; } return m;
    function scaleUv(part: Part, rp: number) { m.userData.uvRepeat = rp; void part; m.onBeforeCompile = s => { s.uniforms.uvRep = { value: rp }; s.vertexShader = 'uniform float uvRep;\n' + s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv*=uvRep;\n#endif\n#ifdef USE_NORMALMAP\nvNormalMapUv*=uvRep;\n#endif\n#ifdef USE_ROUGHNESSMAP\nvRoughnessMapUv*=uvRep;\n#endif\n#ifdef USE_METALNESSMAP\nvMetalnessMapUv*=uvRep;\n#endif\n#ifdef USE_AOMAP\nvAoMapUv*=uvRep;\n#endif'); }; m.customProgramCacheKey = () => 'uvrep'; }
  }
  setHighlight(uid: string | null) { if (uid === this.highlight) return; const prev = this.highlight; this.highlight = uid; this.meshes.forEach(m => { const u = (m.userData.part as Part).uid; if (u && (u === uid || u === prev)) m.material = this.material(m.userData.part, m.material as THREE.Material); }); this.invalidate(); }
  private ray = new THREE.Raycaster();
  /** metres from the top to the bottom of the picture, at that distance */ span(far: number) { const c = this.camera; return c instanceof THREE.OrthographicCamera ? (c.top - c.bottom) / c.zoom : 2 * far * Math.tan((this.persp.fov * Math.PI) / 360); }
  /** what lies under a point of the window */
  pointed(cx: number, cy: number): Pointed | null {
    const b = this.canvas.getBoundingClientRect(); this.ray.setFromCamera(new THREE.Vector2(((cx - b.left) / b.width) * 2 - 1, 1 - ((cy - b.top) / b.height) * 2), this.camera);
    const list = [...this.meshes.values()].filter(m => m.visible && (m.userData.part as Part).material.kind !== 'lash'); list.forEach(m => (m.boundingSphere = EVERYWHERE)); // three measures it only once, for the pose of that moment
    const h = this.ray.intersectObjects(list, false)[0]; if (!h?.face) return null; const p = h.object.userData.part as Part, w = h.barycoord ?? new THREE.Vector3(1, 0, 0), at = new THREE.Vector3(), sum = new Map<number, number>(), v = new THREE.Vector3();
    [h.face.a, h.face.b, h.face.c].forEach((i, k) => { const f = w.getComponent(k); at.addScaledVector(v.fromArray(p.position, i * 3), f); for (let j = 0; j < 4; j++) { const o = p.skinIndex[i * 4 + j]; sum.set(o, (sum.get(o) ?? 0) + p.skinWeight[i * 4 + j] * f); } });
    const P = p.position, a = v.fromArray(P, h.face.a * 3).clone(), normal = new THREE.Vector3().fromArray(P, h.face.b * 3).sub(a).cross(v.fromArray(P, h.face.c * 3).sub(a)).normalize(); return { part: p, at, normal, far: h.distance, bone: this.body!.bones[[...sum].sort((x, y) => y[1] - x[1])[0][0]].name };
  }
  private pick() {
    let d = [0, 0], wait = 0, last: PointerEvent | null = null; const c = this.canvas; c.addEventListener('pointerdown', e => (d = [e.clientX, e.clientY]));
    c.addEventListener('pointerup', e => { if (Math.hypot(e.clientX - d[0], e.clientY - d[1]) <= 4) this.onPick?.(this.pointed(e.clientX, e.clientY)); });
    // a figure has tens of thousands of triangles, so look at most every 60 ms
    c.addEventListener('pointermove', e => { if (!this.onHover || e.buttons) return; last = e; if (!wait) wait = window.setTimeout(() => { wait = 0; if (last) this.onHover?.(this.pointed(last.clientX, last.clientY), last.clientX - c.getBoundingClientRect().left, last.clientY - c.getBoundingClientRect().top); }, 60); }); c.addEventListener('pointerleave', () => { last = null; this.onHover?.(null, 0, 0); });
  }
  // ---- frame -------------------------------------------------------------------------------
  private loop = () => { if (!this.running) return; requestAnimationFrame(this.loop); const now = performance.now(), dt = Math.min(0.1, (now - this.last) / 1000); this.last = now; this.fps = this.fps * 0.93 + (1 / Math.max(dt, 1e-3)) * 0.07; this.onFrame?.(dt);
    if (this.camAnim) { const c = this.camAnim; c.k = Math.min(1, c.k + dt * 4); const e = 1 - (1 - c.k) ** 3; this.controls.object.position.lerpVectors(c.p0, c.p1, e); this.controls.target.lerpVectors(c.t0, c.t1, e); if (c.k >= 1) this.camAnim = null; this.dirty = 2; }
    if (!this.yard) this.controls.update(); this.resize(); if (this.opts.autoRotate) this.dirty = 2; if (this.dirty > 0) { this.dirty--; this.render(); } };
  render() { this.beforeRender?.(); if (this.rack) this.uncover(this.rack); this.renderer.info.reset(); this.renderer.render(this.scene, this.camera); if (this.opts.wireOverlay && this.opts.shading !== 'wire') { const ov = new THREE.MeshBasicMaterial({ color: 0x0a0a0a, wireframe: true, transparent: true, opacity: 0.35, polygonOffset: true, polygonOffsetFactor: -1 }); const saved = new Map<THREE.SkinnedMesh, THREE.Material | THREE.Material[]>(); this.meshes.forEach(m => { saved.set(m, m.material); m.material = ov; }); const vis = [this.bg.visible, this.floor.visible, this.grid.visible], yv = this.yard?.group.visible; this.bg.visible = this.floor.visible = this.grid.visible = false; if (this.yard) this.yard.group.visible = false; this.renderer.autoClear = false; this.renderer.render(this.scene, this.camera); this.renderer.autoClear = true; [this.bg.visible, this.floor.visible, this.grid.visible] = vis; if (this.yard) this.yard.group.visible = yv!; saved.forEach((v, m) => (m.material = v)); ov.dispose(); } }
  /** framed close-up of just the parts that pass the filter: library thumbnails and part inspection */
  capture(filter: (p: Part) => boolean, dir: [number, number, number], w: number, h: number, transparent = true, pad = 1.12): string {
    const box = new THREE.Box3(), v = new THREE.Vector3(), vis = new Map<THREE.Object3D, boolean>(), pts: THREE.Vector3[] = []; this.meshes.forEach(m => { const p = m.userData.part as Part, on = filter(p); vis.set(m, m.visible); m.visible = on; if (on) for (let i = 0; i < p.position.length; i += 9) { v.fromArray(p.position, i); box.expandByPoint(v); pts.push(v.clone()); } });
    if (!pts.length) { vis.forEach((a, m) => (m.visible = a)); return ''; } const c = box.getCenter(new THREE.Vector3()), keep = { pos: this.persp.position.clone(), q: this.persp.quaternion.clone(), ortho: this.opts.ortho, near: this.persp.near }, d = new THREE.Vector3(...dir).normalize(), R = box.getSize(v).length() / 2 + 0.01;
    this.opts.ortho = false; const asp = w / h, tan = Math.tan((this.persp.fov * Math.PI) / 360); this.persp.near = 0.01; let dist = R / tan; const look = () => { this.persp.position.copy(c).addScaledVector(d, dist); this.persp.lookAt(c); this.persp.updateMatrixWorld(true); }; look();
    for (let k = 0; k < 4; k++) { const lo = new THREE.Vector2(9, 9), hi = new THREE.Vector2(-9, -9), im = this.persp.matrixWorldInverse.copy(this.persp.matrixWorld).invert(); for (const p of pts) { const q = p.clone().applyMatrix4(im), x = q.x / -q.z / tan / asp, y = q.y / -q.z / tan; lo.min(new THREE.Vector2(x, y)); hi.max(new THREE.Vector2(x, y)); } const mid = lo.clone().add(hi).multiplyScalar(0.5), rx = new THREE.Vector3().setFromMatrixColumn(this.persp.matrixWorld, 0), ry = new THREE.Vector3().setFromMatrixColumn(this.persp.matrixWorld, 1); c.addScaledVector(rx, mid.x * tan * asp * dist).addScaledVector(ry, mid.y * tan * dist); dist *= Math.max(0.05, (Math.max(hi.x - lo.x, hi.y - lo.y) / 2) * pad); dist = Math.max(dist, R * 0.5 + 0.03); look(); }
    const others = [...(this.rack ? [this.rack.group] : []), ...(this.guest ? [this.guest.group] : []), this.floor, this.grid, this.skelLines, this.jointPts, this.socketG].map(o => [o, o.visible] as const); others.forEach(([o]) => (o.visible = false)); const u = this.screenshot(w, h, transparent); others.forEach(([o, a]) => (o.visible = a)); vis.forEach((a, m) => (m.visible = a)); this.persp.position.copy(keep.pos); this.persp.quaternion.copy(keep.q); this.persp.near = keep.near; this.opts.ortho = keep.ortho; this.persp.updateProjectionMatrix(); this.invalidate(); return u; }
  /** offscreen render of the current scene, straight RGBA PNG data URL */
  screenshot(w: number, h: number, transparent = false): string { const out = this.tools.filter(t => t.visible); out.forEach(t => (t.visible = false)); try { return this.shot(w, h, transparent); } finally { out.forEach(t => (t.visible = true)); } }
  private shot(w: number, h: number, transparent: boolean): string { const s = this.renderer.getSize(new THREE.Vector2()), pr = this.renderer.getPixelRatio(), a = this.persp.aspect, bg = this.bg.visible, gr = this.grid.visible; this.renderer.setPixelRatio(1); this.renderer.setSize(w, h, false); this.persp.aspect = w / h; this.persp.updateProjectionMatrix(); if (transparent) { this.bg.visible = false; this.grid.visible = false; this.renderer.setClearColor(0, 0); } this.render(); const u = this.canvas.toDataURL('image/png'); this.bg.visible = bg; this.grid.visible = gr; this.renderer.setPixelRatio(pr); this.renderer.setSize(s.x, s.y, false); this.persp.aspect = a; this.persp.updateProjectionMatrix(); this.invalidate(); return u; }
}
export function toGeometry(p: Part) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p.position, 3)); g.setAttribute('normal', new THREE.BufferAttribute(p.normal, 3)); g.setAttribute('uv', new THREE.BufferAttribute(p.uv, 2)); g.setAttribute('skinIndex', new THREE.BufferAttribute(p.skinIndex, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(p.skinWeight, 4)); g.setIndex(new THREE.BufferAttribute(p.index, 1)); return g;
}

/**
 * Dots on the body that can be dragged. Knows where they are and how the mouse moves them, not what that means: whoever listens gets
 * the way a dot was dragged (metres), the turn of a ring (world space) or the swing of a pole (degrees around the limb), always counted from
 * the start of the drag.
 */
import * as THREE from 'three';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import type { Viewport } from './viewport';

export interface Grip { id: string; at: THREE.Vector3; /** drawn in the accent colour */ changed: boolean; /** arrows, rings or neither while it is selected */ tool: 'both' | 'move' | 'turn' | null; /** drags freely in the plane of the picture */ free: boolean; /** elbows and knees: the limb, and which way its joint points */ pole?: { root: THREE.Vector3; end: THREE.Vector3; mid: THREE.Vector3; dir: THREE.Vector3 } }
export interface Drag { start(id: string): boolean; move(d: THREE.Vector3): void; turn(q: THREE.Quaternion): void; swing(deg: number): void; end(): void }
const REACH = 13; // pixels around a dot that still count as the dot
const V = () => new THREE.Vector3();

function paint(shape: 'dot' | 'pole', fill: string, ring: string) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!; x.beginPath(); if (shape === 'dot') x.arc(32, 32, 20, 0, 7); else { x.moveTo(32, 6); x.lineTo(58, 32); x.lineTo(32, 58); x.lineTo(6, 32); x.closePath(); }
  x.lineWidth = 11; x.strokeStyle = '#101114cc'; x.stroke(); x.fillStyle = fill; x.fill(); x.lineWidth = 5; x.strokeStyle = ring; x.stroke(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Handles {
  group = new THREE.Group(); selected: string | null = null; /** a drag is going on, or ended with this very click */ busy = false; onSelect?: (id: string) => void;
  private dots = new Map<string, THREE.Sprite>(); private grips: Grip[] = []; private line = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffb547, transparent: true, opacity: 0.75, depthTest: false }));
  private tex = new Map<string, THREE.Texture>(); /** arrows and rings; both sit on `at`, and only one of them listens at a time */ private arrows: TransformControls; private rings: TransformControls; private at = new THREE.Object3D(); private from = V(); private held: { id: string; plane: THREE.Plane; grab: THREE.Vector3; pole?: NonNullable<Grip['pole']>; swing: number } | null = null; private ray = new THREE.Raycaster();

  constructor(private vp: Viewport, private drag: Drag) {
    this.line.renderOrder = 1001; this.line.frustumCulled = false; const tool = (m: 'translate' | 'rotate') => { const t = new TransformControls(vp.camera, vp.canvas); t.setMode(m); t.setSpace('world'); t.enabled = false; this.group.add(t.getHelper()); return t; }; this.arrows = tool('translate'); this.rings = tool('rotate'); this.group.add(this.line, this.at); this.group.visible = false; vp.addTool(this.group);
    const c = vp.canvas, on = { capture: true }; c.addEventListener('pointerdown', this.down, on); c.addEventListener('pointermove', this.move, on); c.addEventListener('pointerup', this.up, on); c.addEventListener('pointercancel', this.up, on);
    for (const t of this.tools) {
      t.addEventListener('change', () => vp.invalidate());
      t.addEventListener('dragging-changed', e => { if (e.value) { this.busy = true; this.from.copy(this.at.position); this.at.quaternion.identity(); if (!drag.start(this.selected!)) return t.reset(); } else this.done(); });
      t.addEventListener('objectChange', () => { if (!this.busy) return; if (t === this.rings) drag.turn(this.at.quaternion.clone()); else drag.move(this.at.position.clone().sub(this.from)); });
    }
    this.arrows.addEventListener('axis-changed', () => this.share()); // where an arrow lies over a ring, the arrow is meant
  }
  private get tools() { return [this.arrows, this.rings]; }
  private get dragging() { return this.tools.some(t => t.dragging); }
  private share() { const on = !!this.rings.object && !this.arrows.axis; if (this.rings.dragging || this.rings.enabled === on) return; this.rings.enabled = on; if (!on) this.rings.axis = null; }
  private done() { this.drag.end(); this.held = null; setTimeout(() => { this.busy = false; this.vp.controls.enabled = !this.vp.yard; this.set(this.grips); }); }
  get shown() { return this.group.visible; }
  /** where everything is now; null hides the lot */
  set(l: Grip[] | null) {
    this.group.visible = !!l; this.grips = l ?? []; if (!l) { this.equip(null); this.vp.canvas.style.cursor = ''; this.vp.invalidate(); return; }
    const seg: number[] = [];
    for (const g of l) { let s = this.dots.get(g.id); if (!s) { s = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false, transparent: true })); s.renderOrder = 1002; this.dots.set(g.id, s); this.group.add(s); } const on = g.id === this.selected, k = `${g.pole ? 'pole' : 'dot'}|${g.changed ? '#ffb547' : g.pole ? '#8fd0c8' : '#e9e4da'}|${on ? '#ffffff' : '#2a2b30'}`; if (!this.tex.has(k)) this.tex.set(k, paint(...(k.split('|') as ['dot', string, string]))); if (s.material.map !== this.tex.get(k)) { s.material.map = this.tex.get(k)!; s.material.needsUpdate = true; } s.position.copy(g.at); s.userData.size = on ? 21 : 16; if (g.pole) seg.push(...g.pole.mid.toArray(), ...g.at.toArray()); }
    for (const [id, s] of this.dots) s.visible = l.some(g => g.id === id); this.line.geometry.dispose(); this.line.geometry = new THREE.BufferGeometry(); this.line.geometry.setAttribute('position', new THREE.Float32BufferAttribute(seg, 3));
    const g = l.find(x => x.id === this.selected); if (!this.dragging) { if (g?.tool && !this.held) { this.at.position.copy(g.at); this.at.quaternion.identity(); this.equip(g.tool); } else this.equip(null); }
    this.vp.invalidate();
  }
  /** puts arrows, rings or both on the selected dot. Together, the rings go around the arrows and leave out the two that turn freely */
  private equip(tool: Grip['tool']) {
    const both = tool === 'both'; this.arrows.setSize(both ? 0.5 : 0.62); this.rings.setSize(both ? 0.85 : 0.62); this.rings.showE = this.rings.showXYZE = !both;
    for (const [t, on] of [[this.arrows, both || tool === 'move'], [this.rings, both || tool === 'turn']] as const) { t.camera = this.vp.camera; if (on && !t.object) t.attach(this.at); if (!on && t.object) { t.detach(); t.axis = null; } if (t === this.arrows) t.enabled = on; } if (this.rings.object) this.share(); else this.rings.enabled = false;
  }
  /** the dots keep their size on the screen; called before every picture */
  fit() { if (this.group.visible) for (const s of this.dots.values()) s.scale.setScalar(this.unit(s.position) * s.userData.size); }
  /** metres that one pixel covers at a place */
  private unit(p: THREE.Vector3) { const h = this.vp.canvas.clientHeight || 1, c = this.vp.camera; if (c instanceof THREE.OrthographicCamera) return (c.top - c.bottom) / c.zoom / h; const k = c as THREE.PerspectiveCamera; return (2 * -p.clone().applyMatrix4(k.matrixWorldInverse).z * Math.tan((k.fov * Math.PI) / 360)) / h; }
  private pixel(p: THREE.Vector3) { const b = this.vp.canvas.getBoundingClientRect(), q = p.clone().project(this.vp.camera); return new THREE.Vector2(b.left + ((q.x + 1) / 2) * b.width, b.top + ((1 - q.y) / 2) * b.height); }
  private near(e: PointerEvent) { const m = new THREE.Vector2(e.clientX, e.clientY); return this.grips.map(g => ({ g, d: this.pixel(g.at).distanceTo(m) })).filter(x => x.d < REACH).sort((a, b) => a.d - b.d)[0]?.g; }
  /** the mouse, -1..1 across the picture */
  private spot(e: PointerEvent) { const b = this.vp.canvas.getBoundingClientRect(); return new THREE.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2); }
  /** arrows and rings only look for the mouse when it moves; they may have come up under one that rests */
  private feel(e: PointerEvent) { const { x, y } = this.spot(e); for (const t of this.tools) if (t.enabled) t.pointerHover({ x, y, button: e.button } as never); }
  private cast(e: PointerEvent, p: THREE.Plane) { this.ray.setFromCamera(this.spot(e), this.vp.camera); return this.ray.ray.intersectPlane(p, V()); }

  private down = (e: PointerEvent) => {
    if (!this.shown || e.button) return; this.feel(e); const g = this.near(e), other = g && g.id !== this.selected; if (this.tools.some(t => t.enabled && t.axis) && !other) { this.vp.controls.enabled = false; return; } if (!g) return;
    e.stopImmediatePropagation(); this.busy = true; this.vp.controls.enabled = false; this.vp.canvas.setPointerCapture(e.pointerId); if (g.id !== this.selected) { this.selected = g.id; this.onSelect?.(g.id); }
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(this.vp.camera.getWorldDirection(V()), g.at); this.held = { id: '', plane, grab: this.cast(e, plane) ?? g.at.clone(), pole: g.pole && { root: g.pole.root.clone(), end: g.pole.end.clone(), mid: g.at.clone(), dir: g.pole.dir }, swing: 0 };
    if ((g.free || g.pole) && this.drag.start(g.id)) this.held.id = g.id; this.set(this.grips);
  };
  private move = (e: PointerEvent) => {
    if (!this.shown) return; const h = this.held; if (!h) { if (!e.buttons) this.vp.canvas.style.cursor = this.near(e) ? 'grab' : ''; return; } e.stopImmediatePropagation(); if (!h.id) return;
    if (!h.pole) { const p = this.cast(e, h.plane); if (p) this.drag.move(p.sub(h.grab)); return; }
    // a pole runs on a circle around its limb: take the spot of the circle that is closest to the mouse, and rather one nearby than one on the far side
    const m = new THREE.Vector2(e.clientX, e.clientY), n = h.pole.end.clone().sub(h.pole.root).normalize(), foot = h.pole.root.clone().addScaledVector(n, h.pole.mid.clone().sub(h.pole.root).dot(n)), arm = h.pole.mid.clone().sub(foot), at = (a: number) => this.pixel(foot.clone().add(arm.clone().applyAxisAngle(n, (a * Math.PI) / 180))).distanceTo(m); let best = h.swing, cost = 1e9; for (let a = -178; a <= 180; a += 2) { const far = Math.abs(((a - h.swing + 540) % 360) - 180), c = at(a) + far * 0.35; if (c < cost) { cost = c; best = a; } } for (let a = best - 2, b = best; a <= b + 2; a += 0.25) { const c = at(a); if (c < at(best)) best = a; } h.swing = best; this.drag.swing(best);
  };
  private up = (e: PointerEvent) => { if (!this.held) { if (!this.dragging) this.vp.controls.enabled = !this.vp.yard; return; } e.stopImmediatePropagation(); this.vp.canvas.releasePointerCapture(e.pointerId); if (this.held.id) this.done(); else { this.held = null; this.vp.controls.enabled = true; setTimeout(() => { this.busy = false; this.set(this.grips); }); } };
}

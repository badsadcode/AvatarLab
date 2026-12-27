/** Painting on the stage: the mouse, the brush and the changes to the layers. The layers themselves: core/paint.ts, how they are drawn: view/painter.ts, the panel: panels/Paint.tsx. */
import { Vector3 } from 'three';
import { FINISHES, groupOf, layer, ONS, pin, surfaceOf, takesPaint, type PaintLayer, type Spread, type Stroke } from '../core/paint';
import type { Pointed } from '../view/viewport';
import { built, refit, vp } from './engine';
import { edit, get, recipe, set, toast, useApp } from './store';

export interface Brush { size: number; hard: number; color: string; erase: boolean; mirror: boolean; /** stay on the item the stroke starts on */ keep: boolean; /** the next click takes a colour from the model */ dropper: boolean }
export const setBrush = (b: Partial<Brush>) => set({ brush: { ...get().brush, ...b } });
const layers = () => recipe()?.paint ?? [];
/** the layer that is chosen, or the uppermost */
export const layerNow = (): PaintLayer | undefined => layers().find(l => l.id === get().coat) ?? layers().at(-1);
let n = 0; const id = () => Date.now().toString(36) + 's' + (n++).toString(36);

/** Finished strokes never change, so every undo step can share them instead of keeping a copy (see copy() in store.ts) */
const hold = (s: Stroke): Stroke => { Object.freeze(s.at); Object.freeze(s.bones); return Object.freeze(s); };
export function change(lid: string, label: string, fn: (l: PaintLayer) => void, key = '') { edit(label, r => { const l = r.paint?.find(x => x.id === lid); if (l) fn(l); }, key && lid + key); }
export function add(l: PaintLayer | PaintLayer[], label: string) { const all = Array.isArray(l) ? l : [l]; edit(label, r => { r.paint = [...(r.paint ?? []), ...all]; }); set({ coat: all.at(-1)!.id }); }
export const addLayer = (s: Spread) => add(layer(s, s === 'brush' ? { name: `Paint ${layers().filter(l => l.spread === 'brush').length + 1}` } : {}), 'Add paint layer');
export function addFinish(k: string) {
  const l = FINISHES[k].layers(), here = new Set<string>(['all', ...(built?.parts ?? []).filter(takesPaint).map(surfaceOf)]); add(l, FINISHES[k].label);
  if (!l.some(x => here.has(x.on))) toast(`${FINISHES[k].label} goes on ${[...new Set(l.map(x => ONS[x.on].toLowerCase()))].join(', ')}, and there is none here. Change “Goes on” to see it.`);
}
export const removeLayer = (lid: string) => edit('Remove paint layer', r => { r.paint = r.paint?.filter(l => l.id !== lid); if (!r.paint?.length) delete r.paint; });
export function duplicate(lid: string) { const l = layers().find(x => x.id === lid); if (!l) return; const c: PaintLayer = { ...l, id: id(), name: l.name + ' copy' }; edit('Duplicate paint layer', r => { const i = r.paint!.findIndex(x => x.id === lid); r.paint!.splice(i + 1, 0, c); }); set({ coat: c.id }); }
/** `d` = 1: one up, covering more */
export function shift(lid: string, d: 1 | -1) { const i = layers().findIndex(l => l.id === lid); if (i < 0 || !layers()[i + d]) return; edit('Move paint layer', r => { const p = r.paint!; [p[i], p[i + d]] = [p[i + d], p[i]]; }); }
export function sticker(image: string, name: string, color: string) { const l = layerNow(); if (l?.spread === 'sticker' && !l.strokes?.length) return change(l.id, 'Sticker', x => { x.image = image; x.name = name; x.color = color; }); add(layer('sticker', { name, image, color }), 'Sticker'); toast('Click the model where the sticker should go.'); }

// ---- the mouse
const other = (b: string) => b.replace(/_([lr])(?=_|$)/, (_, s) => (s === 'l' ? '_r' : '_l'));
let live: { layer: PaintLayer; strokes: Stroke[]; at: [number, number]; last: Vector3 | null } | null = null, queue: [number, number] | null = null, ring: HTMLDivElement | null = null, resume = false;
const armed = () => { const s = get(); return s.tab === 'paint' && !s.yard && !s.finding && !s.dialog; };
/** strokes sit on brush and sticker layers; on the others the mouse turns the view as always */
const hand = () => { const l = layerNow(); return armed() && l && !l.hidden && (l.spread === 'brush' || (l.spread === 'sticker' && l.image)) ? l : null; };

function put(h: Pointed) {
  const b = built!.body; if (!live || !takesPaint(h.part) || (live.strokes[0].only && groupOf(h.part) !== live.strokes[0].only)) return; const [s, m] = live.strokes, gap = s.r * b.height * 0.22; if (live.last && live.last.distanceTo(h.at) < gap) return; live.last = h.at.clone();
  if (live.layer.spread === 'sticker') { s.at.length = 0; s.bones.length = 0; } pin(s, b, h.bone, h.at, h.normal);
  if (m) { const bone = other(h.bone), flip = (v: Vector3) => new Vector3(-v.x, v.y, v.z); pin(m, b, bone in b.boneIndex ? bone : h.bone, flip(h.at), flip(h.normal)); }
}
function follow() {
  if (!live || !queue) return; const [x, y] = queue, [x0, y0] = live.at, steps = live.layer.spread === 'sticker' ? 1 : Math.min(8, Math.max(1, Math.ceil(Math.hypot(x - x0, y - y0) / Math.max(4, width() * 0.35)))); queue = null;
  // a fast hand skips over places, so look at some in between as well
  for (let i = 1; i <= steps; i++) { const h = vp.pointed(x0 + ((x - x0) * i) / steps, y0 + ((y - y0) * i) / steps); if (h) put(h); } live.at = [x, y]; vp.repaint(recipe(), { layer: live.layer.id, strokes: live.strokes });
}
let far = 4; /** the brush on the screen, in pixels */ const width = () => { const l = hand(), r = (l?.spread === 'sticker' ? l.strokes?.[0]?.r ?? 0.05 : get().brush.size) * (built?.body.height ?? 1.8); return (2 * r * vp.canvas.clientHeight) / vp.span(far); };
function circle(e: PointerEvent | null) {
  if (!ring) { ring = document.createElement('div'); ring.className = 'brushring'; vp.canvas.parentElement!.append(ring); } const on = !!e && !!hand() && !get().brush.dropper; ring.hidden = !on; vp.canvas.style.cursor = armed() && get().brush.dropper ? 'crosshair' : ''; if (!on) return;
  const w = Math.max(5, width()), b = vp.canvas.getBoundingClientRect(); ring.style.width = ring.style.height = w + 'px'; ring.style.transform = `translate(${e!.clientX - b.left - w / 2}px,${e!.clientY - b.top - w / 2}px)`; ring.classList.toggle('erase', get().brush.erase && hand()!.spread === 'brush');
}
const down = (e: PointerEvent) => {
  if (e.button || e.altKey || !armed()) return; const h = vp.pointed(e.clientX, e.clientY), l = hand(), b = get().brush; if (!h) return;
  if (b.dropper) { e.stopImmediatePropagation(); const c = h.part.material.mat?.color ?? (h.part.material.kind === 'skin' ? recipe().skin.tone : null); if (c) { if (l?.spread === 'brush' || !layerNow()) setBrush({ color: c, dropper: false }); else { change(layerNow()!.id, 'Colour', x => { x.color = c; }); setBrush({ dropper: false }); } } return; }
  if (!l || !takesPaint(h.part)) return; e.stopImmediatePropagation(); vp.controls.enabled = false; vp.canvas.setPointerCapture(e.pointerId); far = h.far; const stick = l.spread === 'sticker', old = stick ? l.strokes?.[0] : undefined;
  const one = (): Stroke => ({ id: id(), bones: [], at: [], r: stick ? old?.r ?? 0.05 : b.size, hard: b.hard, color: b.color, ...(b.erase && !stick ? { erase: true } : {}), ...(b.keep ? { only: groupOf(h.part) } : {}) });
  live = { layer: l, strokes: b.mirror && !stick ? [one(), one()] : [one()], at: [e.clientX, e.clientY], last: null }; put(h); if (stick) vp.repaint({ ...recipe(), paint: layers().map(x => (x.id === l.id ? { ...x, strokes: [] } : x)) }, { layer: l.id, strokes: live.strokes }); else { queue = live.at; follow(); }
};
const move = (e: PointerEvent) => { circle(e); if (!live) return; e.stopImmediatePropagation(); if (!queue) requestAnimationFrame(follow); queue = [e.clientX, e.clientY]; };
const up = (e: PointerEvent) => {
  if (!live) return; e.stopImmediatePropagation(); if (e.type === 'pointerup') { queue = [e.clientX, e.clientY]; follow(); } const { layer: l, strokes } = live, done = strokes.filter(s => s.at.length).map(hold); live = null; queue = null; vp.controls.enabled = true;
  if (e.type === 'pointerup' && done.length) change(l.id, l.spread === 'sticker' ? 'Place sticker' : done[0].erase ? 'Erase paint' : 'Paint', x => { x.strokes = l.spread === 'sticker' ? done : [...(x.strokes ?? []), ...done]; }); else vp.repaint(recipe());
};
/** size of a placed sticker; its stroke is replaced, never changed */
export const resize = (lid: string, r: number) => change(lid, 'Sticker size', l => { l.strokes = l.strokes?.map(s => hold({ ...s, r })); }, 'size');

export function watch() {
  const c = vp.canvas, on = { capture: true }; c.addEventListener('pointerdown', down, on); c.addEventListener('pointermove', move, on); c.addEventListener('pointerup', up, on); c.addEventListener('pointercancel', up, on); c.addEventListener('pointerleave', () => circle(null));
  // the model stands still while somebody paints on it, and goes on afterwards
  const enter = (yes: boolean) => { vp.easel = yes; if (yes) { resume = get().playing; if (resume) set({ playing: false }); refit(); } else { if (resume) set({ playing: true }); resume = false; circle(null); setBrush({ dropper: false }); } };
  useApp.subscribe((s, o) => { if (s.tab !== o.tab && (s.tab === 'paint' || o.tab === 'paint')) enter(s.tab === 'paint'); if (s.brush !== o.brush && ring) ring.hidden = true; }); if (get().tab === 'paint') enter(true);
}

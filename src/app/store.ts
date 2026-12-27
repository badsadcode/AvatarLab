/** Application state. The document (cast + active) is immutable; undo is a stack of old documents. */
import { create } from 'zustand';
import type { MatInst, Recipe } from '../core/types';
import type { Brush } from './painting';
import type { Section } from '../core/archetypes';
import type { Stats } from '../export/validate';
import type { Beat, Handle, Layer, Own } from '../core/tweak';
import type { Found, Spot } from './find';
import { EMPTY_GARAGE, type Garage } from './garage';
import { DEFAULT_VIEW, type ViewOptions } from '../view/viewport';

export interface Member { id: string; recipe: Recipe; thumb?: string }
/** an animation somebody is changing, see tweaking.ts; `key` ties it to its saved version */
export interface Draft { key: string; name: string; from: string; layers: Layer[]; beats?: Beat[]; tempo?: number }
export interface Doc { cast: Member[]; active: string; draft?: Draft | null }
export interface Preset { id: string; name: string; recipe: Recipe; thumb: string }
export type Tab = 'library' | 'body' | 'face' | 'skin' | 'hair' | 'outfit' | 'gear' | 'paint' | 'animate' | 'tweak';
export interface Toast { id: number; text: string; kind: 'info' | 'error'; action?: { label: string; run: () => void } }
interface State {
  doc: Doc; past: { doc: Doc; label: string }[]; future: { doc: Doc; label: string }[]; dirty: boolean; path: string | null; projectName: string;
  tab: Tab; selected: string | null; locks: Section[]; presets: Preset[];
  clip: string; playing: boolean; time: number; speed: number; loop: boolean; autoStow: boolean; props: boolean; exportClips: string[]; /** vehicles from outside, for this session only */ garage: Garage; /** the other one in animations for two: id of somebody in the cast, 'double', or null = whoever comes first */ partner: string | null;
  /** Paint: the chosen layer, the brush */ coat: string | null; brush: Brush; /** a material to paste elsewhere */ swatch: MatInst | null;
  view: ViewOptions; stats: (Stats & { /** what the game draws one by one: as one mesh, and with every item apart */ draws: number; apart: number }) | null; /** point and find: waiting for a click; what was clicked; the place now shown, `n` counts visits */ finding: boolean; found: Found | null; spot: (Spot & { n: number }) | null; dialog: null | 'export' | 'crowd' | 'import' | 'keys'; toasts: Toast[]; ready: boolean;
  /** the person's own animations */ owns: Own[]; /** Tweak: the layer changes go to, the chosen handle, arrows or rings, the original as a ghost, the original instead */ layer: string; /** the chosen change of timing */ beat: string | null; handle: Handle | null; mode: 'both' | 'move' | 'turn'; ghost: boolean; compare: boolean;
  /** playground open; its side panel; the way the character moves there */ yard: boolean; yardPanel: boolean; style: string;
}
const EMPTY: Doc = { cast: [], active: '' };
export const useApp = create<State>(() => ({ doc: EMPTY, past: [], future: [], dirty: false, path: null, projectName: 'Untitled project', tab: 'library', selected: null, locks: [], presets: [], owns: [], layer: 'whole', beat: null, handle: null, mode: 'both', ghost: true, compare: false, clip: 'idle', playing: true, time: 0, speed: 1, loop: true, autoStow: true, props: true, exportClips: ['idle', 'walk', 'run', 'jump'], garage: EMPTY_GARAGE, partner: null, coat: null, brush: { size: 0.018, hard: 0.6, color: '#8e1b1b', erase: false, mirror: false, keep: true, dropper: false }, swatch: null, view: { ...DEFAULT_VIEW }, stats: null, finding: false, found: null, spot: null, dialog: null, toasts: [], ready: false, yard: false, yardPanel: false, style: 'normal' }));
export const set = useApp.setState, get = useApp.getState;

/** plain-data copy that shares strings, so embedded textures are never duplicated by an edit, and whatever is frozen (finished brush strokes) */
export function copy<T>(x: T): T { if (Object.isFrozen(x)) return x; if (Array.isArray(x)) return x.map(copy) as T; if (x && typeof x === 'object') { const o: any = {}; for (const k in x) o[k] = copy((x as any)[k]); return o; } return x; }
export const member = (d: Doc = get().doc) => d.cast.find(m => m.id === d.active) ?? d.cast[0];
export const recipe = () => member()?.recipe;
export const useRecipe = () => useApp(s => member(s.doc)?.recipe as Recipe);

let lastKey = '', lastAt = 0;
/** `key` merges a burst of changes (a slider drag) into one undo step */
export function commit(doc: Doc, label: string, key = '') {
  const s = get(), now = performance.now(), merge = !!key && key === lastKey && now - lastAt < 900; lastKey = key; lastAt = now;
  set({ doc, dirty: true, future: [], past: merge ? s.past : [...s.past.slice(-99), { doc: s.doc, label }] });
}
export function edit(label: string, fn: (r: Recipe) => void, key = '') { const { doc } = get(), m = member(doc); if (!m) return; const r = copy(m.recipe); fn(r); commit({ ...doc, cast: doc.cast.map(x => (x.id === m.id ? { ...x, recipe: r } : x)) }, label, key && m.id + key); }
export const replaceRecipe = (r: Recipe, label: string) => { edit(label, d => { for (const k of Object.keys(d)) delete (d as any)[k]; Object.assign(d, r); }); set({ selected: null }); };
export function undo() { const s = get(), p = s.past.at(-1); if (!p) return; lastKey = ''; set({ doc: p.doc, past: s.past.slice(0, -1), future: [...s.future, { doc: s.doc, label: p.label }], dirty: true }); fix(); }
export function redo() { const s = get(), f = s.future.at(-1); if (!f) return; lastKey = ''; set({ doc: f.doc, future: s.future.slice(0, -1), past: [...s.past, { doc: s.doc, label: f.label }], dirty: true }); fix(); }
/** drop a selection whose item no longer exists */
const fix = () => { const r = recipe(), u = get().selected; if (u && r && ![...r.outfit, ...r.equipment].some(x => x.uid === u)) set({ selected: null }); };
let tid = 0;
export function toast(text: string, kind: Toast['kind'] = 'info', action?: Toast['action']) { const id = ++tid; set({ toasts: [...get().toasts.slice(-3), { id, text, kind, action }] }); setTimeout(() => set({ toasts: get().toasts.filter(t => t.id !== id) }), action || kind === 'error' ? 9000 : 3500); }

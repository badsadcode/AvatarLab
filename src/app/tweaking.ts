/** The Tweak tab at work: which animation is being changed, and what dragging a handle on the body does to it. The panel is panels/Tweak.tsx. */
import { Quaternion, Vector3 } from 'three';
import { evalClip, leaning, type Pose } from '../core/anim';
import { uid } from '../core/archetypes';
import { CLIP } from '../core/clips';
import { shift, turn, turned } from '../core/limb';
import { channels, clipOf, flipped, HANDLES, idFor, tweakable, weight, type Handle, type Layer, type Own } from '../core/tweak';
import { Ghost } from '../view/ghost';
import { Handles, type Grip } from '../view/handles';
import { clock, framed, onPose, refresh, rigNow, seek, vp } from './engine';
import { keep } from './mine';
import { commit, get, set, toast, useApp, type Draft } from './store';

/** the name the animation being worked on has among the clips; never exported or saved under it */
export const DRAFT = 'tweak_draft';
const WHOLE = 'whole', round = (v: number) => Math.round(v * 1e4) / 1e4, clean = (d: Pose): Pose => Object.fromEntries(Object.entries(d).map(([k, v]) => [k, round(v)]).filter(([, v]) => v));
export const draft = () => get().doc.draft ?? null;
/** layers while the mouse is still down: only the end of a drag is a step to undo */
let live: Layer[] | null = null, handles: Handles | null = null, ghost: Ghost | null = null, ghostOf: unknown = null;
const layers = () => live ?? draft()?.layers ?? [];
/** the chosen layer while something is being dragged, for numbers that run along */
export const dragged = () => (live ? layerNow(live) : null);
/** the layer changes go to */
export const layerNow = (l = layers()) => l.find(x => x.id === get().layer) ?? l[0];
const here = () => clock.t / (CLIP[DRAFT]?.dur || 1);
/** how much of the chosen layer is in force at the playhead */
export const force = () => { const l = layerNow(), c = CLIP[DRAFT]; return l && c ? weight(l, here(), c.loop) : 0; };
const ENOUGH = 0.25;
const install = (d: Draft, l = d.layers) => { const c = clipOf({ id: DRAFT, name: d.name, from: d.from, layers: l }); if (c) CLIP[DRAFT] = c; return !!c; };
const onStage = () => get().tab === 'tweak' && get().clip === DRAFT && !get().yard && !!draft();

// ---- commands -------------------------------------------------------------------------------
/** start changing an animation: one of the originals, or an own one to go on with */
export function begin(id: string) {
  if (id === DRAFT) return set({ tab: 'tweak' }); const mine = get().owns.find(o => o.id === id), c = CLIP[id]; if (!c) return; if (!mine && !tweakable(c)) return toast('Animations for two people cannot be tweaked yet.', 'error');
  const d: Draft = mine ? { key: mine.key ?? uid(), name: mine.name, from: mine.from, layers: mine.layers } : { key: uid(), name: `My ${c.label.toLowerCase()}`, from: id, layers: [{ id: WHOLE, at: null, reach: 0.15, d: {} }] }; if (!install(d)) return; if (mine && !mine.key) keep(get().owns.map(o => (o === mine ? { ...o, key: d.key } : o)));
  const old = draft(), lost = old && changed(old) && !savedAs(old, true); commit({ ...get().doc, draft: d }, `Tweak ${c.label}`); set({ tab: 'tweak', clip: DRAFT, loop: c.loop, layer: d.layers[0]?.id ?? WHOLE, handle: null, playing: false }); clock.t = Math.min(clock.t, c.dur); if (get().clip === DRAFT) refresh(); if (lost) toast(`“${old.name}” was not saved. Undo brings it back.`);
}
const put = (d: Partial<Draft>, label: string, key = '') => { const o = draft(); if (o) commit({ ...get().doc, draft: { ...o, ...d } }, label, key); };
const putLayer = (l: Layer, label: string, key = '') => put({ layers: draft()!.layers.map(x => (x.id === l.id ? l : x)) }, label, key);
export const rename = (name: string) => put({ name }, 'Name', 'draftname');
export const changed = (d: Draft) => d.layers.some(l => Object.keys(l.d).length > 0);
/** the animation in the library this one was saved as; `exact`: only if nothing changed since */
export const savedAs = (d: Draft, exact = false): Own | undefined => get().owns.find(o => o.key === d.key && (!exact || (o.name === d.name && JSON.stringify(o.layers) === JSON.stringify(d.layers))));
export function save(fresh = false) {
  const d = draft(); if (!d) return; const name = d.name.trim() || 'My animation', was = fresh ? undefined : savedAs(d), key = fresh ? uid() : d.key, id = was?.name === name ? was.id : idFor(name, x => x !== was?.id && x in CLIP), o: Own = { id, key, name, from: d.from, layers: d.layers }, all = get().owns, picks = get().exportClips;
  keep(was ? all.map(x => (x === was ? o : x)) : [o, ...all]); set({ doc: { ...get().doc, draft: { ...d, name, key } }, exportClips: was ? picks.map(p => (p === was.id ? id : p)) : [...picks, id], dirty: true }); toast(was ? `Saved “${name}”` : `Saved “${name}” to My animations`);
}
export function close() { const d = draft(); if (!d) return; const lost = changed(d) && !savedAs(d, true); commit({ ...get().doc, draft: null }, 'Close the tweak'); if (lost) toast(`“${d.name}” was not saved. Undo brings it back.`); }
/** a change for the moment the playhead is at */
export function addMoment() { const d = draft(); if (!d) return; const l: Layer = { id: uid(), at: round(here()), reach: 0.15, d: {} }; put({ layers: [...d.layers, l] }, 'Add a moment'); set({ layer: l.id, playing: false }); }
export function pickLayer(id: string) { set({ layer: id }); const l = layerNow(); if (l && l.at !== null) { set({ playing: false }); seek(l.at * CLIP[DRAFT].dur); } else show(); }
export function dropLayer(id: string) { const d = draft(); if (!d) return; set({ layer: d.layers[0].id }); put({ layers: d.layers.filter(l => l.id !== id) }, 'Remove a moment'); }
export function setMoment(p: { at?: number; reach?: number }) { const l = layerNow(); if (!l) return; putLayer({ ...l, ...p }, p.reach === undefined ? 'Move a moment' : 'Reach of a moment', 'moment' + l.id); if (p.at !== undefined) seek(p.at * CLIP[DRAFT].dur); }
export function setChannel(k: string, v: number) { const l = layerNow(); if (l) putLayer({ ...l, d: clean({ ...l.d, [k]: v }) }, 'Tweak', k + l.id); }
export function reset(h: Handle | null) { const l = layerNow(); if (!l) return; const gone = h && new Set(channels(h)); putLayer({ ...l, d: gone ? Object.fromEntries(Object.entries(l.d).filter(([k]) => !gone.has(k))) : {} }, h ? `Reset ${HANDLES[h].label.toLowerCase()}` : 'Reset'); }
export const touched = (l: Layer | undefined, h: Handle) => !!l && channels(h).some(k => l.d[k]);
/** the whole arm or leg, joint and end together */
const limb = (h: Handle): Handle[] => { const s = h.slice(-1); return /^(hand|elbow)/.test(h) ? [`hand_${s}`, `elbow_${s}`] as Handle[] : /^(foot|knee)/.test(h) ? [`foot_${s}`, `knee_${s}`] as Handle[] : []; };
export function mirror(h: Handle) { const l = layerNow(), ks = new Set(limb(h).flatMap(channels)); if (!l || !ks.size) return; const own = Object.fromEntries(Object.entries(l.d).filter(([k]) => ks.has(k))), there = new Set(limb((h.slice(0, -1) + (h.endsWith('l') ? 'r' : 'l')) as Handle).flatMap(channels)); putLayer({ ...l, d: { ...Object.fromEntries(Object.entries(l.d).filter(([k]) => !there.has(k))), ...flipped(own) } }, 'Copy to the other side'); }
/** metres one step of a moving channel stands for on the character on stage */
export const span = (h: Handle) => { const R = rigNow(); return !R ? 0.6 : h.startsWith('hand') ? R.arm[0] + R.arm[1] : R.leg[0] + R.leg[1]; };

// ---- on the body ----------------------------------------------------------------------------
const bone = (n: string) => vp.bones[rigNow()!.b.boneIndex[n]], at = (n: string) => new Vector3().setFromMatrixPosition(bone(n).matrixWorld);
/** how far a part is turned from the way it is built, in the world */
const facing = (n: string) => { const R = rigNow()!, b = R.b.bones[R.b.boneIndex[n]]; return bone(n).getWorldQuaternion(new Quaternion()).multiply(b.q.clone().multiply(b.rNat).invert()); };
const poseNow = () => { const c = CLIP[DRAFT]; return evalClip(c.forBody?.(rigNow()!) ?? c, clock.t); };
/** the way the character as a whole is turned: what changes to feet and hips are counted along */
const whole = (p: Pose) => new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), ((p.ryaw ?? 0) * Math.PI) / 180).multiply(new Quaternion().setFromRotationMatrix(leaning(p, 1)));
const LIMB: Partial<Record<Handle, [string, string, string]>> = { elbow_l: ['upperarm_l', 'lowerarm_l', 'hand_l'], elbow_r: ['upperarm_r', 'lowerarm_r', 'hand_r'], knee_l: ['thigh_l', 'calf_l', 'foot_l'], knee_r: ['thigh_r', 'calf_r', 'foot_r'] };
function grip(h: Handle, l: Layer): Grip {
  const H = HANDLES[h], s = get(), size = rigNow()!.b.height, base = { id: h, changed: touched(l, h) }, j = LIMB[h];
  if (!j) { const p = at(H.bone); if (h === 'head') p.add(new Vector3(0, 0.05 * size, 0).applyQuaternion(facing('head'))); return { ...base, at: p, tool: H.move && (s.mode === 'move' || !H.turn) ? 'move' : 'turn', free: !!H.move }; }
  const [root, mid, end] = j.map(at), n = end.clone().sub(root).normalize(), flat = (v: Vector3) => v.addScaledVector(n, -v.dot(n)), q = facing(j[0]), sg = h.endsWith('l') ? 1 : -1, way = h.startsWith('knee') ? new Vector3(0, 0, 1) : new Vector3(0, 1, 0).cross(new Vector3(sg, 0, 0)).multiplyScalar(sg), dir = flat(mid.clone().sub(root)).add(flat(way.applyQuaternion(q)).multiplyScalar(0.01 * size)).normalize();
  return { ...base, at: mid.clone().addScaledVector(dir, 0.13 * size), tool: null, free: false, pole: { root, end, mid, dir } };
}
/** brings handles and ghost to where the body is; runs after every pose */
function show() {
  if (!vp) return; const on = onStage() && !get().compare; if (on && rigNow() && !handles) { handles = new Handles(vp, drag); handles.onSelect = id => set({ handle: id as Handle }); vp.beforeRender = () => handles!.fit(); }
  if (handles) { handles.selected = get().handle; const l = layerNow(); handles.set(on && rigNow() && l && force() >= ENOUGH && !get().playing ? (Object.keys(HANDLES) as Handle[]).map(h => grip(h, l)) : null); }
  const want = on && get().ghost && !!rigNow() && changed({ ...draft()!, layers: layers() }); if (!want || ghostOf !== vp.skeleton) { ghost?.dispose(); ghost = null; ghostOf = null; if (want) { ghost = new Ghost(vp.bones, vp.root, vp.skeleton, vp.meshes.values()); vp.addTool(ghost.group); ghostOf = vp.skeleton; } }
  if (ghost) { const f = framed(CLIP[draft()!.from], clock.t); ghost.pose(f.rot, f.root, f.pelvis); }
}
export const busy = () => !!handles?.busy;

let held: { h: Handle; was: Layer; pose: Pose; from: Vector3; /** how the part was turned */ q: Quaternion; w: number } | null = null, late = 0;
function change(to: Pose) { if (!held) return; const d = { ...held.was.d }; for (const [k, v] of Object.entries(to)) d[k] = (held.was.d[k] ?? 0) + (v - (held.pose[k] ?? 0)) / held.w; live = draft()!.layers.map(l => (l.id === held!.was.id ? { ...l, d: clean(d) } : l)); install(draft()!, live); refresh(false); if (!late) late = window.setTimeout(() => { late = 0; if (live) refresh(); }, 120); }
const drag = {
  start(id: string) { const l = layerNow(), h = id as Handle; if (!l || force() < ENOUGH || !draft()) return false; set({ playing: false }); const p = poseNow(), n = HANDLES[h].bone; held = { h, was: l, pose: p, from: at(n), q: facing(n), w: force() }; return true; },
  move(d: Vector3) {
    if (!held) return; const { h } = held, q = h.startsWith('hand') ? facing('spine_03') : whole(held.pose), k = span(h), was = shift(held.pose, h), to = (v: Vector3) => { const x = v.clone().applyQuaternion(q.clone().invert()).divideScalar(k).add(was); change({ [`+${h}.x`]: x.x, [`+${h}.y`]: x.y, [`+${h}.z`]: x.z }); };
    to(d); const got = at(HANDLES[h].bone).sub(held.from); if (got.distanceTo(d) > 0.01) to(got); // an arm is only so long: what it cannot reach is not remembered either
  },
  turn(q: Quaternion) { if (!held) return; const D = held.q, t = turn(held.pose, held.h).multiply(D.clone().invert().multiply(q).multiply(D)), [x, y, z] = turned(t), h = held.h; change({ [`+${h}.rx`]: x, [`+${h}.ry`]: y, [`+${h}.rz`]: z }); },
  swing(a: number) { if (!held) return; const h = held.h, sg = (h.endsWith('l') ? 1 : -1) * (h.startsWith('knee') ? -1 : 1), k = `+${h}.a`; change({ [k]: (held.pose[k] ?? 0) + sg * a }); },
  end() { const l = live, h = held; live = null; held = null; if (l && h) { const n = l.find(x => x.id === h.was.id)!; if (JSON.stringify(n.d) !== JSON.stringify(h.was.d)) put({ layers: l }, `Tweak ${HANDLES[h.h].label.toLowerCase()}`); else refresh(); } },
};
/** follow the store: undo, another character, another tab */
export function watch() {
  onPose(show); useApp.subscribe((s, o) => {
    const d = s.doc.draft ?? null, was = o.doc.draft ?? null; if (d !== was) { if (d && install(d)) { if (!d.layers.some(l => l.id === s.layer)) set({ layer: d.layers[0].id }); if (s.clip === DRAFT) refresh(); else if (s.tab === 'tweak') set({ clip: DRAFT }); } else if (s.clip === DRAFT && CLIP[DRAFT]) set({ clip: CLIP[DRAFT].from! }); return; }
    if (s.tab !== o.tab && s.tab === 'tweak' && d && s.clip !== DRAFT) { if (install(d)) { clock.t = Math.min(clock.t, CLIP[DRAFT].dur); set({ clip: DRAFT, loop: CLIP[DRAFT].loop }); } return; }
    if (s.compare !== o.compare) return refresh(); if (s.tab !== o.tab || s.handle !== o.handle || s.mode !== o.mode || s.ghost !== o.ghost || s.layer !== o.layer || s.playing !== o.playing || s.yard !== o.yard) show();
  });
}

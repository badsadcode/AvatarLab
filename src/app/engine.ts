/** Bridge between state and viewport: rebuilds the character when its recipe changes and drives playback. */
import { covered, evalClip, makeRig, solve, travel, type Clip, type Rig } from '../core/anim';
import { BlockHuman } from '../core/block';
import type { AnyHuman } from '../core/base';
import { buildCharacter, type Built } from '../core/character';
import { CLIP, OPEN_HANDED } from '../core/clips';
import { EQUIP } from '../core/equipment';
import { givesWay, propsFor, type PropSet } from '../core/props';
import { Human, computeFields } from '../core/human';
import { buildOn, frameOf, type CrowdSetup, type Frame, type Person } from '../core/crowd';
import { onlyPaint } from '../core/paint';
import type { Recipe } from '../core/types';
import { exportCrowd, type CrowdOptions } from '../export/crowd';
import { drawCalls, exportCharacter, type ExportOptions, type OutFile, type Progress } from '../export/exporter';
import { safe } from '../export/names';
import { stats } from '../export/validate';
import { Viewport } from '../view/viewport';
import { ride, ridesFor, seatOf, type Seat } from '../core/ride';
import type { Fit } from '../core/vehicle';
import { duoFor, mateSpot, otherId, otherRole, pairOf, type Duo } from '../core/pair';
import { figure, pairExport, partner, type Figure } from './partner';
import { find, type Spot } from './find';
import { drive, exportList, type Vehicle } from './garage';
import * as painting from './painting';
import * as tweaking from './tweaking';
import * as yard from './yard';
import { get, member, set, toast, useApp } from './store';

let human: Human, block: BlockHuman, rig: Rig | null = null, building: Recipe | null = null, queued = 0, travelled = 0;
export let vp: Viewport; export let built: Built | null = null;
export const base = (r: Recipe): AnyHuman => (r.style === 'chunky' ? block : human);

export async function loadData() { const [j, b] = await Promise.all([fetch('./data/human.json').then(r => r.text()), fetch('./data/human.bin.gz').then(r => r.arrayBuffer())]); human = Human.fromBytes(j, new Uint8Array(b)); block = new BlockHuman(human.bones, (s, J) => computeFields(s, J)); }

/** the playhead moves every frame; only the timeline listens, so React stays out of the render loop */
const tickers = new Set<(t: number) => void>(); export const onTick = (f: (t: number) => void) => { tickers.add(f); return () => void tickers.delete(f); };
export const clock = { t: 0 };
/** called after the character on stage took a pose */
const posed: (() => void)[] = []; export const onPose = (f: () => void) => void posed.push(f);
export const rigNow = () => rig;
export function seek(t: number) { clock.t = t; pose(); }
export function play(id: string) { if (get().yard) { yard.show(id); set({ clip: id }); return; } const was = pairOf(get().clip); clock.t = 0; travelled = 0; set({ clip: id, playing: true, loop: CLIP[id]?.loop ?? true }); if (was || pairOf(id)) framePair(!was || !pairOf(id)); }

/** the vehicle and seat the running clip is fitted to, if it suits them */
function riding(): { v: Vehicle; fit: Fit } | null { const { garage: g, clip } = get(), v = g.list.find(x => x.id === g.active), p = v && (v.places.find(x => x.id === g.seat) ?? v.places[0]); return v && p && ridesFor(p).includes(clip) ? { v, fit: p.fit } : null; }
/** what does not work out for the character on stage in that place, in metres */
export const fitNow = (f: Fit): Seat['misses'] => (rig ? seatOf(rig, f).misses : {});
export function frameVehicle() { const r = riding(); if (!r) return; const [x, y, z] = r.fit.seat, t = vp.controls.target.clone().set(x * 0.6, y + 0.2, z + 0.3); vp.look(t.clone().add({ x: 2.9, y: 1.3, z: 3 } as any), t); }

/** the partner on stage: whoever was chosen, or a double */
function mate(): Figure | null { if (!rig || !built || !pairOf(get().clip)) return null; const p = partner(); return p ? figure(p.recipe, base(p.recipe)) : { recipe: member()!.recipe, built, rig }; }
/** the two of them and how they are fitted to each other */
export function pairNow(): Duo | null { const m = mate(); return m && duoFor(get().clip, rig!, m.rig); }
/** both in the picture. Between two pairs the angle somebody chose stays and only the middle moves along */
function framePair(fresh: boolean) { const d = pairNow(); if (!d) return vp.view('three'); const at = mateSpot(d, pairOf(get().clip)!.role), H = Math.max(d.A.b.height, d.B.b.height), t = vp.controls.target.clone().set(at.x / 2, H * 0.5, at.z / 2); vp.look(fresh ? t.clone().add({ x: 1.95 * H, y: 0.5 * H, z: 1.15 * H } as any) : vp.persp.position.clone().sub(vp.controls.target).add(t), t); }
let guest: Built | null = null;
function updateGuest() { const m = get().yard ? null : mate(); if ((m?.built ?? null) === guest) return; guest = m?.built ?? null; vp.setGuest(m ? m.built.body : null, m?.built.parts, m?.recipe); }

/** a clip that fits itself to whoever plays it; those for two people are fitted with their partner instead */
const made = (c: Clip, R: Rig) => (c.mate ? c : c.forBody?.(R) ?? c);

/** the time of the original for a time of an own animation with other timing */
const was = (c: Clip, t: number) => { const m = c.forBody && rig ? c.forBody(rig) : c; return m.pace ? m.pace.at(t) : t; };
/** the pose of a clip as the stage shows it: walking stays on the spot */
export function framed(k: Clip, t: number) { const c = made(k, rig!), f = solve(rig!, evalClip(c, CLIP[get().clip]?.from === k.id ? was(CLIP[get().clip], t) : t), false); if (c.speed) f.root.x = f.root.z = 0; return f; }
/** the running clip itself changed; `all` also fits its props again */
export function refresh(all = true) { if (all) updateProps(); pose(); }
/** the original, while somebody compares */
const running = () => { const s = get(); return (s.compare && CLIP[s.clip]?.from) || s.clip; };

function pose() {
  if (!rig || get().yard) return; const s = get(), on = riding(), duo = pairNow(), role = pairOf(s.clip)?.role ?? 'a', c: Clip = duo ? duo.clip(role) : on ? ride(rig, CLIP[s.clip], on.fit) : made(CLIP[running()] ?? CLIP.idle, rig), p = evalClip(c, s.compare && CLIP[s.clip]?.from ? was(CLIP[s.clip], clock.t) : clock.t); if (c.speed && !(c.from ?? c.id).startsWith('climb')) travel(p, c, 0); const f = solve(rig, p, false);
  if (c.speed) { const a = ((c.dir ?? 0) * Math.PI) / 180, d = travelled * rig.b.legLen; vp.setTravel(Math.sin(a) * d, Math.cos(a) * d, true); f.root.x = f.root.z = 0; } else vp.setTravel(0, 0);
  if (duo && vp.guest) { const r = otherRole(role), R = r === 'a' ? duo.A : duo.B; vp.guest.pose(solve(R, evalClip(duo.clip(r), clock.t), true), mateSpot(duo, role)); }
  if (on) drive(on.v, on.fit, p, rig.b.legLen, f.root);
  vp.setPose(f.rot, f.root, f.pelvis); vp.moveProps(s.compare && CLIP[s.clip]?.from ? was(CLIP[s.clip], clock.t) : clock.t); posed.forEach(f => f()); tickers.forEach(t => t(clock.t));
}
/** the chair, door or ball that goes with the running clip, made to measure for the character on stage */
export let props: PropSet | null = null;
export function updateProps() { if (!rig || get().yard) return; const s = get(), c = CLIP[running()], on = riding(), duo = pairNow(); updateGuest(); vp.setVehicle(on?.v.root ?? null, s.garage.ghost ? 0.3 : 1); props = s.props && c && !on ? propsFor(rig, duo ? duo.clip(pairOf(s.clip)!.role) : c) : null; vp.setProps(props?.nodes ?? null); updateStow(); }
/** items in the hands get in the way of sitting, crafting or swimming, so the preview can put them away */
const EMPTY_HANDED = new Set(['Rest', 'Social', 'Two people', 'Swimming', 'Traversal', 'Work', 'Flight', 'Powers', 'Bikes & skates', 'Tavern & court', 'Music & stage', 'Farm & village']);
export function updateStow() { if (!vp || get().yard) return; const s = get(), c = CLIP[s.clip], r = member()?.recipe; if (!r) return; const hide = s.autoStow && c && !c.needs && (EMPTY_HANDED.has(CLIP[c.from ?? c.id].cat) || OPEN_HANDED.has(c.from ?? c.id)), taken = riding() && !c?.needs ? { hands: new Set<'l' | 'r'>(['l', 'r']), lent: new Set<string>(), strung: false } : props; vp.meshes.forEach(m => { const e = r.equipment.find(x => x.uid === m.userData.part.uid); if (e) m.visible = !((hide && /^(hand|shield)/.test(e.socket) && EQUIP[e.type]?.hold !== 'item') || (taken && givesWay(taken, e.socket, e.type, m.userData.part.name))); }); vp.guest?.meshes.forEach(m => { const e = vp.guest!.recipe.equipment.find(x => x.uid === m.userData.part.uid); if (e) m.visible = !(hide && /^(hand|shield)/.test(e.socket)); }); vp.invalidate(); }

export function rebuild(now = false) {
  if (queued && !now) return; const run = () => { queued = 0; const r = member()?.recipe; if (!r || r === building) return; const first = !building, old = building; building = r; if (old && onlyPaint(old, r) && vp.repaint(r)) return;
    try { const c = buildCharacter(base(r), r); built = c; vp.setCharacter(c.body, c.parts, r); rig = makeRig(c.body, c.parts); yard.dressed(rig); updateProps(); pose(); set({ stats: { ...stats(c.body, c.parts), draws: drawCalls(c.parts, r, true), apart: drawCalls(c.parts, r, false) } }); if (!get().yard && (first || (old && old.archetype !== r.archetype && Math.abs(old.macro.height - r.macro.height) > 9))) (first ? vp.snapView('three') : vp.view('three')); }
    catch (e) { console.error(e); toast('This combination could not be built. Undo to go back.', 'error'); } };
  if (now) run(); else queued = requestAnimationFrame(run);
}
/** the same character bound to the stage again, after a change in how it is shown */
export function refit() { if (!built || !building) return; vp.setCharacter(built.body, built.parts, building); updateProps(); pose(); }
/** open the panel, section and sliders a spot stands for */
export const goTo = (s: Spot) => set({ spot: { ...s, n: (get().spot?.n ?? 0) + 1 }, selected: s.uid ?? null, ...(s.tab ? { tab: s.tab } : {}) });
export function start(canvas: HTMLCanvasElement) {
  vp = new Viewport(canvas); vp.onFrame = dt => { const s = get(); if (s.yard) return yard.frame(dt); if (!s.playing || !rig) return; const c = CLIP[s.clip] && made(CLIP[s.clip], rig); if (!c) return; const d = dt * s.speed; let t = clock.t + d; if (c.speed) travelled += covered(c, clock.t, clock.t + d); if (t >= c.dur) { if (s.loop) t %= c.dur; else { t = c.dur; set({ playing: false }); } } clock.t = t; pose(); };
  vp.onPick = h => { if (get().yard || tweaking.busy()) return; const r = member()?.recipe, u = h?.part.uid; if (get().finding) { const f = h && r && built ? find(h, r, built.body) : null; if (f) { set({ finding: false, found: f }); goTo(f.spots[0]); } return; } set({ selected: u && r && [...r.outfit, ...r.equipment].some(x => x.uid === u) ? u : null }); };
  useApp.subscribe((s, o) => { if (s.doc !== o.doc) rebuild(); if (s.doc.active !== o.doc.active && s.found) set({ found: null }); if (s.view !== o.view) vp.applyOptions(s.view); if (s.selected !== o.selected) vp.setHighlight(null); if (s.props !== o.props) yard.showProps(); if (s.clip !== o.clip || s.autoStow !== o.autoStow || s.props !== o.props || s.garage !== o.garage || s.partner !== o.partner || (s.doc !== o.doc && pairOf(s.clip))) { updateProps(); pose(); } });
  tweaking.watch(); painting.watch(); vp.applyOptions(get().view); rebuild(true);
}
/** small portrait of whatever is on stage */
export const portrait = (w = 220, h = 260): string => vp.aside(() => shoot(w, h));
function shoot(w: number, h: number, who = built): string { if (!who) return ''; const v = get().view, H = who.body.height, rack = vp.rack?.group, car = vp.vehicle, other = vp.guest?.group; if (other) other.visible = false; if (rack) rack.visible = false; if (car) car.visible = false; const keep = { p: vp.persp.position.clone(), q: vp.persp.quaternion.clone() }; vp.applyOptions({ ...v, grid: false, shadows: false, skeleton: false, joints: false, sockets: false, shading: 'pbr', wireOverlay: false, ortho: false }); vp.persp.position.set(0.36, 0.1, 0.92).normalize().multiplyScalar(H * 1.95).add({ x: 0, y: H * 0.6, z: 0 } as any); vp.persp.lookAt(0, H * 0.6, 0); vp.persp.updateMatrixWorld(true); const u = vp.screenshot(w, h, true); vp.persp.position.copy(keep.p); vp.persp.quaternion.copy(keep.q); vp.applyOptions(v); if (rack) rack.visible = true; if (car) car.visible = true; if (other) other.visible = true; return u; }
export async function runExport(o: ExportOptions, progress: Progress) {
  const r = member()!.recipe, none = o.animations === 'none', name = safe(o.name || r.name), l = exportList(o.clips.filter(c => !pairOf(c)), get().garage), couples = o.clips.filter(c => pairOf(c)), p = partner(), other = couples.length && p ? figure(p.recipe, base(p.recipe)) : null, two = couples.length ? pairExport(couples, figure(r, base(r)), other, o.speed) : { own: [], theirs: [], sheet: null };
  const files = (await exportCharacter(vp, base(r), r, { ...o, clips: [...(none ? o.clips.filter(c => !pairOf(c)) : l.plain), ...two.own.map(c => c.id)] }, [...(none ? [] : l.clips), ...two.own], progress)).files; if (none) return files;
  // the partner's halves go into a file without a mesh, so an export made earlier for the partner alone is not replaced
  if (other && two.theirs.length) files.push(...(await exportCharacter(vp, base(other.recipe), other.recipe, { ...o, name: `${safe(other.recipe.name)}_with_${name}`, only: undefined, clips: two.theirs.map(c => c.id), character: false, parts: false, props: false, stage: false, skeleton: false, looseTextures: false, recipe: false, shapes: false, masks: false, fpArms: false, fpBody: false, grips: false, lods: [], animations: o.animations === 'files' ? 'files' : 'library' }, two.theirs, progress)).files);
  return [...withSheet(files, l.sheet, name), ...(two.sheet ? [{ path: `${name}_Pairs.json`, bytes: new TextEncoder().encode(two.sheet) }] : [])];
}
/** next to fitted clips: which one goes with which seat */
const withSheet = (files: OutFile[], sheet: string | null, name: string) => (sheet ? [...files, { path: `${name}_Vehicles.json`, bytes: new TextEncoder().encode(sheet) }] : files);

// ---- crowds borrow the stage for a moment and give it back before the next frame is drawn
const giveBack = () => { const r = member()?.recipe; if (!built || !rig || !r) return; vp.setCharacter(built.body, built.parts, r); updateProps(); pose(); };
export const crowdFrames = (list: Frame[]) => { const m = new Map<string, Built['body']>(); return (p: Person) => { let b = m.get(p.frame); if (!b) { const F = list.find(f => f.id === p.frame) ?? frameOf(p.recipe.archetype, p.recipe.macro.gender < 0.5, p.recipe.style); m.set(p.frame, (b = buildCharacter(base(F.recipe), { ...F.recipe, bindPose: p.recipe.bindPose }).body)); } return b; }; };
export function crowdPortrait(p: Person, frame: ReturnType<typeof crowdFrames>): string {
  const c = buildOn(base(p.recipe), p.recipe, frame(p)), R = makeRig(c.body, c.parts), f = solve(R, evalClip(CLIP.idle, 0.3), false);
  try { return vp.aside(() => { vp.setCharacter(c.body, c.parts, p.recipe); vp.setProps(null); vp.setPose(f.rot, f.root, f.pelvis); return shoot(150, 200, c); }); } finally { giveBack(); }
}
export async function runCrowd(s: CrowdSetup, o: CrowdOptions, clips: string[], progress: Progress) { const l = exportList([...new Set(clips.flatMap(c => (pairOf(c) ? [c, otherId(c)] : [c])))], get().garage); try { return withSheet(await exportCrowd(vp, base({ style: s.style } as Recipe), s, o, l.clips, progress), l.sheet, safe(s.name || 'Crowd')); } finally { giveBack(); } }

/** into the playground with whoever is on stage, and back */
export function toggleYard(on = !get().yard) { if (!rig || on === get().yard) return; set({ yard: on, yardPanel: false, selected: null, finding: false, found: null }); if (on) { updateGuest(); vp.setProps(null); vp.setVehicle(null); yard.open(vp, rig); } else { yard.close(); updateProps(); pose(); } }

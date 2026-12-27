/** User-level operations: things a button or a shortcut does. */
import { ARCHETYPES, generate, mutate, uid } from '../core/archetypes';
import { CLIP, suggestClip } from '../core/clips';
import { hasProps } from '../core/props';
import { baseRecipe } from '../core/defaults';
import { EQUIP } from '../core/equipment';
import { GARMENT, slotsOf } from '../core/wardrobe';
import { MATERIALS, shade } from '../core/materials';
import { soundPaint } from '../core/paint';
import { Rng } from '../core/rng';
import type { CustomAsset, Recipe, StyleId } from '../core/types';
import { assetMat } from '../core/assets';
import { DEFAULT_EXPORT, type ExportOptions } from '../export/exporter';
import { safe } from '../export/names';
import { portrait, play, runExport } from './engine';
import { sound, type Own } from '../core/tweak';
import { keep, merge } from './mine';
import { DRAFT } from './tweaking';
import { commit, copy, edit, get, member, recipe, replaceRecipe, set, toast, type Doc, type Preset } from './store';
import { isDesktop, isHosted, platform, type Picked } from './platform';

export const newSeed = () => 1 + Math.floor(Math.random() * 999999);
export const enc = (s: string) => new TextEncoder().encode(s);
let gender: 'any' | 'f' | 'm' = 'any'; export const setGender = (g: typeof gender) => (gender = g);
/** builds a fresh character from an archetype, keeping whatever sections are locked */
export function apply(archetype: string, seed: number, style?: StyleId, sex: 'any' | 'f' | 'm' = gender) {
  const cur = recipe(), locks = get().locks, r = generate(archetype, seed, { style: style ?? cur?.style, female: sex === 'any' ? undefined : sex === 'f', keep: cur && locks.length ? { recipe: copy(cur), sections: locks } : undefined });
  if (cur) { r.assets = cur.assets; r.mesh = copy(cur.mesh); r.bindPose = cur.bindPose; } replaceRecipe(r, 'Generate ' + archetype); const e = r.equipment.find(x => x.socket === 'hand_r_socket' && !x.hidden); play(suggestClip(e && EQUIP[e.type]?.hold, archetype));
}
export const randomize = (any = false) => { const r = recipe(); apply(any ? ARCHETYPES[Math.floor(Math.random() * ARCHETYPES.length)].id : r.archetype, newSeed()); };
export const vary = () => { const r = recipe(); replaceRecipe(mutate(r, newSeed()), 'Variation'); };

// ---- wardrobe
export function toggleGarment(type: string) {
  const r = recipe(), on = r.outfit.find(g => g.type === type), d = GARMENT[type]; if (on) { removeItem(on.uid); return; } const u = uid();
  edit('Wear ' + d.label, x => { x.outfit = x.outfit.filter(g => !GARMENT[g.type] || !slotsOf(GARMENT[g.type]).some(s => slotsOf(d).includes(s))); x.outfit.push({ uid: u, type, mats: copy(d.mats.map(m => m[1])) }); }); set({ selected: u });
}
export function addEquipment(type: string) {
  const d = EQUIP[type], u = uid(), r = recipe(), taken = r.equipment.find(e => e.socket === d.socket && !e.hidden);
  edit('Equip ' + d.label, x => { x.equipment = x.equipment.filter(e => e.uid !== taken?.uid); if (['two', 'gun', 'bow'].includes(d.hold)) x.equipment = x.equipment.filter(e => !/^(hand|shield)/.test(e.socket)); x.equipment.push({ uid: u, type, socket: d.socket, mats: copy(d.mats.map(m => m[1])) }); }); set({ selected: u });
}
export function removeItem(u: string) { edit('Remove item', x => { x.outfit = x.outfit.filter(g => g.uid !== u); x.equipment = x.equipment.filter(e => e.uid !== u); }); if (get().selected === u) set({ selected: null }); }
export function toggleHidden(u: string) { edit('Show or hide item', x => { for (const i of [...x.outfit, ...x.equipment]) if (i.uid === u) i.hidden = !i.hidden; }); }
const PALETTES = [['#3f4a58', '#7a2f2a', '#c2b59a', '#2f3136'], ['#4a5538', '#7a6a4a', '#5d4a34', '#2a2620'], ['#24355a', '#c99a3a', '#e4dcc8', '#3a2417'], ['#5a1f30', '#b9a37a', '#2d2a30', '#6b4a2e'], ['#2e4a45', '#b8653a', '#d8cdb4', '#33302c'], ['#4b2450', '#8c8f94', '#2a2230', '#c7a04a'], ['#6b7f8f', '#e0dacb', '#39424c', '#8a5a3a'], ['#8a3b2a', '#3b3527', '#c8b48a', '#4a3524'], ['#1f2a33', '#d06a2a', '#9aa3a8', '#14181c'], ['#55663f', '#d2c49a', '#7d4a2e', '#262a20']];
/** new colours for cloth and leather; metals, glass and lights keep theirs */
export function recolour() { const R = new Rng(newSeed()), pal = R.pick(PALETTES); let i = 0; edit('Recolour outfit', x => { for (const g of x.outfit) { const d = GARMENT[g.type]; g.mats = d.mats.map((m, k) => { const c = g.mats[k] ?? copy(m[1]), grp = MATERIALS[c.type]?.group; if (grp === 'Fabric' && k === 0) c.color = pal[i++ % 3]; else if (grp === 'Leather') c.color = shade(pal[3], R.range(0.85, 1.3)); else if (grp === 'Fabric') c.color = shade(pal[(i + 1) % 3], 0.8); else return c; c.color2 = shade(c.color, 0.66); return c; }); } }); }

// ---- cast
const swap = (doc: Doc, label: string) => { commit(doc, label); set({ selected: null }); };
export function addCharacter(from?: Recipe, name?: string) { savePortrait(); const id = uid(), r = from ? copy(from) : generate(ARCHETYPES[Math.floor(Math.random() * 12)].id, newSeed(), { style: recipe()?.style }); if (from) r.name = name ?? r.name + ' copy'; const d = get().doc; swap({ ...d, cast: [...d.cast, { id, recipe: r }], active: id }, 'Add character'); }
/** somebody new who joins the project without taking the stage */
export function addPartner() { const id = uid(), d = get().doc, r = generate(ARCHETYPES[Math.floor(Math.random() * 12)].id, newSeed(), { style: recipe()?.style }); commit({ ...d, cast: [...d.cast, { id, recipe: r }] }, 'Add partner'); set({ partner: id }); }
export function selectCharacter(id: string) { savePortrait(); set({ doc: { ...get().doc, active: id }, selected: null }); }
export function removeCharacter(id: string) { const d = get().doc; if (d.cast.length < 2) return; const cast = d.cast.filter(m => m.id !== id); swap({ ...d, cast, active: d.active === id ? cast[0].id : d.active }, 'Remove character'); }
function savePortrait() { const d = get().doc, t = portrait(110, 130); if (t) set({ doc: { ...d, cast: d.cast.map(m => (m.id === d.active ? { ...m, thumb: t } : m)) } }); }

// ---- projects
interface ProjectFile { app: 'AvatarLab'; version: 1; name: string; doc: Doc; exportClips: string[]; /** own animations among those to export */ own?: Own[] }
/** fills gaps left by older or hand-edited files */
export function sane(r: any): Recipe { const b = baseRecipe() as any; if (!r || typeof r !== 'object' || !r.macro) throw new Error('not a character'); for (const k of Object.keys(b)) { if (r[k] === undefined || r[k] === null) r[k] = b[k]; else if (!Array.isArray(b[k]) && typeof b[k] === 'object') r[k] = { ...b[k], ...r[k] }; } r.outfit = (Array.isArray(r.outfit) ? r.outfit : []).filter((g: any) => GARMENT[g?.type]).map((g: any) => ({ ...g, uid: g.uid ?? uid(), mats: Array.isArray(g.mats) ? g.mats : [] })); r.equipment = (Array.isArray(r.equipment) ? r.equipment : []).filter((e: any) => EQUIP[e?.type] || (e?.asset && r.assets[e.asset])).map((e: any) => ({ ...e, uid: e.uid ?? uid(), mats: Array.isArray(e.mats) ? e.mats : [] })); const paint = soundPaint(r.paint); if (paint) r.paint = paint; else delete r.paint; return r; }
const pack = () => JSON.stringify({ app: 'AvatarLab', version: 1, name: get().projectName, doc: get().doc, exportClips: get().exportClips, own: get().owns.filter(o => get().exportClips.includes(o.id)) } satisfies ProjectFile);
export async function saveProject(as = false): Promise<boolean> { savePortrait(); const s = get(), p = await platform.save(as ? null : s.path, `${s.projectName}.avatarlab`, enc(pack()), 'AvatarLab project', 'avatarlab').catch((e: Error) => { toast('Could not save: ' + e.message, 'error'); return null; }); if (!p) return false; const name = p.split(/[\\/]/).pop()!.replace(/\.avatarlab$/, ''); set({ path: p, projectName: name, dirty: false }); toast('Project saved'); return true; }
export function loadText(text: string, path: string | null, quiet = false) {
  try { const j = JSON.parse(text); let doc: Doc, name = 'Untitled project', clips = get().exportClips;
    if (j.app === 'AvatarLab' && j.doc?.cast?.length) { doc = { cast: j.doc.cast.map((m: any) => ({ id: m.id ?? uid(), thumb: m.thumb, recipe: sane(m.recipe) })), active: j.doc.active }; if (!doc.cast.some(m => m.id === doc.active)) doc.active = doc.cast[0].id; name = j.name ?? name; const d = j.doc.draft && sound({ ...j.doc.draft, id: 'draft' }); if (d?.layers.length) doc.draft = { key: d.key ?? uid(), name: d.name, from: d.from, layers: d.layers, beats: d.beats, tempo: d.tempo };
      const own = (Array.isArray(j.own) ? j.own : []).map(sound).filter(Boolean) as Own[], { all, now } = merge(get().owns, own); if (all.length > get().owns.length) keep(all); clips = (j.exportClips ?? clips).map((c: string) => now[c] ?? c).filter((c: string) => CLIP[c]); } else { const id = uid(); doc = { cast: [{ id, recipe: sane(j) }], active: id }; name = doc.cast[0].recipe.name; }
    set({ doc, past: [], future: [], dirty: false, path, projectName: path ? path.split(/[\\/]/).pop()!.replace(/\.(avatarlab|json)$/, '') : name, selected: null, exportClips: clips }); return true; }
  catch (e) { console.error(e); if (!quiet) toast('That file is not an AvatarLab project.', 'error'); return false; }
}
/** run fn once unsaved work may go; the hosted page has no confirm(), so there the question is a toast */
function ifSure(fn: () => void) { if (!get().dirty) return fn(); if (isHosted) return toast('This project has unsaved changes.', 'info', { label: 'Discard them', run: fn }); if (confirm('Discard unsaved changes to this project?')) fn(); }
export const openFile = (f: Picked, ask = true): void => { if (ask) return ifSure(() => openFile(f, false)); if (loadText(new TextDecoder().decode(f.bytes), f.path || null)) toast('Opened ' + f.name); };
export function openProject() { ifSure(async () => { const [f] = await platform.pick('AvatarLab project', ['avatarlab', 'json']); if (f) openFile(f, false); }); }
export function newProject(ask = true): void { if (ask) return ifSure(() => newProject(false)); const id = uid(), r = generate('adventurer', newSeed()); set({ doc: { cast: [{ id, recipe: r }], active: id }, past: [], future: [], dirty: false, path: null, projectName: 'Untitled project', selected: null, tab: 'library' }); }
export const flush = () => platform.set('autosave', JSON.stringify({ path: get().path, dirty: get().dirty, text: pack() }));
let autoTimer = 0; export function autosave() { clearTimeout(autoTimer); autoTimer = window.setTimeout(() => void flush(), 1500); }
export async function restore(): Promise<boolean> { try { const a = await platform.get('autosave'); if (!a) return false; const j = JSON.parse(a); if (!loadText(j.text, j.path, true)) return false; set({ dirty: !!j.dirty }); return true; } catch { return false; } }

// ---- presets
export async function loadPresets() { try { set({ presets: JSON.parse((await platform.get('presets')) ?? '[]') }); } catch { /* a damaged file just means an empty list */ } }
const store = (p: Preset[]) => { set({ presets: p }); void platform.set('presets', JSON.stringify(p)); };
export function savePreset() { const r = recipe(); store([{ id: uid(), name: r.name, recipe: copy(r), thumb: portrait() }, ...get().presets]); toast(`Saved “${r.name}” to your presets`); }
export const removePreset = (id: string) => { const old = get().presets; store(old.filter(p => p.id !== id)); toast('Preset removed', 'info', { label: 'Undo', run: () => store(old) }); };
export const renamePreset = (id: string, name: string) => store(get().presets.map(p => (p.id === id ? { ...p, name } : p)));
export function usePreset(p: Preset, part: 'all' | 'outfit' | 'body' | 'face') { const q = copy(p.recipe); if (part === 'all') return replaceRecipe(sane(q), 'Preset ' + p.name); edit(`Preset ${p.name}: ${part}`, r => { if (part === 'outfit') { r.outfit = q.outfit; r.equipment = q.equipment; r.assets = { ...r.assets, ...q.assets }; } if (part === 'body') { r.macro = q.macro; r.prop = q.prop; r.posture = q.posture; } if (part === 'face') { r.morph = q.morph; r.face = q.face; r.features = q.features; r.hair = q.hair; r.beard = q.beard; r.brows = q.brows; r.eyes = q.eyes; r.skin = q.skin; } }); }

export const toDataUrl = (f: Picked): string => { const ext = f.name.split('.').pop()!.toLowerCase(), t = ext === 'jpg' ? 'jpeg' : ext; let s = ''; for (let i = 0; i < f.bytes.length; i += 0x8000) s += String.fromCharCode(...f.bytes.subarray(i, i + 0x8000)); return `data:image/${t};base64,${btoa(s)}`; };
export { member };

// ---- imported meshes and quick exports
const spot = (a: CustomAsset, socket: string) => (a.role ? 'head_socket' : a.mode === 'skinned' ? 'chest_socket' : socket);
/** imported hair or a beard takes the place of whatever grew there */
const shave = (x: Recipe, a: CustomAsset) => { if (!a.role) return; x.equipment = x.equipment.filter(e => !e.asset || x.assets[e.asset]?.role !== a.role); if (a.role === 'hair') x.hair.style = 'bald'; else x.beard.style = 'none'; };
export function placeAsset(key: string, socket = 'hand_r_socket') { const a = recipe().assets[key], u = uid(); edit('Add ' + a.name, x => { shave(x, a); x.equipment.push({ uid: u, type: 'asset', asset: key, socket: spot(a, socket), mats: [assetMat(a.color, a.rough, a.metal, a.map)] }); }); set({ selected: u }); }
export function importAsset(a: CustomAsset, socket: string) { const key = uid(), u = uid(); edit('Import ' + a.name, x => { x.assets = { ...x.assets, [key]: a }; shave(x, a); x.equipment.push({ uid: u, type: 'asset', asset: key, socket: spot(a, socket), mats: [assetMat(a.color, a.rough, a.metal, a.map)] }); }); set({ selected: u }); }
export async function lastExport(): Promise<ExportOptions> { try { return { ...DEFAULT_EXPORT, ...JSON.parse((await platform.get('export')) ?? '{}') }; } catch { return { ...DEFAULT_EXPORT }; } }
async function quick(o: Partial<ExportOptions>, name: string) { try { const files = await runExport({ ...(await lastExport()), character: false, parts: false, props: false, stage: false, skeleton: false, looseTextures: false, recipe: false, shapes: false, masks: false, fpArms: false, fpBody: false, animations: 'none', lods: [], ...o }, () => {}); if (!files.length) return toast('There is nothing to export here.', 'error'); const p = await platform.exportFiles(files, safe(name)); if (p) toast(`Exported ${name}`, 'info', isDesktop ? { label: 'Show in folder', run: () => platform.reveal(p) } : undefined); } catch (e) { console.error(e); toast('Export failed: ' + (e as Error).message, 'error'); } }
export const exportItem = (u: string, name: string) => quick({ parts: true, props: true, only: [u] }, name);
export const exportClip = (id: string) => id === DRAFT ? Promise.resolve(toast('Save the animation first, then export it.', 'error')) : quick({ animations: 'files', clips: [id], stage: get().props && hasProps(id) }, CLIP[id].label);

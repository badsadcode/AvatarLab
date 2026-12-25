/** The person's own animations: one library for all projects, kept by the app. A project carries copies of those it exports. */
import { CLIP } from '../core/clips';
import { enlist, forget, idFor, sound, type Own } from '../core/tweak';
import { platform } from './platform';
import { get, set, toast } from './store';

const KEY = 'myclips', same = (a: Own, b: Own) => a.from === b.from && a.name === b.name && JSON.stringify(a.layers) === JSON.stringify(b.layers);
export async function loadMine() { let l: unknown = []; try { l = JSON.parse((await platform.get(KEY)) ?? '[]'); } catch { /* a damaged file just means an empty list */ } take(Array.isArray(l) ? l.map(sound).filter((o): o is Own => !!o) : []); }
/** the library is this list from now on */
export function take(l: Own[]) { get().owns.forEach(o => forget(o.id)); set({ owns: l.filter(enlist) }); }
export function keep(l: Own[]) { take(l); void platform.set(KEY, JSON.stringify(get().owns)); }
/** joins animations from a project with the library. What is there already is used; another one of the same name comes in next to it. Gives the names that had to change */
export function merge(lib: Own[], more: Own[]): { all: Own[]; now: Record<string, string> } {
  const all = [...lib], now: Record<string, string> = {}; for (const o of more) { const twin = all.find(x => same(x, o)); if (twin) { now[o.id] = twin.id; continue; } const taken = (id: string) => all.some(x => x.id === id) || (!!CLIP[id] && !CLIP[id].from), id = taken(o.id) ? idFor(o.id, taken) : o.id; now[o.id] = id; all.push({ ...o, id, key: all.some(x => x.key === o.key) ? undefined : o.key, name: id === o.id ? o.name : `${o.name} (from a project)` }); } return { all, now };
}
export function remove(id: string) { const old = get().owns, picks = get().exportClips, o = old.find(x => x.id === id); if (!o) return; if (get().clip === id) set({ clip: o.from }); set({ exportClips: picks.filter(p => p !== id), dirty: true }); keep(old.filter(x => x.id !== id)); toast(`Removed “${o.name}”`, 'info', { label: 'Undo', run: () => { keep(old); set({ exportClips: picks }); } }); }

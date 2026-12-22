/** Everything that touches the outside world. The desktop shell provides window.avatarlab; in a plain browser the same calls fall back to downloads. */
import { zipSync } from 'fflate';
import type { OutFile } from '../export/exporter';
interface Native {
  open(filters: { name: string; extensions: string[] }[], multi: boolean): Promise<{ path: string; name: string; bytes: Uint8Array }[]>;
  save(path: string | null, suggested: string, bytes: Uint8Array, filters: { name: string; extensions: string[] }[]): Promise<string | null>;
  folder(): Promise<string | null>;
  write(folder: string, files: OutFile[]): Promise<string>;
  reveal(path: string): void;
  get(key: string): Promise<string | null>; set(key: string, value: string): Promise<void>;
  onMenu(fn: (cmd: string) => void): void; onClose(fn: (save: boolean) => void): void; startFile(): Promise<Picked | null>; onFile(fn: (f: Picked) => void): void; close(): void; title(t: string, dirty: boolean): void;
}
/** claude.ai hosts the browser version in a sandbox: no <a download>, no confirm(), and only common file types may be saved */
interface Host { use(name: 'downloads'): Promise<{ save(f: { filename: string; data: Blob }): Promise<unknown> } | null> }
declare global { interface Window { avatarlab?: Native; claude?: Host } }
const N = typeof window === 'undefined' ? undefined : window.avatarlab;
export const isDesktop = !!N;
const host = typeof window === 'undefined' || N ? undefined : window.claude;
export const isHosted = !!host;
export interface Picked { name: string; path: string; bytes: Uint8Array }

/** false = the person said no */
async function download(name: string, bytes: Uint8Array): Promise<boolean> {
  const blob = new Blob([bytes as BlobPart]);
  if (host) {
    const d = await host.use('downloads'); if (!d) throw new Error('downloads are not available in this view');
    try { await d.save({ filename: name, data: blob }); return true; } catch (e) { const x = e as { code?: string; message?: string }; if (x.code === 'declined') return false; throw new Error(x.message ?? x.code ?? 'the file could not be saved'); }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); return true;
}
const memory = new Map<string, string>(); // stands in when the browser refuses storage
const idb = () => new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open('avatarlab', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });

export const platform = {
  async pick(label: string, extensions: string[], multi = false): Promise<Picked[]> {
    if (N) return N.open([{ name: label, extensions }], multi);
    return new Promise(ok => { const i = document.createElement('input'); i.type = 'file'; i.multiple = multi; i.accept = extensions.map(e => '.' + e).join(','); i.oncancel = () => ok([]); i.onchange = async () => ok(await Promise.all([...(i.files ?? [])].map(async f => ({ name: f.name, path: '', bytes: new Uint8Array(await f.arrayBuffer()) })))); i.click(); });
  },
  async save(path: string | null, suggested: string, bytes: Uint8Array, label: string, ext: string): Promise<string | null> { if (N) return N.save(path, suggested, bytes, [{ name: label, extensions: [ext] }]); return (await download(host && ext === 'avatarlab' ? suggested.replace(/\.avatarlab$/, '.json') : suggested, bytes)) ? suggested : null; },
  /** null = cancelled */
  async exportFiles(files: OutFile[], name: string, folder?: string | null): Promise<string | null> {
    if (N) { const dir = folder ?? (await N.folder()); return dir ? N.write(dir, files) : null; }
    if (files.length === 1 && !host) { await download(files[0].path.split('/').pop()!, files[0].bytes); return files[0].path; }
    return (await download(name + '.zip', zipSync(Object.fromEntries(files.map(f => [f.path, f.bytes])), { level: 1 }))) ? name + '.zip' : null;
  },
  folder: () => (N ? N.folder() : Promise.resolve(null)),
  reveal(path: string) { N?.reveal(path); },
  async get(key: string): Promise<string | null> { if (N) return N.get(key); const db = await idb().catch(() => null); if (!db) return memory.get(key) ?? null; return new Promise(ok => { const r = db.transaction('kv').objectStore('kv').get(key); r.onsuccess = () => ok(r.result ?? null); r.onerror = () => ok(null); }); },
  async set(key: string, value: string): Promise<void> { if (N) return N.set(key, value); const db = await idb().catch(() => null); if (!db) { memory.set(key, value); return; } await new Promise<void>(ok => { const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').put(value, key); t.oncomplete = () => ok(); t.onerror = () => ok(); }); },
  onMenu(fn: (cmd: string) => void) { N?.onMenu(fn); }, onClose(fn: (save: boolean) => void) { N?.onClose(fn); }, startFile: () => (N ? N.startFile() : Promise.resolve(null)), onFile(fn: (f: Picked) => void) { N?.onFile(fn); }, close() { N?.close(); }, title(t: string, dirty: boolean) { if (N) N.title(t, dirty); else document.title = `${dirty ? '• ' : ''}${t} – AvatarLab`; },
};

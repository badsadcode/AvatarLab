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
declare global { interface Window { avatarlab?: Native } }
const N = typeof window === 'undefined' ? undefined : window.avatarlab;
export const isDesktop = !!N;
export interface Picked { name: string; path: string; bytes: Uint8Array }

const download = (name: string, bytes: Uint8Array) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes as BlobPart])); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
const idb = () => new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open('avatarlab', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });

export const platform = {
  async pick(label: string, extensions: string[], multi = false): Promise<Picked[]> {
    if (N) return N.open([{ name: label, extensions }], multi);
    return new Promise(ok => { const i = document.createElement('input'); i.type = 'file'; i.multiple = multi; i.accept = extensions.map(e => '.' + e).join(','); i.oncancel = () => ok([]); i.onchange = async () => ok(await Promise.all([...(i.files ?? [])].map(async f => ({ name: f.name, path: '', bytes: new Uint8Array(await f.arrayBuffer()) })))); i.click(); });
  },
  async save(path: string | null, suggested: string, bytes: Uint8Array, label: string, ext: string): Promise<string | null> { if (N) return N.save(path, suggested, bytes, [{ name: label, extensions: [ext] }]); download(suggested, bytes); return suggested; },
  /** null = cancelled */
  async exportFiles(files: OutFile[], name: string, folder?: string | null): Promise<string | null> {
    if (N) { const dir = folder ?? (await N.folder()); return dir ? N.write(dir, files) : null; }
    if (files.length === 1) { download(files[0].path.split('/').pop()!, files[0].bytes); return files[0].path; }
    download(name + '.zip', zipSync(Object.fromEntries(files.map(f => [f.path, f.bytes])), { level: 1 })); return name + '.zip';
  },
  folder: () => (N ? N.folder() : Promise.resolve(null)),
  reveal(path: string) { N?.reveal(path); },
  async get(key: string): Promise<string | null> { if (N) return N.get(key); const db = await idb(); return new Promise(ok => { const r = db.transaction('kv').objectStore('kv').get(key); r.onsuccess = () => ok(r.result ?? null); r.onerror = () => ok(null); }); },
  async set(key: string, value: string): Promise<void> { if (N) return N.set(key, value); const db = await idb(); await new Promise<void>(ok => { const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').put(value, key); t.oncomplete = () => ok(); t.onerror = () => ok(); }); },
  onMenu(fn: (cmd: string) => void) { N?.onMenu(fn); }, onClose(fn: (save: boolean) => void) { N?.onClose(fn); }, startFile: () => (N ? N.startFile() : Promise.resolve(null)), onFile(fn: (f: Picked) => void) { N?.onFile(fn); }, close() { N?.close(); }, title(t: string, dirty: boolean) { if (N) N.title(t, dirty); else document.title = `${dirty ? '• ' : ''}${t} – AvatarLab`; },
};

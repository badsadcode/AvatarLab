import { Clapperboard, Paintbrush, Copy, Download, FilePlus2, Gamepad2, FolderOpen, Keyboard, LayoutGrid, PersonStanding, Plus, Redo2, Save, SaveAll, Scissors, Shirt, SlidersHorizontal, Smile, Swords, SwatchBook, Undo2, Upload, Users, X } from 'lucide-react';
import { Component, useEffect, type ReactNode } from 'react';
import { addCharacter, autosave, flush, openFile, loadPresets, newProject, openProject, randomize, removeCharacter, removeItem, restore, saveProject, selectCharacter } from './actions';
import { loadData, toggleYard, vp } from './engine';
import { platform } from './platform';
import { get, member, redo, set, undo, useApp, type Tab } from './store';
import { Body, Face, Hair, Library, Skin } from './panels/Create';
import { Animate, Gear, Outfit } from './panels/Wear';
import { Paint } from './panels/Paint';
import { setBrush } from './painting';
import { Tweak } from './panels/Tweak';
import { loadMine } from './mine';
import { reset } from './tweaking';
import { Inspector } from './panels/Inspector';
import { ExportDialog, ImportDialog, KeysDialog } from './panels/Dialogs';
import { CrowdDialog } from './panels/Crowd';
import { Stage, stepFrame, toggle, toggleFind, view } from './panels/Stage';
import { Btn, IconBtn, Popover, cx, thumb } from './ui';

const TABS: [Tab, string, any, () => ReactNode][] = [['library', 'Library', LayoutGrid, Library], ['body', 'Body', PersonStanding, Body], ['face', 'Face', Smile, Face], ['skin', 'Skin', SwatchBook, Skin], ['hair', 'Hair', Scissors, Hair], ['outfit', 'Outfit', Shirt, Outfit], ['gear', 'Gear', Swords, Gear], ['paint', 'Paint', Paintbrush, Paint], ['animate', 'Animate', Clapperboard, Animate], ['tweak', 'Tweak', SlidersHorizontal, Tweak]];
export const commands: Record<string, () => void> = { new: () => newProject(), open: () => void openProject(), save: () => void saveProject(), saveAs: () => void saveProject(true), import: () => set({ dialog: 'import' }), export: () => set({ dialog: 'export' }), crowd: () => set({ dialog: 'crowd' }), undo, redo, keys: () => set({ dialog: 'keys' }) };

function keys(e: KeyboardEvent) {
  const t = e.target as HTMLElement, typing = (t.tagName === 'INPUT' && !['range', 'checkbox', 'color'].includes((t as HTMLInputElement).type)) || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA', mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), s = get();
  if (mod) { const c = ({ z: e.shiftKey ? 'redo' : 'undo', y: 'redo', s: e.shiftKey ? 'saveAs' : 'save', o: 'open', n: 'new', e: 'export' } as Record<string, string>)[k]; if (c && !(typing && 'zy'.includes(k)) && !(s.dialog && c !== 'undo' && c !== 'redo')) { e.preventDefault(); commands[c](); } return; }
  if (typing || s.dialog || e.altKey) return; const range = t.tagName === 'INPUT' && (t as HTMLInputElement).type === 'range';
  const m: Record<string, () => void> = { r: () => randomize(), '1': () => vp.view('front'), '2': () => vp.view('left'), '3': () => vp.view('back'), '4': () => vp.view('top'), '5': () => vp.view('three'), f: () => vp.view('face'), o: () => view({ ortho: !s.view.ortho }), w: () => view({ wireOverlay: !s.view.wireOverlay }), k: () => view({ skeleton: !s.view.skeleton, joints: !s.view.skeleton }), g: () => view({ grid: !s.view.grid }), delete: () => s.selected && removeItem(s.selected), c: () => view({ shading: s.view.shading === 'clay' ? 'pbr' : 'clay' }), i: () => toggleFind(), escape: () => (s.finding ? toggleFind() : set({ selected: null, found: null })), p: () => toggleYard() };
  if (s.tab === 'tweak' && s.doc.draft) { m.b = () => set({ compare: true }); m.m = () => set({ mode: s.mode === 'move' ? 'both' : 'move' }); m.t = () => set({ mode: s.mode === 'turn' ? 'both' : 'turn' }); if (s.handle) { m.delete = () => reset(s.handle); const esc = m.escape; m.escape = () => (s.finding ? esc() : set({ handle: null })); } }
  if (s.tab === 'paint') { const b = s.brush, size = (k: number) => setBrush({ size: Math.min(0.12, Math.max(0.002, b.size * k)) }); m['['] = () => size(1 / 1.2); m[']'] = () => size(1.2); m.e = () => setBrush({ erase: !b.erase }); if (b.dropper) m.escape = () => setBrush({ dropper: false }); }
  if (s.yard) { for (const x of Object.keys(m)) if (!['p', 'r', 'w', 'k', 'g', 'o'].includes(x)) delete m[x]; delete m.r; delete m.w; m.escape = () => (s.yardPanel ? set({ yardPanel: false }) : toggleYard(false)); if (m[k]) { e.preventDefault(); m[k](); } return; }
  if (!range) { m.arrowleft = () => stepFrame(-1); m.arrowright = () => stepFrame(1); } if (t.tagName !== 'BUTTON' || t === clicked) m[' '] = toggle; if (m[k]) { e.preventDefault(); m[k](); }
}
/** the button last used with the mouse: Space plays and pauses then, and does not press it again. Whoever goes on with Tab presses buttons with Space as usual */
let clicked: Element | null = null;
const click = (e: PointerEvent) => { clicked = (e.target as Element).closest?.('button') ?? null; }, unclick = (e: KeyboardEvent) => { if (e.key === 'Tab') clicked = null; };
/** the original is shown for as long as B is down */
const letGo = () => { if (get().compare) set({ compare: false }); };
class Guard extends Component<{ children: ReactNode }, { err?: Error }> { state: { err?: Error } = {}; static getDerivedStateFromError(err: Error) { return { err }; } render() { return this.state.err ? <div className="boom"><h2>Something broke</h2><p>{this.state.err.message}</p><p>Your work is autosaved. Undo the last change if it keeps happening.</p><Btn kind="primary" onClick={() => { undo(); this.setState({ err: undefined }); }}>Undo and continue</Btn></div> : this.props.children; } }

function Top() {
  const s = useApp(), M = ({ i: I, c, l, k }: any) => <button onClick={commands[c]}><I size={15} /><span>{l}</span><kbd>{k}</kbd></button>;
  return <header className="top"><div className="brand"><svg width="22" height="22" viewBox="0 0 22 22" aria-hidden><path d="M7 2h8l2 3v5l-3 3H8l-3-3V5z" fill="var(--ac)" /><path d="M3 20l3-5h10l3 5z" fill="var(--tx2)" /><path d="M8 6h2v2H8zM12 6h2v2h-2z" fill="#1b1c1f" /></svg><b>AvatarLab</b></div>
    <Popover button={(o, on) => <button className={cx('proj', on && 'on')} onClick={o}>{s.projectName}{s.dirty && <i title="Unsaved changes" />}</button>}>{close => <div className="menu" onClick={close}><M i={FilePlus2} c="new" l="New project" k="Ctrl N" /><M i={FolderOpen} c="open" l="Open…" k="Ctrl O" /><M i={Save} c="save" l="Save" k="Ctrl S" /><M i={SaveAll} c="saveAs" l="Save as…" k="Ctrl ⇧ S" /><hr /><M i={Upload} c="import" l="Import clothing or gear…" k="" /><M i={Users} c="crowd" l="Make a crowd…" k="" /><M i={Keyboard} c="keys" l="Shortcuts" k="" /></div>}</Popover>
    <IconBtn icon={Undo2} label={s.past.length ? 'Undo ' + s.past.at(-1)!.label.toLowerCase() : 'Undo'} disabled={!s.past.length} onClick={undo} /><IconBtn icon={Redo2} label={s.future.length ? 'Redo ' + s.future.at(-1)!.label.toLowerCase() : 'Redo'} disabled={!s.future.length} onClick={redo} />
    <div className="cast" role="group" aria-label="Characters in this project">{s.doc.cast.map(m => { const on = m.id === member(s.doc).id; return <div key={m.id} className={cx('ch', on && 'on')}><button onClick={() => !on && selectCharacter(m.id)} title={m.recipe.name}>{m.thumb ? <img src={m.thumb} alt="" /> : <img src={thumb('arch', m.recipe.archetype)} alt="" />}<span>{m.recipe.name}</span></button>{on && s.doc.cast.length > 1 && <IconBtn icon={X} size={12} label="Remove from project" onClick={() => removeCharacter(m.id)} />}</div>; })}<IconBtn icon={Plus} label="Add a new character" onClick={() => addCharacter()} /><IconBtn icon={Copy} label="Duplicate this character" onClick={() => addCharacter(member(s.doc).recipe)} /></div>
    <Btn icon={Users} onClick={commands.crowd} title="Many different people in one export, sharing their animations">Crowd</Btn><Btn icon={Gamepad2} onClick={() => toggleYard()} title={s.yard ? 'Leave the playground (P)' : 'Walk, jump and fight with this character (P)'}>{s.yard ? 'Editor' : 'Play'}</Btn><Btn icon={Download} kind="primary" onClick={() => set({ dialog: 'export' })} title="Ctrl E">Export</Btn></header>;
}
function Toasts() { const t = useApp(s => s.toasts); return <div className="toasts" role="status">{t.map(x => <div key={x.id} className={x.kind}><span>{x.text}</span>{x.action && <button onClick={() => { x.action!.run(); set({ toasts: get().toasts.filter(y => y.id !== x.id) }); }}>{x.action.label}</button>}</div>)}</div>; }

export function App() {
  const ready = useApp(s => s.ready), tab = useApp(s => s.tab), dialog = useApp(s => s.dialog), yard = useApp(s => s.yard), side = useApp(s => s.yardPanel);
  useEffect(() => { let once = true; void (async () => { try { await loadData(); await loadPresets(); await loadMine(); const f = await platform.startFile(); if (!(await restore())) newProject(false); if (f) openFile(f); if (once) set({ ready: true }); } catch (e) { console.error(e); const el = document.querySelector('.boot p'); if (el) el.textContent = 'The character data could not be loaded. Reinstall the app or check the data folder.'; } })();
    addEventListener('pointerdown', click, true); addEventListener('keydown', unclick, true); addEventListener('keydown', keys); addEventListener('keyup', letGo); addEventListener('blur', letGo); platform.onMenu(c => commands[c]?.()); platform.onClose(save => { void (async () => { if (save && !(await saveProject())) return; await flush().catch(() => {}); platform.close(); })(); }); platform.onFile(f => openFile(f));
    const un = useApp.subscribe((s, o) => { if (s.doc !== o.doc || s.exportClips !== o.exportClips || s.dirty !== o.dirty) autosave(); if (s.projectName !== o.projectName || s.dirty !== o.dirty) platform.title(s.projectName, s.dirty); }); return () => { once = false; removeEventListener('pointerdown', click, true); removeEventListener('keydown', unclick, true); removeEventListener('keydown', keys); removeEventListener('keyup', letGo); removeEventListener('blur', letGo); un(); }; }, []);
  if (!ready) return <div className="boot"><p>Loading AvatarLab…</p></div>; const P = TABS.find(t => t[0] === tab)!;
  return <Guard><Top /><main><nav className="rail" aria-label="Sections">{TABS.map(([k, l, I]) => <button key={k} className={cx(k === tab && (!yard || side) && 'on')} aria-current={k === tab} onClick={() => set({ tab: k, yardPanel: !(yard && side && k === tab) })}><I size={19} /><span>{l}</span></button>)}</nav>{(!yard || side) && <aside className="panel" aria-label={P[1]} key={tab}>{(() => { const C = P[3]; return <C />; })()}</aside>}<Stage />{!yard && <Inspector />}</main>{dialog === 'export' && <ExportDialog />}{dialog === 'crowd' && <CrowdDialog />}{dialog === 'import' && <ImportDialog />}{dialog === 'keys' && <KeysDialog />}<Toasts /></Guard>;
}

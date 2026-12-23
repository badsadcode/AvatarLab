/** The crowd window: say how many of whom, look at them, swap the ones you don't like, export them all at once. */
import { CircleCheck, Dices, Download, FolderOpen, Minus, Plus, RefreshCw, Upload, UserPlus, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { ARCHETYPE, ARCHETYPES, ARCH_CATS } from '../../core/archetypes';
import { CLIP } from '../../core/clips';
import { DEFAULT_CROWD, MAX_CROWD, crowdSize, framesOf, people, type CrowdSetup, type Person } from '../../core/crowd';
import type { CrowdOptions } from '../../export/crowd';
import { DEFAULT_EXPORT, ENGINES, type OutFile } from '../../export/exporter';
import { safe } from '../../export/names';
import { addCharacter, newSeed } from '../actions';
import { crowdFrames, crowdPortrait, runCrowd, toggleYard } from '../engine';
import { isDesktop, platform } from '../platform';
import { get, member, set, toast } from '../store';
import { Btn, IconBtn, Modal, Section, Seg, Select, Toggle, cx, thumb } from '../ui';
import { STYLES } from './Create';
import { ClipPicker, LODS, kb } from './Dialogs';

interface Choices { engine: string; clips: string[]; textures: CrowdOptions['textures']; textureSize: number; fps: number; rootMotion: boolean; grips: boolean; sockets: boolean; expressions: boolean; lod: string }
const CHOICES: Choices = { engine: 'godot', clips: ['idle', 'idle_relaxed', 'idle_lookaround', 'pockets_idle', 'phone_text', 'talk', 'listen_talk', 'wave', 'walk', 'run', 'run_scared', 'cower', 'sit_chair'], textures: 'palette', textureSize: 512, fps: 30, rootMotion: false, grips: false, sockets: true, expressions: false, lod: 'none' };

/** a crowd file, or whatever was stored, cleaned up so that nothing odd gets through */
function readSetup(x: any): CrowdSetup | null {
  if (!Array.isArray(x?.rows)) return null; const rows = x.rows.filter((r: any) => ARCHETYPE[r?.type] && Number.isFinite(r.count)).map((r: any) => ({ type: r.type, count: Math.max(1, Math.min(MAX_CROWD, Math.round(r.count))) })); if (!rows.length) return null;
  return { name: typeof x.name === 'string' ? x.name : 'Crowd', seed: Number.isFinite(x.seed) ? x.seed : 1, style: STYLES.some(t => t[0] === x.style) ? x.style : 'chunky', rows, women: ['usual', 'half', 'only', 'none'].includes(x.women) ? x.women : 'usual', gear: x.gear !== false, sizes: x.sizes !== false, swaps: Object.fromEntries(Object.entries(x.swaps ?? {}).filter(([, n]) => Number.isFinite(n))) as Record<string, number> };
}
const pictures = new Map<string, string>(); // drawn portraits, by recipe

export function CrowdDialog() {
  const [s, setS] = useState<CrowdSetup | null>(null), [c, setC] = useState<Choices>(CHOICES), [busy, setBusy] = useState<{ text: string; f: number } | null>(null), [done, setDone] = useState<{ path: string; files: OutFile[] } | null>(null), [, redraw] = useState(0);
  useEffect(() => { toggleYard(false); void platform.get('crowd').then(t => { let x: any = {}; try { x = JSON.parse(t ?? '{}'); } catch { /* start fresh */ } setC({ ...CHOICES, ...x.choices, clips: (x.choices?.clips ?? CHOICES.clips).filter((i: string) => CLIP[i]) }); setS(readSetup(x.setup) ?? { ...DEFAULT_CROWD, seed: newSeed(), style: member()!.recipe.style }); }); }, []);
  const list = useMemo(() => (s ? people(s) : []), [s]), frames = useMemo(() => framesOf(list), [list]), keys = useMemo(() => list.map(p => JSON.stringify(p.recipe)), [list]);
  // portraits are drawn one by one in the background; a changed setup starts over with those it has not seen yet
  useEffect(() => {
    if (busy || !list.length) return; let on = true; const rigs = crowdFrames(frames);
    void (async () => { for (let i = 0; i < list.length && on; i++) { if (pictures.has(keys[i])) continue; await new Promise(ok => setTimeout(ok, 0)); if (!on) return; try { pictures.set(keys[i], crowdPortrait(list[i], rigs)); } catch (e) { console.error(e); pictures.set(keys[i], ''); } redraw(n => n + 1); } if (on && pictures.size > 400) for (const k of [...pictures.keys()].slice(0, pictures.size - 300)) if (!keys.includes(k)) pictures.delete(k); })();
    return () => { on = false; };
  }, [keys, busy]);
  if (!s) return null;
  const up = (p: Partial<CrowdSetup>) => { setS({ ...s, ...p }); setDone(null); }, opt = (p: Partial<Choices>) => { setC({ ...c, ...p }); setDone(null); }, total = crowdSize(s), full = total >= MAX_CROWD, keep = () => platform.set('crowd', JSON.stringify({ setup: s, choices: c })), close = () => { if (busy) return; void keep(); set({ dialog: null }); };
  const row = (i: number, p: Partial<CrowdSetup['rows'][0]>) => { const n = Math.max(1, Math.min(MAX_CROWD - total + s.rows[i].count, Math.round(p.count ?? s.rows[i].count))); up({ rows: s.rows.map((r, k) => (k === i ? { ...r, ...p, count: n } : r)) }); }, spare = ARCHETYPES.filter(a => !s.rows.some(r => r.type === a.id));
  const swap = (p: Person) => up({ swaps: { ...s.swaps, [p.key]: (s.swaps[p.key] ?? 0) + 1 } });
  const load = async () => { const [f] = await platform.pick('Crowd', ['json']); if (!f) return; try { const x = readSetup(JSON.parse(new TextDecoder().decode(f.bytes)).setup); if (!x) throw 0; up(x); } catch { toast('That is not a crowd file. Pick the .crowd.json from an earlier export.', 'error'); } };
  const go = async () => {
    void keep(); const folder = isDesktop ? await platform.folder() : null; if (isDesktop && !folder) return; setBusy({ text: 'Starting', f: 0 });
    try {
      const e = { ...DEFAULT_EXPORT, ...ENGINES[c.engine].set }, o: CrowdOptions = { format: e.format, bones: e.bones, bindPose: e.bindPose, normalY: e.normalY, looseTextures: e.looseTextures, speed: 1, sockets: c.sockets, expressions: c.expressions, fps: c.fps, rootMotion: c.rootMotion, grips: c.grips, textures: c.textures, textureSize: c.textureSize, lods: LODS[c.lod][1] };
      const files = await runCrowd(s, o, c.clips, (text, f) => setBusy({ text, f })), p = await platform.exportFiles(files, safe(s.name || 'Crowd'), folder); if (p) setDone({ path: p, files });
    } catch (e) { console.error(e); toast('Export failed: ' + (e as Error).message, 'error'); } setBusy(null);
  };
  return <Modal title="Make a crowd" w={1080} onClose={close} footer={busy ? <div className="prog"><span>{busy.text}</span><i><b style={{ width: busy.f * 100 + '%' }} /></i></div> : done ? <><span className="ok"><CircleCheck size={16} /> {list.length} people in {done.files.length} files, {kb(done.files.reduce((a, f) => a + f.bytes.length, 0))}</span>{isDesktop && <Btn icon={FolderOpen} onClick={() => platform.reveal(done.path)}>Show in folder</Btn>}<Btn onClick={() => void go()}>Export again</Btn><Btn kind="primary" onClick={close}>Done</Btn></> : <><span className="hint">{list.length} people, {frames.length} shared skeleton{frames.length === 1 ? '' : 's'}: {frames.map(f => f.label).join(', ')}. {isDesktop ? 'You choose the folder next.' : 'Files download as a zip.'}</span><Btn onClick={close}>Close</Btn><Btn kind="primary" icon={Download} disabled={!list.length} onClick={() => void go()}>Export crowd</Btn></>}>
    <fieldset className="crowd" disabled={!!busy}><div>
      <Section title={`Who (${total})`} extra={<IconBtn icon={Upload} label="Open an exported crowd (.crowd.json)" onClick={() => void load()} />}>
        <label className="fld"><span>Name</span><input value={s.name} onChange={e => up({ name: e.target.value })} /></label>
        {s.rows.map((r, i) => <div className="crow" key={r.type}><img src={thumb('arch', r.type)} alt="" /><select aria-label="Type" value={r.type} onChange={e => row(i, { type: e.target.value })}>{ARCH_CATS.map(g => { const l = ARCHETYPES.filter(a => a.cat === g && (a.id === r.type || spare.includes(a))); return l.length ? <optgroup key={g} label={g}>{l.map(a => <option key={a.id} value={a.id}>{a.label}</option>)}</optgroup> : null; })}</select><IconBtn icon={Minus} size={13} label="One fewer" disabled={r.count < 2} onClick={() => row(i, { count: r.count - 1 })} /><input type="number" min={1} max={MAX_CROWD} aria-label="How many" value={r.count} onChange={e => row(i, { count: +e.target.value || 1 })} /><IconBtn icon={Plus} size={13} label="One more" disabled={full} onClick={() => row(i, { count: r.count + 1 })} /><IconBtn icon={X} size={13} label="Remove this type" disabled={s.rows.length < 2} onClick={() => up({ rows: s.rows.filter((_, k) => k !== i) })} /></div>)}
        <Btn icon={Plus} wide disabled={full || !spare.length} onClick={() => up({ rows: [...s.rows, { type: spare[0].id, count: Math.min(4, MAX_CROWD - total) }] })}>Add a type</Btn>{full && <p className="hint">{MAX_CROWD} people is the most for one crowd.</p>}</Section>
      <Section title="How they look"><Seg label="Style" value={s.style} options={STYLES} onChange={v => up({ style: v })} /><Select label="Women and men" value={s.women} options={{ usual: 'As usual for the type', half: 'Half and half', only: 'Only women', none: 'Only men' }} onChange={v => up({ women: v })} /><Toggle label="Different heights" hint="Same skeleton at another size, so the animations still fit" on={s.sizes} onChange={v => up({ sizes: v })} /><Toggle label="Things in their hands" hint="Separate meshes, so the game can hide them" on={s.gear} onChange={v => up({ gear: v })} /></Section>
      <Section title="Export for"><Seg label="Engine" value={c.engine} options={Object.entries(ENGINES).map(([k, e]) => [k, e.label.split(/ [\d/]| Engine/)[0], e.hint])} onChange={v => opt({ engine: v })} /><Seg label="Textures" value={c.textures} options={[['palette', 'Colours only'], ['atlas', 'Own texture each']]} onChange={v => opt({ textures: v })} /><p className="hint">{c.textures === 'palette' ? 'One tiny texture for everybody. Lightest for the game.' : 'Fabric, skin and wear painted in, but every person brings a set of maps.'}</p>{c.textures === 'atlas' && <Select label="Size" value={String(c.textureSize)} options={{ 256: '256 px', 512: '512 px', 1024: '1024 px', 2048: '2048 px' }} onChange={v => opt({ textureSize: +v })} />}<Select label="Levels of detail" value={c.lod} options={Object.fromEntries(Object.entries(LODS).map(([k, [l]]) => [k, l]))} onChange={v => opt({ lod: v })} /></Section>
      <Section title={`Animations (${c.clips.length})`} open={false}><p className="hint">Written once per shared skeleton, not once per person.</p><ClipPicker picks={c.clips} put={l => opt({ clips: l })} /><div className="two"><Select label="Frame rate" value={String(c.fps)} options={{ 24: '24 fps', 30: '30 fps', 60: '60 fps' }} onChange={v => opt({ fps: +v })} /><Toggle label="Root motion" hint="Walks travel forward" on={c.rootMotion} onChange={v => opt({ rootMotion: v })} /><Toggle label="Attachment sockets" on={c.sockets} onChange={v => opt({ sockets: v })} /><Toggle label="Facial expressions" hint="13 blend shapes on a face mesh of its own" on={c.expressions} onChange={v => opt({ expressions: v })} /><Toggle label="Grip poses" hint="For weapons your game adds" on={c.grips} onChange={v => opt({ grips: v })} /></div></Section>
    </div><div className="faces"><header><span className="hint">Hover a person to swap them or to open them in the editor.</span><Btn icon={Dices} onClick={() => up({ seed: newSeed(), swaps: {} })}>All new people</Btn></header>
      <div className="lineup">{list.map((p, i) => { const pic = pictures.get(keys[i]); return <figure key={p.key} title={`${p.recipe.name}, ${Math.round(p.recipe.macro.height * p.scale)} cm`}><div className={cx(!pic && 'wait')}>{pic && <img src={pic} alt="" style={{ height: Math.min(1, (p.recipe.macro.height * p.scale) / 205) * 100 + '%' }} />}</div><figcaption>{p.recipe.name}</figcaption><span className="cb"><IconBtn icon={RefreshCw} size={13} label="Somebody else" onClick={() => swap(p)} /><IconBtn icon={UserPlus} size={13} label="Add to the project, to edit" onClick={() => { addCharacter({ ...p.recipe, macro: { ...p.recipe.macro, height: Math.round(p.recipe.macro.height * p.scale) } }, p.recipe.name); toast(`${p.recipe.name} is in the project now.`); }} /></span></figure>; })}</div></div></fieldset></Modal>;
}

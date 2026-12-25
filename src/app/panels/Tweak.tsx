/** Tweak: change an animation by hand and keep it as one of your own. The handles on the body are in tweaking.ts. */
import { Clock, Copy, Gauge, Hand, FlipHorizontal2, Ghost, Move3d, Plus, Rotate3d, RotateCcw, Save, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { CLIP, CLIPS, catsNow } from '../../core/clips';
import { channels, HANDLES, isHold, MINE, tweakable, type Handle } from '../../core/tweak';
import { onTick, play } from '../engine';
import { remove } from '../mine';
import { set, useApp, type Draft } from '../store';
import { addBeat, addMoment, beatNow, begin, changed, close, DRAFT, dragged, dropBeat, dropLayer, force, lasts, layerNow, mirror, pickBeat, pickLayer, placeMark, rename, reset, save, savedAs, setBeat, setChannel, setMoment, setTempo, span, touched, when } from '../tweaking';
import { Btn, Card, Chips, cx, hit, IconBtn, SearchBox, Section, Seg, Slider, thumb, Toggle } from '../ui';

/** the picture of an animation; own ones borrow that of the original */
export const clipThumb = (id: string) => thumb('clip', CLIP[id]?.from ?? id);

export function Tweak() { const d = useApp(s => s.doc.draft); return d && CLIP[DRAFT] ? <Work d={d} /> : <Choose />; }

function Choose() {
  const cur = useApp(s => s.clip), owns = useApp(s => s.owns), [q, setQ] = useState(''), [cat, setCat] = useState('All'), list = CLIPS.filter(c => tweakable(c) && (cat === 'All' || c.cat === cat) && hit(q, c.label, c.tags, c.cat, c.id)), c = CLIP[cur];
  return <><div className="pad tight"><p className="hint">Pick an animation, move hands, feet, elbows and knees the way you like, and save it as your own. The original stays as it is.</p>
    {c && (c.from || tweakable(c)) && <Btn icon={SlidersHorizontal} kind="primary" wide onClick={() => begin(c.id)}>Tweak “{c.label}”</Btn>}</div>
    {owns.length > 0 && <div className="own"><h4>My animations</h4>{owns.map(o => <div key={o.id} className="li"><button className="lnk grow" title={`Made from ${CLIP[o.from]?.label}`} onClick={() => play(o.id)}><b>{o.name}</b></button><button className="lnk" onClick={() => begin(o.id)}>Tweak</button><button className="lnk" aria-label={'Remove ' + o.name} onClick={() => remove(o.id)}><Trash2 size={13} /></button></div>)}</div>}
    <div className="pad tight"><SearchBox value={q} onChange={setQ} placeholder="Search for one to start from" /><Chips value={cat} options={catsNow().filter(x => x !== MINE && x !== 'Two people')} onChange={setCat} /></div>
    <div className="grid three">{list.map(x => <Card key={x.id} img={thumb('clip', x.id)} label={x.label} sub={`${x.dur.toFixed(1)} s${x.loop ? ', loops' : ''}`} on={x.id === cur} onClick={() => begin(x.id)} />)}{!list.length && <p className="empty">No animation matches.</p>}</div></>;
}

const PAIRS: [Handle, Handle | null][] = [['head', null], ['chest', null], ['hips', null], ['hand_l', 'hand_r'], ['elbow_l', 'elbow_r'], ['fingers_l', 'fingers_r'], ['foot_l', 'foot_r'], ['knee_l', 'knee_r']];
function Work({ d }: { d: Draft }) {
  const h = useApp(s => s.handle), mode = useApp(s => s.mode), ghost = useApp(s => s.ghost), compare = useApp(s => s.compare), playing = useApp(s => s.playing), picked = useApp(s => s.layer), clip = useApp(s => s.clip); useApp(s => s.owns); useApp(s => s.beat); useApp(s => s.stats);
  const l = d.layers.find(x => x.id === picked) ?? d.layers[0], dur = CLIP[DRAFT].dur, mine = savedAs(d), clean = !!savedAs(d, true), away = useAway(), K = h && HANDLES[h], b = beatNow(), src = CLIP[DRAFT].pace?.of.dur ?? dur;
  const pickHandle = (x: Handle) => set({ handle: x === h ? null : x, playing: false }), dot = (x: Handle) => <button key={x} className={cx('pt', x === h && 'on', touched(l, x) && 'set')} aria-pressed={x === h} onClick={() => pickHandle(x)}>{HANDLES[x].label}</button>;
  return <><div className="pad tight"><label className="fld"><span>Name</span><input value={d.name} maxLength={80} onChange={e => rename(e.target.value)} /></label><p className="hint">Made from “{CLIP[d.from]?.label}”, which stays as it is.{clean ? ' Saved.' : mine ? ' There are changes you have not saved.' : ''}</p>
    <div className="two"><Btn icon={Save} kind="primary" disabled={clean || !changed(d)} onClick={() => save()}>{mine ? 'Save changes' : 'Save as my own'}</Btn>{mine ? <Btn icon={Copy} onClick={() => save(true)} title="Keeps the saved one and makes another">Save as new</Btn> : <Btn icon={X} onClick={close}>Close</Btn>}</div>{mine && <Btn icon={X} wide onClick={close}>Close</Btn>}</div>
    {clip !== DRAFT && <div className="pad tight"><Btn icon={SlidersHorizontal} wide onClick={() => play(DRAFT)}>Back to “{d.name}”</Btn></div>}
    <Section title="When"><div className="chips">{d.layers.map(x => <button key={x.id} className={cx(x === l && 'on')} aria-pressed={x === l} onClick={() => pickLayer(x.id)}>{x.at === null ? 'Whole animation' : `At ${when(x.at).toFixed(2)} s`}</button>)}<button onClick={addMoment} title="A change that is there at this moment and fades out around it. Its mark on the timeline can be dragged"><Plus size={12} /> Moment here</button></div>
      {l.at !== null ? <><Slider label="Moment" value={when(l.at)} min={0} max={dur} step={0.01} def={when(l.at)} unit=" s" fmt={v => v.toFixed(2)} onChange={v => placeMark(l.id, v / dur)} /><Slider label="Fades over" value={l.reach * src} min={0.02 * src} max={0.5 * src} step={0.01} def={0.15 * src} unit=" s" fmt={v => v.toFixed(2)} onChange={v => setMoment({ reach: v / src })} /><button className="lnk" onClick={() => dropLayer(l.id)}><Trash2 size={12} /> Remove this moment</button></> : <p className="hint">Changes hold from start to end. Stop somewhere and add a moment to change only that spot.</p>}</Section>
    <Section title="What">
      {playing ? <p className="note"><Clock size={13} /> Pause to see the handles (Space).</p> : away && <p className="note"><Clock size={13} /> You are away from this moment. <button className="lnk" onClick={() => pickLayer(l.id)}>Go there</button></p>}
      <div className="pts">{PAIRS.map(([a, b]) => <div key={a}>{dot(a)}{b && dot(b)}</div>)}</div>
      {h && K ? <>{K.move && K.turn && <Seg label="Handle" value={mode} options={[['move', <><Move3d size={13} /> Move</>, 'Drag the dot or the arrows (M)'], ['turn', <><Rotate3d size={13} /> Turn</>, 'Drag the rings (T)']]} onChange={m => set({ mode: m })} />}
        <Fine h={h} d={l.d} mode={K.move && K.turn ? mode : K.move ? 'move' : 'turn'} />
        <div className="row"><button className="lnk" disabled={!touched(l, h)} onClick={() => reset(h)}><RotateCcw size={12} /> Reset {K.label.toLowerCase()}</button>{/_[lr]$/.test(h) && <button className="lnk" title={K.curl ? 'The same fingers on the other hand' : /hand|elbow/.test(h) ? 'Hand and elbow together' : 'Foot and knee together'} onClick={() => mirror(h)}><FlipHorizontal2 size={12} /> Copy to the other side</button>}</div></> : <p className="hint">Click a dot on the body, or a name here, then drag. The diamonds steer elbows and knees.</p>}</Section>
    <Section title="Timing"><Slider label="Overall" value={d.tempo ?? 1} min={0.25} max={3} step={0.05} def={1} unit="×" fmt={v => v.toFixed(2)} onChange={setTempo} />
      <div className="chips">{d.beats?.map(x => <button key={x.id} className={cx(x === b && 'on')} aria-pressed={x === b} onClick={() => pickBeat(x.id)}>{isHold(x) ? 'Hold' : x.k > 1 ? 'Slower' : 'Faster'} at {when(x.at).toFixed(2)} s</button>)}<button onClick={() => addBeat(true)} title="The pose at this moment stays for a while"><Hand size={12} /> Hold here</button><button onClick={() => addBeat(false)} title="Slower or faster around this moment only"><Gauge size={12} /> Speed here</button></div>
      {b ? <><Slider label="Moment" value={when(b.at)} min={0} max={dur} step={0.01} def={when(b.at)} unit=" s" fmt={v => v.toFixed(2)} onChange={v => placeMark(b.id, v / dur)} />{isHold(b) ? <Slider label="Lasts" value={lasts(b)} min={0.05} max={3} step={0.05} def={0.3} unit=" s" fmt={v => v.toFixed(2)} onChange={v => setBeat({ s: v })} /> : <><Slider label="Speed there" value={1 / b.k} min={0.2} max={4} step={0.05} def={0.5} unit="×" fmt={v => v.toFixed(2)} onChange={v => setBeat({ k: 1 / v })} /><Slider label="Fades over" value={b.reach * src} min={0.05 * src} max={0.5 * src} step={0.01} def={0.15 * src} unit=" s" fmt={v => v.toFixed(2)} onChange={v => setBeat({ reach: v / src })} /></>}<button className="lnk" onClick={() => dropBeat(b.id)}><Trash2 size={12} /> Remove this change</button></> : <p className="hint">Stop somewhere to hold that pose, or to slow down or speed up around it. {src.toFixed(2)} s in the original{Math.abs(dur - src) > 0.005 ? `, ${dur.toFixed(2)} s now` : ''}.</p>}</Section>
    <Section title="Compare"><Toggle label="Show the original as a ghost" on={ghost} onChange={v => set({ ghost: v })} /><button className={cx('btn wide', compare && 'primary')} onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); set({ compare: true }); }} onPointerUp={() => set({ compare: false })} onPointerCancel={() => set({ compare: false })}><Ghost size={15} /><span>Hold to see the original (B)</span></button><button className="lnk" disabled={!Object.keys(l.d).length} onClick={() => reset(null)}><RotateCcw size={12} /> Reset everything {l.at === null ? 'here' : 'in this moment'}</button></Section></>;
}
/** is the playhead where the chosen layer does next to nothing? */
function useAway() { const calc = () => { const l = layerNow(); return !!l && l.at !== null && force() < 0.25; }, [a, put] = useState(calc), layer = useApp(s => s.layer), doc = useApp(s => s.doc); useEffect(() => { const f = () => put(calc()); f(); return onTick(f); }, [layer, doc]); return a; }

/** the same changes as numbers, for small steps */
function Fine({ h, d: still, mode }: { h: Handle; d: Record<string, number>; mode: 'move' | 'turn' }) {
  const [moving, put] = useState<Record<string, number> | null>(null), d = moving ?? still; useEffect(() => onTick(() => put(dragged()?.d ?? null)), []);
  const names: Record<string, string> = { x: 'Left / right', y: 'Up / down', z: 'Forward / back', rx: 'Nod', ry: 'Twist', rz: 'Tilt', a: 'Outwards / inwards', c: 'Three fingers', i: 'Index finger', t: 'Thumb', s: 'Together / apart' }, curl = HANDLES[h].curl, ks = channels(h).filter(k => { if (curl) return true; const c = k.split('.')[1]; return c === 'a' || (mode === 'move') === (c.length === 1); }), m = span(h) * 100;
  return <>{curl && <p className="hint">To the right closes, to the left opens.</p>}{ks.map(k => { const c = k.split('.')[1], long = !curl && c.length === 1 && c !== 'a', f = long ? m : curl ? 100 : 1, top = curl ? 100 : long ? 40 : c === 'a' ? 120 : 90, v = (d[k] ?? 0) * f; return <Slider key={k} label={names[c]} value={v} min={-top} max={top} step={long ? 0.5 : 1} def={0} unit={curl ? '%' : long ? ' cm' : '°'} fmt={x => (long ? x.toFixed(1) : String(Math.round(x)))} onChange={x => setChannel(k, x / f)} />; })}</>;
}

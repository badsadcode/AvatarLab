/** Viewport overlays, view options and the timeline. */
import { Bone, Camera, ChevronLeft, ChevronRight, Crosshair, Download, Grid3x3, Lightbulb, Pause, Play, Repeat, SkipBack, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { CLIP } from '../../core/clips';
import { safe } from '../../export/names';
import { ENVIRONMENTS, type ViewOptions } from '../../view/viewport';
import { exportClip } from '../actions';
import { hasProps } from '../../core/props';
import { built, clock, goTo, onTick, seek, start, vp } from '../engine';
import { isHold, tweakable } from '../../core/tweak';
import { find } from '../find';
import { begin, DRAFT, grab, pickBeat, pickLayer, placeMark, when } from '../tweaking';
import { platform } from '../platform';
import { toast, get, recipe, set, useApp } from '../store';
import { PlayHud } from './Play';
import { IconBtn, cx, Popover, Seg, Select, Slider, Toggle } from '../ui';

export const view = (p: Partial<ViewOptions>) => set({ view: { ...get().view, ...p } });
const png = async (w: number, h: number) => { const u = vp.screenshot(w, h, false), b = Uint8Array.from(atob(u.split(',')[1]), c => c.charCodeAt(0)); await platform.save(null, safe(recipe().name) + '.png', b, 'PNG image', 'png').catch((e: Error) => toast('Could not save the picture: ' + e.message, 'error')); };
export function Stage() {
  const cv = useRef<HTMLCanvasElement>(null), v = useApp(s => s.view), yard = useApp(s => s.yard), st = useApp(s => s.stats), finding = useApp(s => s.finding), fps = useRef<HTMLSpanElement>(null), [noGl, setNoGl] = useState(false);
  useEffect(() => { if (!document.createElement('canvas').getContext('webgl2')) { setNoGl(true); return; } start(cv.current!); const t = setInterval(() => { if (fps.current) fps.current.textContent = vp.fps ? Math.round(vp.fps) + ' fps' : ''; }, 700); return () => clearInterval(t); }, []);
  if (noGl) return <div className="stage"><div className="boom"><h2>3D graphics are not available</h2><p>AvatarLab needs WebGL 2. Update the graphics driver, or turn hardware acceleration back on, then restart.</p></div></div>;
  return <div className={cx('stage', finding && 'finding')}><canvas ref={cv} aria-label="3D view of the character" />
    {yard ? <PlayHud /> : <div className="ov tl"><Seg label="Camera" value={'' as string} options={[['three', '¾'], ['front', 'Front'], ['left', 'Side'], ['back', 'Back'], ['top', 'Top'], ['face', 'Face']]} onChange={n => vp.view(n)} /><button className="pill" title="Switch projection (O)" onClick={() => view({ ortho: !v.ortho })}>{v.ortho ? 'Ortho' : 'Persp'}</button><IconBtn icon={Crosshair} label="Point and find: click a spot on the character to open its sliders (I)" on={finding} onClick={toggleFind} /></div>}
    {!yard && <Finder />}
    <div className="ov tr"><Seg label="Shading" value={v.shading} options={[['pbr', 'Material'], ['clay', 'Clay', 'One matte clay for everything, to judge the shapes without colour (C)'], ['solid', 'Solid'], ['wire', 'Wire']]} onChange={s => view({ shading: s })} /><IconBtn icon={Grid3x3} label="Wireframe overlay (W)" on={v.wireOverlay} onClick={() => view({ wireOverlay: !v.wireOverlay })} /><IconBtn icon={Bone} label="Skeleton (K)" on={v.skeleton} onClick={() => view({ skeleton: !v.skeleton, joints: !v.skeleton })} />
      <Popover align="right" button={(o, on) => <IconBtn icon={Lightbulb} label="Lighting and scene" on={on} onClick={o} />}><Select label="Environment" value={v.env} options={Object.fromEntries(Object.entries(ENVIRONMENTS).map(([k, e]) => [k, e.label]))} onChange={env => view({ env })} /><Slider label="Key light" value={v.keyIntensity} min={0} max={3} def={1} onChange={x => view({ keyIntensity: x })} /><Slider label="Light angle" value={v.keyAngle} min={-180} max={180} step={1} def={38} unit="°" onChange={x => view({ keyAngle: x })} /><Slider label="Ambient" value={v.envIntensity} min={0} max={3} def={1.05} onChange={x => view({ envIntensity: x })} /><Slider label="Exposure" value={v.exposure} min={0.2} max={2.5} def={1} onChange={x => view({ exposure: x })} /><Toggle label="Shadows" on={v.shadows} onChange={x => view({ shadows: x })} /><Toggle label="Ground grid (G)" on={v.grid} onChange={x => view({ grid: x })} /><Toggle label="Joints" on={v.joints} onChange={x => view({ joints: x })} /><Toggle label="Attachment points" on={v.sockets} onChange={x => view({ sockets: x })} /><Toggle label="Turntable" on={v.autoRotate} onChange={x => view({ autoRotate: x })} /></Popover><IconBtn icon={Camera} label="Save a picture" onClick={() => void png(2048, 2048)} /></div>
    {st && !yard && <div className="ov bl">{Math.round(st.tris).toLocaleString('en')} tris <i /> {st.verts.toLocaleString('en')} verts <i /> {st.bones} bones <i /> <span title="In a game, exported as one mesh">{st.draws} draw call{st.draws > 1 && 's'}</span> <i /> <span ref={fps} /></div>}
    {!yard && <Timeline />}</div>;
}
export const toggleFind = () => set({ finding: !get().finding });
/** name of whatever is under the pointer while searching; afterwards, the places that shape what was clicked */
function Finder() {
  const on = useApp(s => s.finding), f = useApp(s => s.found), spot = useApp(s => s.spot), r = useApp(s => s.doc) && recipe(), tip = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!on) return; vp.onHover = (h, x, y) => { const t = tip.current; if (!t) return; const g = h && built ? find(h, recipe(), built.body) : null; t.hidden = !g; if (g) { t.textContent = g.label; t.style.transform = `translate(${x + 14}px,${y + 16}px)`; } }; return () => { vp.onHover = undefined; }; }, [on]);
  if (on) return <><div key="tip" className="findtip" ref={tip} hidden /><div key="ask" className="findbar"><span>Click the part you want to change</span><IconBtn icon={X} size={13} label="Stop searching (Esc)" onClick={toggleFind} /></div></>;
  const spots = f?.spots.filter(s => !s.uid || [...r.outfit, ...r.equipment].some(x => x.uid === s.uid)); if (!f || !spots?.length) return null;
  return <div key="found" className="findbar" role="group" aria-label="Where to change it"><b>{f.label}</b>{spots.map(s => <button key={s.label} className={cx('pill', spot?.section === s.section && spot.tab === s.tab && spot.uid === s.uid && 'on')} onClick={() => goTo(s)}>{s.label}</button>)}<IconBtn icon={X} size={13} label="Close" onClick={() => set({ found: null })} /></div>;
}
/** a change on the timeline: click it to go there, drag it to move it, or use the arrow keys */
function Mark({ id, at, on, time, label, pick }: { id: string; at: number; on: boolean; time?: boolean; label: string; pick: (id: string) => void }) {
  const from = useRef<number | null>(null), t = when(at), share = t / CLIP[DRAFT].dur, go = (x: number) => placeMark(id, Math.min(1, Math.max(0, x)));
  return <button className={cx('mom', time && 'time', on && 'on')} aria-label={`${label} at ${t.toFixed(2)} s`} title={`${label} at ${t.toFixed(2)} s. Drag to move it`} style={{ left: share * 100 + '%' }}
    onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); from.current = e.clientX; grab(); pick(id); }} onPointerMove={e => { if (from.current === null) return; if (from.current !== Infinity && Math.abs(e.clientX - from.current) < 3) return; from.current = Infinity; const r = e.currentTarget.parentElement!.getBoundingClientRect(); go((e.clientX - r.left) / r.width); }} onPointerUp={() => { from.current = null; }} onPointerCancel={() => { from.current = null; }}
    onClick={e => { if (!e.detail) pick(id); }} onKeyDown={e => { const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0; if (!d) return; e.preventDefault(); e.stopPropagation(); go(share + (d * 0.02) / CLIP[DRAFT].dur); }} />;
}
function Timeline() {
  const id = useApp(s => s.clip), playing = useApp(s => s.playing), loop = useApp(s => s.loop), speed = useApp(s => s.speed), stow = useApp(s => s.autoStow), props = useApp(s => s.props), draft = useApp(s => s.doc.draft), layer = useApp(s => s.layer), beat = useApp(s => s.beat), c = CLIP[id] ?? CLIP.idle, bar = useRef<HTMLInputElement>(null), txt = useRef<HTMLSpanElement>(null), F = 30;
  useEffect(() => { const f = (t: number) => { if (bar.current) { bar.current.value = String(t); bar.current.style.setProperty('--b', (t / c.dur) * 100 + '%'); } if (txt.current) txt.current.textContent = `${t.toFixed(2)} / ${c.dur.toFixed(2)} s`; }; f(clock.t); return onTick(f); }, [c]);
  const step = (d: number) => { set({ playing: false }); seek(Math.min(c.dur, Math.max(0, Math.round(clock.t * F + d) / F))); };
  return <div className="tline"><div className="tl-c"><IconBtn icon={SkipBack} label="To start" onClick={() => seek(0)} /><IconBtn icon={ChevronLeft} label="Previous frame (←)" onClick={() => step(-1)} /><button className="playb" aria-label={playing ? 'Pause' : 'Play'} title="Space" onClick={toggle}>{playing ? <Pause size={17} /> : <Play size={17} />}</button><IconBtn icon={ChevronRight} label="Next frame (→)" onClick={() => step(1)} /><IconBtn icon={Repeat} label="Loop" on={loop} onClick={() => set({ loop: !loop })} /></div>
    <div className="tl-m"><div className="tl-t"><button onClick={() => set({ tab: id === DRAFT ? 'tweak' : 'animate' })} title={id === DRAFT ? 'Back to the tweak' : 'Open the animation library'}>{c.label}</button><span ref={txt} /></div><div className="scrub"><input ref={bar} type="range" aria-label="Timeline" min={0} max={c.dur} step={0.001} defaultValue={0} onPointerDown={() => set({ playing: false })} onChange={e => seek(+e.target.value)} />{c.events?.map(([t, n], i) => <i key={i} title={n} style={{ left: (t / c.dur) * 100 + '%' }} />)}{id === DRAFT && draft?.layers.map(l => l.at !== null && <Mark key={l.id} id={l.id} at={l.at} on={l.id === layer} label="Your change" pick={pickLayer} />)}{id === DRAFT && draft?.beats?.map(b => <Mark key={b.id} id={b.id} at={b.at} on={b.id === beat} time label={isHold(b) ? 'Hold' : b.k > 1 ? 'Slower' : 'Faster'} pick={pickBeat} />)}</div></div>
    <div className="tl-r"><Slider label="Speed" value={speed} min={0.1} max={2} step={0.05} def={1} fmt={v => v.toFixed(2)} unit="×" onChange={v => set({ speed: v })} /><Toggle label="Put gear away when it’s in the way" on={stow} onChange={v => set({ autoStow: v })} />{hasProps(id) && <Toggle label="Show props" on={props} onChange={v => set({ props: v })} />}</div>{id !== DRAFT && (c.from || tweakable(c)) && <IconBtn icon={SlidersHorizontal} label="Tweak this animation and save it as your own" onClick={() => begin(id)} />}<IconBtn icon={Download} label="Export this animation" onClick={() => void exportClip(id)} /></div>;
}
export function toggle() { const s = get(), c = CLIP[s.clip]; if (!s.playing && clock.t >= c.dur - 1e-3) seek(0); set({ playing: !s.playing }); }
export const stepFrame = (d: number) => { const c = CLIP[get().clip]; set({ playing: false }); seek(Math.min(c.dur, Math.max(0, Math.round(clock.t * 30 + d) / 30))); };

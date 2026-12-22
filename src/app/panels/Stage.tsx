/** Viewport overlays, view options and the timeline. */
import { Bone, Camera, ChevronLeft, ChevronRight, Download, Grid3x3, Lightbulb, Pause, Play, Repeat, SkipBack } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { CLIP } from '../../core/clips';
import { safe } from '../../export/names';
import { ENVIRONMENTS, type ViewOptions } from '../../view/viewport';
import { exportClip } from '../actions';
import { hasProps } from '../../core/props';
import { clock, onTick, seek, start, vp } from '../engine';
import { platform } from '../platform';
import { toast, get, recipe, set, useApp } from '../store';
import { PlayHud } from './Play';
import { IconBtn, Popover, Seg, Select, Slider, Toggle } from '../ui';

export const view = (p: Partial<ViewOptions>) => set({ view: { ...get().view, ...p } });
const png = async (w: number, h: number) => { const u = vp.screenshot(w, h, false), b = Uint8Array.from(atob(u.split(',')[1]), c => c.charCodeAt(0)); await platform.save(null, safe(recipe().name) + '.png', b, 'PNG image', 'png').catch((e: Error) => toast('Could not save the picture: ' + e.message, 'error')); };
export function Stage() {
  const cv = useRef<HTMLCanvasElement>(null), v = useApp(s => s.view), yard = useApp(s => s.yard), st = useApp(s => s.stats), fps = useRef<HTMLSpanElement>(null), [noGl, setNoGl] = useState(false);
  useEffect(() => { if (!document.createElement('canvas').getContext('webgl2')) { setNoGl(true); return; } start(cv.current!); const t = setInterval(() => { if (fps.current) fps.current.textContent = vp.fps ? Math.round(vp.fps) + ' fps' : ''; }, 700); return () => clearInterval(t); }, []);
  if (noGl) return <div className="stage"><div className="boom"><h2>3D graphics are not available</h2><p>AvatarLab needs WebGL 2. Update the graphics driver, or turn hardware acceleration back on, then restart.</p></div></div>;
  return <div className="stage"><canvas ref={cv} aria-label="3D view of the character" />
    {yard ? <PlayHud /> : <div className="ov tl"><Seg label="Camera" value={'' as string} options={[['three', '¾'], ['front', 'Front'], ['left', 'Side'], ['back', 'Back'], ['top', 'Top'], ['face', 'Face']]} onChange={n => vp.view(n)} /><button className="pill" title="Switch projection (O)" onClick={() => view({ ortho: !v.ortho })}>{v.ortho ? 'Ortho' : 'Persp'}</button></div>}
    <div className="ov tr"><Seg label="Shading" value={v.shading} options={[['pbr', 'Material'], ['solid', 'Solid'], ['wire', 'Wire']]} onChange={s => view({ shading: s })} /><IconBtn icon={Grid3x3} label="Wireframe overlay (W)" on={v.wireOverlay} onClick={() => view({ wireOverlay: !v.wireOverlay })} /><IconBtn icon={Bone} label="Skeleton (K)" on={v.skeleton} onClick={() => view({ skeleton: !v.skeleton, joints: !v.skeleton })} />
      <Popover align="right" button={(o, on) => <IconBtn icon={Lightbulb} label="Lighting and scene" on={on} onClick={o} />}><Select label="Environment" value={v.env} options={Object.fromEntries(Object.entries(ENVIRONMENTS).map(([k, e]) => [k, e.label]))} onChange={env => view({ env })} /><Slider label="Key light" value={v.keyIntensity} min={0} max={3} def={1} onChange={x => view({ keyIntensity: x })} /><Slider label="Light angle" value={v.keyAngle} min={-180} max={180} step={1} def={38} unit="°" onChange={x => view({ keyAngle: x })} /><Slider label="Ambient" value={v.envIntensity} min={0} max={3} def={1.05} onChange={x => view({ envIntensity: x })} /><Slider label="Exposure" value={v.exposure} min={0.2} max={2.5} def={1} onChange={x => view({ exposure: x })} /><Toggle label="Shadows" on={v.shadows} onChange={x => view({ shadows: x })} /><Toggle label="Ground grid (G)" on={v.grid} onChange={x => view({ grid: x })} /><Toggle label="Joints" on={v.joints} onChange={x => view({ joints: x })} /><Toggle label="Attachment points" on={v.sockets} onChange={x => view({ sockets: x })} /><Toggle label="Turntable" on={v.autoRotate} onChange={x => view({ autoRotate: x })} /></Popover><IconBtn icon={Camera} label="Save a picture" onClick={() => void png(2048, 2048)} /></div>
    {st && !yard && <div className="ov bl">{Math.round(st.tris).toLocaleString('en')} tris <i /> {st.verts.toLocaleString('en')} verts <i /> {st.bones} bones <i /> {st.materials} materials <i /> <span ref={fps} /></div>}
    {!yard && <Timeline />}</div>;
}
function Timeline() {
  const id = useApp(s => s.clip), playing = useApp(s => s.playing), loop = useApp(s => s.loop), speed = useApp(s => s.speed), stow = useApp(s => s.autoStow), props = useApp(s => s.props), c = CLIP[id], bar = useRef<HTMLInputElement>(null), txt = useRef<HTMLSpanElement>(null), F = 30;
  useEffect(() => { const f = (t: number) => { if (bar.current) { bar.current.value = String(t); bar.current.style.setProperty('--b', (t / c.dur) * 100 + '%'); } if (txt.current) txt.current.textContent = `${t.toFixed(2)} / ${c.dur.toFixed(2)} s`; }; f(clock.t); return onTick(f); }, [c]);
  const step = (d: number) => { set({ playing: false }); seek(Math.min(c.dur, Math.max(0, Math.round(clock.t * F + d) / F))); };
  return <div className="tline"><div className="tl-c"><IconBtn icon={SkipBack} label="To start" onClick={() => seek(0)} /><IconBtn icon={ChevronLeft} label="Previous frame (←)" onClick={() => step(-1)} /><button className="playb" aria-label={playing ? 'Pause' : 'Play'} title="Space" onClick={toggle}>{playing ? <Pause size={17} /> : <Play size={17} />}</button><IconBtn icon={ChevronRight} label="Next frame (→)" onClick={() => step(1)} /><IconBtn icon={Repeat} label="Loop" on={loop} onClick={() => set({ loop: !loop })} /></div>
    <div className="tl-m"><div className="tl-t"><button onClick={() => set({ tab: 'animate' })} title="Open the animation library">{c.label}</button><span ref={txt} /></div><div className="scrub"><input ref={bar} type="range" aria-label="Timeline" min={0} max={c.dur} step={0.001} defaultValue={0} onPointerDown={() => set({ playing: false })} onChange={e => seek(+e.target.value)} />{c.events?.map(([t, n], i) => <i key={i} title={n} style={{ left: (t / c.dur) * 100 + '%' }} />)}</div></div>
    <div className="tl-r"><Slider label="Speed" value={speed} min={0.1} max={2} step={0.05} def={1} fmt={v => v.toFixed(2)} unit="×" onChange={v => set({ speed: v })} /><Toggle label="Put gear away when it’s in the way" on={stow} onChange={v => set({ autoStow: v })} />{hasProps(id) && <Toggle label="Show props" on={props} onChange={v => set({ props: v })} />}</div><IconBtn icon={Download} label="Export this animation" onClick={() => void exportClip(id)} /></div>;
}
export function toggle() { const s = get(), c = CLIP[s.clip]; if (!s.playing && clock.t >= c.dur - 1e-3) seek(0); set({ playing: !s.playing }); }
export const stepFrame = (d: number) => { const c = CLIP[get().clip]; set({ playing: false }); seek(Math.min(c.dur, Math.max(0, Math.round(clock.t * 30 + d) / 30))); };

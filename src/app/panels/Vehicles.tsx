/** Load cars and bikes from outside and fit the riding clips to them. */
import { Bookmark, Car, RotateCw, Trash2, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { CLIP } from '../../core/clips';
import { ridesFor, type Want } from '../../core/ride';
import type { Fit } from '../../core/vehicle';
import { fitNow, frameVehicle, play } from '../engine';
import { allRides, discard, loadVehicle, measure, tweak, type Garage } from '../garage';
import { platform } from '../platform';
import { get, set, toast, useApp } from '../store';
import { Btn, cx, IconBtn, Section, Select, Slider, Toggle } from '../ui';

const put = (g: Partial<Garage>) => set({ garage: { ...get().garage, ...g } });
const KIND: Record<string, string> = { bicycle: 'Bicycle', motorbike: 'Motorbike', moped: 'Moped, feet in front' };
const MISS: Record<Want, (cm: number) => string> = { hands: n => `The hands are ${n} cm short of reaching.`, feet: n => `The legs are ${n} cm too short for the pedals or the floor.`, head: n => `The head, or what is on it, goes ${n} cm through the roof.`, seat: () => '' };
/** what can be moved by hand: label, where it is kept, how far either way */
type Knob = [string, (f: Fit) => number, (f: Fit, v: number) => void, number?, string?];
const at = (k: 'seat' | 'foot' | 'grip', i: number): [Knob[1], Knob[2]] => [f => f[k]![i], (f, v) => { f[k]![i] = v; }];
const CAR: Knob[] = [['Seat height', ...at('seat', 1)], ['Seat forward', ...at('seat', 2)], ['Floor height', ...at('foot', 1)], ['Pedals forward', ...at('foot', 2)]];
const WHEEL: Knob[] = [['Wheel height', f => f.wheel!.at[1], (f, v) => { f.wheel!.at[1] = v; }], ['Wheel forward', f => f.wheel!.at[2], (f, v) => { f.wheel!.at[2] = v; }], ['Wheel radius', f => f.wheel!.r, (f, v) => { f.wheel!.r = v; }, 0.1], ['Wheel tilt', f => f.wheel!.tilt, (f, v) => { f.wheel!.tilt = v; }, 45, '°']];
const BIKE: Knob[] = [['Saddle height', ...at('seat', 1)], ['Saddle forward', ...at('seat', 2)], ['Grip width', ...at('grip', 0), 0.2], ['Grip height', ...at('grip', 1)], ['Grip forward', ...at('grip', 2)], ['Footrest width', ...at('foot', 0), 0.15], ['Footrest height', ...at('foot', 1)], ['Footrest forward', ...at('foot', 2)]];

export function Vehicles() {
  const g = useApp(s => s.garage), clip = useApp(s => s.clip), picks = useApp(s => s.exportClips); useApp(s => s.stats); // reach and headroom change with the body
  const [busy, setBusy] = useState(false), v = g.list.find(x => x.id === g.active), p = v?.places.find(x => x.id === g.seat) ?? v?.places[0], home = v?.found.find(x => x.id === p?.id);
  const load = async () => { const files = await platform.pick('Vehicle', ['glb'], true); if (!files.length) return; setBusy(true);
    for (const f of files) try { const n = await loadVehicle(f); put({ list: [...get().garage.list, n], active: n.id, seat: 'driver' }); } catch (e) { console.error(e); toast(`${f.name} could not be used: ${(e as Error).message}`, 'error'); }
    setBusy(false); const now = get().garage, c = now.list.find(x => x.id === now.active); if (c) { play(start(c.places[0].fit)); frameVehicle(); } };
  const start = (f: Fit) => ({ car: 'drive_car', bicycle: 'bike_ride', motorbike: 'moto_ride', moped: 'moped_ride' })[f.kind];
  const swap = (n: typeof v) => put({ list: g.list.map(x => (x.id === n!.id ? n! : x)) });
  const seat = (id: string, from = v) => { put({ active: from!.id, seat: id }); const q = from!.places.find(x => x.id === id) ?? from!.places[0], l = ridesFor(q); if (!l.includes(get().clip)) play(l.find(c => CLIP[c].loop) ?? l[0]); frameVehicle(); };
  const drop = () => { discard(v!); const list = g.list.filter(x => x !== v); put({ list, active: list[0]?.id ?? null, seat: 'driver' }); };
  const rides = p ? ridesFor(p) : [], every = allRides(g), marked = every.every(c => picks.includes(c)), miss = p ? (Object.entries(fitNow(p.fit)) as [Want, number][]) : [];
  const knob = ([label, read, write, span = 0.3, unit]: Knob) => { const o = read(home!.fit), deg = unit === '°'; return <Slider key={label} label={label} value={read(p!.fit)} min={deg ? 0 : o - span} max={deg ? 85 : o + span} step={deg ? 1 : 0.005} def={o} unit={unit} fmt={deg ? undefined : x => `${(x * 100).toFixed(0)} cm`} onChange={x => swap(tweak(v!, p!.id, f => { write(f, x); return f; }))} />; };
  return <Section title={g.list.length ? `Your vehicles (${g.list.length})` : 'Your vehicles'} open={g.list.length > 0}>
    <p className="hint">Load a car, motorbike or bicycle and the riding animations are fitted to it: hands on its wheel, body on its seat, feet at its pedals.</p>
    <Btn icon={Car} wide disabled={busy} onClick={() => void load()}>{busy ? 'Measuring…' : g.list.length ? 'Load more' : 'Load GLB files'}</Btn>
    {v && p && home && <>
      {g.list.length > 1 ? <Select label="Vehicle" value={v.id} options={Object.fromEntries(g.list.map(x => [x.id, x.name]))} onChange={(id: string) => seat('driver', g.list.find(x => x.id === id))} /> : <label className="fld"><span>Vehicle</span><b className="vname" title={v.name}>{v.name}</b></label>}
      {p.fit.kind === 'car' ? <Select label="Seat" value={p.id} options={Object.fromEntries(v.places.map(x => [x.id, x.label]))} onChange={(id: string) => seat(id)} /> : <Select label="Ridden like" value={p.fit.kind} options={KIND} onChange={(kind: string) => { swap(tweak(v, p.id, f => ({ ...f, kind: kind as Fit['kind'] }))); play(start({ ...p.fit, kind: kind as Fit['kind'] })); }} />}
      {p.guessed.length > 0 && <p className="warn">Not found in the model, so guessed: {p.guessed.join(', ')}. Check the view and correct it below.</p>}
      {miss.map(([k, m]) => <p className="warn" key={k}>{MISS[k](Math.ceil(m * 100))}</p>)}
      <div className="chips">{rides.map(c => <button key={c} className={cx(c === clip && 'on')} aria-pressed={c === clip} onClick={() => play(c)}>{CLIP[c].label.replace(/^(Bicycle|Motorbike|Moped), /, '')}</button>)}</div>
      <Btn icon={Bookmark} wide onClick={() => set({ exportClips: marked ? picks.filter(c => !every.includes(c)) : [...new Set([...picks, ...every])], dirty: true })}>{marked ? 'Leave these out of exports' : 'Mark all of these for export'}</Btn>
      <Toggle label="See through it" on={g.ghost} onChange={ghost => put({ ghost })} />
      <Section title="Adjust by hand" open={p.guessed.length > 0}>{[...(p.fit.kind === 'car' ? CAR : BIKE), ...(p.fit.wheel ? WHEEL : []), ...(p.fit.crank ? [['Crank length', (f: Fit) => f.crank!, (f: Fit, x: number) => { f.crank = x; }, 0.08] as Knob] : [])].map(knob)}<Btn icon={Undo2} disabled={p.fit === home.fit} onClick={() => swap({ ...v, places: v.places.map(x => (x.id === p.id ? home : x)) })}>Back to what was measured</Btn></Section>
      <Section title="Model size and direction" open={false}><p className="hint">The vehicle has to point the way the character faces, in life size. Changing this measures it again.</p><Slider label="Size" value={v.scale} min={0.25} max={4} def={1} fmt={x => `${(x * 100).toFixed(0)} %`} onChange={x => swap(measure(v, v.yaw, x))} /><Btn icon={RotateCw} onClick={() => swap(measure(v, (v.yaw + 90) % 360, v.scale))}>Turn by 90° (now {v.yaw}°)</Btn></Section>
      <div className="row"><IconBtn icon={Trash2} label={`Remove ${v.name}`} danger onClick={drop} /></div></>}
  </Section>;
}

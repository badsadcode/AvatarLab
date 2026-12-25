/** Panels that dress and animate: outfit, gear, animation library. */
import { Bookmark, Download, PaintBucket, Trash2, Upload } from 'lucide-react';
import { useState } from 'react';
import { CLIPS, catsNow } from '../../core/clips';
import { EQUIPMENT } from '../../core/equipment';
import { GARMENTS } from '../../core/wardrobe';
import { addEquipment, placeAsset, recolour, toggleGarment } from '../actions';
import { play } from '../engine';
import { edit, set, useApp, useRecipe } from '../store';
import { Vehicles } from './Vehicles';
import { clipThumb } from './Tweak';
import { Partner } from './Partner';
import { Btn, Card, Chips, SearchBox, Seg, hit, thumb } from '../ui';

const G_CATS = [...new Set(GARMENTS.map(g => g.cat))], E_CATS = [...new Set(EQUIPMENT.map(g => g.cat))];
const ERAS: [string, string, RegExp][] = [['All', 'Any setting', /./], ['modern', 'Modern', /modern|casual|street|formal|work|sport|survivor|punk/], ['medieval', 'Medieval', /medieval|villager|knight|viking|warrior|roman|legion|noble|monk/], ['history', 'Historic', /pirate|musket|western|gunslinger|samurai|ninja|ww1|trench|japan|histor|colonial/], ['military', 'Military', /military|soldier|tactical|operator|army/], ['fantasy', 'Fantasy', /fantasy|elf|dwarf|orc|goblin|wizard|mage|barbarian|adventur/], ['scifi', 'Sci-fi', /sci-?fi|space|cyber|future/], ['zone', 'The Zone', /zone/], ['desert', 'Desert', /desert/], ['cult', 'Cult & deep sea', /cultist|occult|ritual|drowned|fisher|investigator/], ['waste', 'Wasteland', /wasteland|raider|scrap|zombie|survivor|rag|apoc/]];
export function Outfit() {
  const r = useRecipe(), [q, setQ] = useState(''), [cat, setCat] = useState('All'), [era, setEra] = useState('All'), rx = ERAS.find(e => e[0] === era)![2];
  const list = GARMENTS.filter(g => (cat === 'All' || g.cat === cat) && (era === 'All' || rx.test(g.tags)) && hit(q, g.label, g.tags, g.cat, g.id));
  return <><div className="pad tight"><SearchBox value={q} onChange={setQ} placeholder={`Search ${GARMENTS.length} garments`} /><Chips value={cat} options={G_CATS} onChange={setCat} />
    <div className="row"><label className="fld full"><span>Setting</span><select value={era} onChange={e => setEra(e.target.value)}>{ERAS.map(e => <option key={e[0]} value={e[0]}>{e[1]}</option>)}</select></label><Btn icon={PaintBucket} onClick={recolour} title="New matching colours for cloth and leather">Recolour</Btn><Btn icon={Upload} onClick={() => set({ dialog: 'import' })} title="Import your own clothing mesh">Import</Btn></div></div>
    <div className="grid three">{list.map(g => { const on = r.outfit.some(x => x.type === g.id); return <Card key={g.id} img={thumb('garment', g.id)} label={g.label} on={on} onClick={() => toggleGarment(g.id)} />; })}{!list.length && <p className="empty">No garment matches. Try another setting or clear the search.</p>}</div></>;
}
export function Gear() {
  const r = useRecipe(), [q, setQ] = useState(''), [cat, setCat] = useState('All'), own = Object.entries(r.assets), list = EQUIPMENT.filter(g => (cat === 'All' || g.cat === cat) && hit(q, g.label, g.tags, g.cat, g.id));
  return <><div className="pad tight"><SearchBox value={q} onChange={setQ} placeholder={`Search ${EQUIPMENT.length} weapons, tools and props`} /><Chips value={cat} options={E_CATS} onChange={setCat} /><Btn icon={Upload} wide onClick={() => set({ dialog: 'import' })}>Import your own item (GLB, FBX, OBJ)</Btn></div>
    {own.length > 0 && <div className="own"><h4>Imported into this character</h4>{own.map(([k, a]) => <div key={k} className="li"><b>{a.name}</b><small>{a.role === 'hair' ? 'Hair' : a.role ? 'Beard' : a.mode === 'rigid' ? 'Item' : 'Clothing'}</small><button className="lnk" onClick={() => placeAsset(k)}>Add</button><button className="lnk" aria-label={'Delete ' + a.name} onClick={() => edit('Delete imported mesh', x => { delete x.assets[k]; x.equipment = x.equipment.filter(e => e.asset !== k); })}><Trash2 size={13} /></button></div>)}</div>}
    <div className="grid three">{list.map(g => <Card key={g.id} img={thumb('equip', g.id)} label={g.label} on={r.equipment.some(x => x.type === g.id)} onClick={() => { const e = r.equipment.find(x => x.type === g.id); if (e) set({ selected: e.uid }); else addEquipment(g.id); }} />)}{!list.length && <p className="empty">Nothing matches “{q}”.</p>}</div></>;
}
export function Animate() {
  useApp(s => s.owns);
  const cur = useApp(s => s.clip), picks = useApp(s => s.exportClips), [q, setQ] = useState(''), [cat, setCat] = useState('All'), [only, setOnly] = useState<'all' | 'picked'>('all'), list = CLIPS.filter(c => (cat === 'All' || c.cat === cat) && (only === 'all' || picks.includes(c.id)) && hit(q, c.label, c.tags, c.cat, c.id));
  const flip = (id: string) => set({ exportClips: picks.includes(id) ? picks.filter(p => p !== id) : [...picks, id], dirty: true }), all = list.length > 0 && list.every(c => picks.includes(c.id));
  return <><div className="pad tight"><SearchBox value={q} onChange={setQ} placeholder={`Search ${CLIPS.length} animations`} /><Chips value={cat} options={catsNow()} onChange={setCat} />
    <div className="row"><Seg value={only} label="Show" options={[['all', 'All'], ['picked', `For export (${picks.length})`]]} onChange={setOnly} /><button className="lnk" disabled={!list.length} onClick={() => { const ids = list.map(c => c.id); set({ exportClips: all ? picks.filter(p => !ids.includes(p)) : [...new Set([...picks, ...ids])], dirty: true }); }}>{all ? 'Unmark shown' : 'Mark shown'}</button><button className="lnk" onClick={() => set({ dialog: 'export' })}><Download size={12} /> Export…</button></div></div><Partner /><Vehicles />
    <div className="grid three">{list.map(c => { const on = picks.includes(c.id); return <Card key={c.id} img={clipThumb(c.id)} label={c.label} sub={`${c.dur.toFixed(1)} s${c.loop ? ', loops' : ''}`} on={c.id === cur} onClick={() => play(c.id)} badge={<button className={'mark' + (on ? ' on' : '')} aria-pressed={on} title={on ? 'Included in exports' : 'Include in exports'} aria-label={`Include ${c.label} in exports`} onClick={() => flip(c.id)}><Bookmark size={13} /></button>} />; })}{!list.length && <p className="empty">{only === 'picked' && !picks.length ? 'Mark animations with the bookmark to include them in exports.' : 'No animation matches.'}</p>}</div></>;
}

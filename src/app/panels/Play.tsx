/** What sits on top of the playground: exit, movement style, the name of the running animation, help. */
import { ArrowLeft, Flag, HelpCircle, Snail } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { STYLES } from '../../play/player';
import { toggleYard } from '../engine';
import { useApp } from '../store';
import { Btn, IconBtn, Select } from '../ui';
import { EMOTES, onHud, respawn, setSlow, setStyle, type Hud } from '../yard';
import { CLIP } from '../../core/clips';

export const PLAY_KEYS: [string, string][] = [['W A S D', 'Move'], ['Shift', 'Sprint'], ['X', 'Walk / run'], ['Space', 'Jump, vault, climb'], ['C', 'Crouch, slide, let go'], ['Q', 'Roll, dodge'], ['Click or J', 'Attack, shoot'], ['Right mouse', 'Aim'], ['F', 'Kick (the ball too)'], ['R', 'Reload, shield, spell'], ['E', 'Use, sit, drive, climb ladder'], ['1 – 9', EMOTES.slice(0, 3).map(e => CLIP[e].label.toLowerCase()).join(', ') + '…'], ['T', 'Slow motion'], ['Drag, wheel', 'Look around, zoom']];
let seen = true;
export function PlayHud() {
  const style = useApp(s => s.style), [h, setH] = useState<Hud | null>(null), [help, setHelp] = useState(seen), log = useRef<string[]>([]);
  useEffect(() => onHud(n => { const l = log.current; if (l[0] !== n.now) { l.unshift(n.now); l.length = Math.min(l.length, 4); } setH(o => (o && o.now === n.now && o.over === n.over && o.prompt === n.prompt && o.slow === n.slow && o.note === n.note ? o : n)); }), []);
  const flip = () => { seen = !help; setHelp(!help); };
  return <><div className="ov tl"><Btn icon={ArrowLeft} onClick={() => toggleYard(false)} title="Esc">Leave playground</Btn><Select value={style} options={Object.fromEntries(Object.entries(STYLES).map(([k, s]) => [k, 'Moves: ' + s.label]))} onChange={v => { setStyle(v); (document.activeElement as HTMLElement)?.blur(); }} /><IconBtn icon={Snail} label="Slow motion (T)" on={h?.slow} onClick={() => setSlow()} /><IconBtn icon={Flag} label="Back to the start (Backspace)" onClick={respawn} /><IconBtn icon={HelpCircle} label="Controls" on={help} onClick={flip} /></div>
    {help && <dl className="playkeys">{PLAY_KEYS.map(([k, l]) => <div key={k}><dt>{k}</dt><dd>{l}</dd></div>)}<p>A gamepad works too. Clothes, gear and any animation from the panels on the left can be changed while you play.</p></dl>}
    {h?.note && <div className="playnote">{h.note}</div>}
    {h?.prompt && <div className="playuse">{h.mode === 'ground' && <kbd>E</kbd>}{h.prompt}</div>}
    <div className="playnow" title="The animations playing right now and just before"><b>{h?.now}{h?.over && <> + {h.over}</>}</b>{log.current.slice(1).map((l, i) => <span key={i}>{l}</span>)}</div></>;
}

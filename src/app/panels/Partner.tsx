/** Who the other one is in an animation for two. */
import { ArrowLeftRight, Bookmark, UserPlus } from 'lucide-react';
import { CLIP } from '../../core/clips';
import { otherId, pairOf, PAIRS } from '../../core/pair';
import { addPartner } from '../actions';
import { pairNow, play } from '../engine';
import { partner } from '../partner';
import { member, set, useApp } from '../store';
import { Btn, cx, Section, Select } from '../ui';

const ALL = PAIRS.flatMap(p => [p.id + '_a', p.id + '_b']);
export function Partner() {
  const doc = useApp(s => s.doc), clip = useApp(s => s.clip), picks = useApp(s => s.exportClips); useApp(s => s.partner); useApp(s => s.stats);
  const q = pairOf(clip), me = member(doc), who = partner(), marked = ALL.every(c => picks.includes(c)), miss = q ? pairNow()?.miss() ?? 0 : 0, names = Object.fromEntries([...doc.cast.filter(m => m !== me).map(m => [m.id, m.recipe.name]), ['double', 'A double of this one']]);
  return <Section key={q ? 'on' : 'off'} title="Two people" open={!!q}>
    <p className="hint">Both are fitted to each other: hands meet, and the bigger one bends down.</p>
    <div className="chips">{PAIRS.map(p => <button key={p.id} className={cx(q?.def === p && 'on')} aria-pressed={q?.def === p} onClick={() => play(`${p.id}_${q?.role ?? 'a'}`)}>{p.label}</button>)}</div>
    <Select label="Partner" value={who?.id ?? 'double'} options={names} onChange={(id: string) => set({ partner: id })} />
    <Btn icon={UserPlus} wide onClick={addPartner}>Add somebody new as partner</Btn>
    {q && <><Btn icon={ArrowLeftRight} wide onClick={() => play(otherId(clip))}>Swap roles (now {q.def.roles[q.role]})</Btn>
      {miss > 0.015 && <p className="warn">These two do not quite reach each other: {Math.ceil(miss * 100)} cm are missing.</p>}</>}
    <Btn icon={Bookmark} wide onClick={() => set({ exportClips: marked ? picks.filter(c => !ALL.includes(c)) : [...new Set([...picks, ...ALL])], dirty: true })}>{marked ? 'Leave these out of exports' : 'Mark all of these for export'}</Btn>
    <p className="hint">{who ? `An export of ${CLIP[clip] && q ? q.def.label.toLowerCase() : 'these'} also writes ${who.recipe.name}'s half, and a sheet that says where each of them stands.` : 'An export writes both halves, and a sheet that says where each of them stands.'}</p>
  </Section>;
}

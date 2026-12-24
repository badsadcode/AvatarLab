/** What two people pass around or put on each other. Either of the two can bring it along: it is always told from the hands of the one who has it. */
import { Matrix4, Quaternion } from 'three';
import { v3 } from './geo';
import { mat } from './materials';
import { handover } from './pair';
import { pos, span, Stage, type Sock } from './props-kit';

type On = (ids: string, f: (S: Stage) => void) => void;
/** sockets of both people, in the space of the one on stage */
function both(S: Stage) {
  const { duo, role } = S.clip.mate!, other = role === 'a' ? 'b' : 'a', T = new Stage(other === 'a' ? duo.A : duo.B, duo.clip(other), S.low), at = new Matrix4().makeTranslation(duo.spot.x, 0, duo.spot.z).multiply(new Matrix4().makeRotationY((duo.spot.yaw * Math.PI) / 180)); if (role === 'b') at.invert();
  return (who: 'a' | 'b', bone: string, t: number, own: Sock) => (who === role ? own(bone) : at.clone().multiply(T.bone(bone, t / S.dur)));
}
export function pairProps(on: On) {
  on('pair_give_a pair_give_b', S => {
    const { duo } = S.clip.mate!, get = both(S), k = Math.min(duo.A.b.height, duo.B.b.height) / 1.75, t1 = duo.def.event!.at * S.dur; S.hands.add('r');
    const off = handover(duo); // how it lies in the taker's hand from then on
    S.node('Bottle', (t, own) => (t < t1 ? get('a', 'hand_r_socket', t, own).clone() : get('b', 'hand_r_socket', t, own).clone().multiply(off)), paint => {
      paint(mat('glass', '#6f9a86'), g => g.at(0, -0.045 * k, 0, 0, 0, 0, () => { g.cyl(0.03 * k, 0.03 * k, 0.2 * k, 12, 0.006 * k); })); paint(mat('glass', '#6f9a86'), g => g.at(0, 0.155 * k, 0, 0, 0, 0, () => g.cyl(0.028 * k, 0.013 * k, 0.045 * k, 12))); paint(mat('leather', '#8b5a34'), g => g.at(0, 0.198 * k, 0, 0, 0, 0, () => g.cyl(0.0145 * k, 0.0145 * k, 0.03 * k, 10, 0.003 * k))); });
  });
  on('pair_arrest_a pair_arrest_b', S => {
    const { duo } = S.clip.mate!, get = both(S), t1 = duo.def.event!.at * S.dur, B = duo.B, h = B.b.height / 1.75, steel = mat('iron', '#a9b0b8'), r = Math.max(...(['l', 'r'] as const).flatMap(s => B.girth.arm[s].fore.filter(v => Math.abs(v.x) > B.arm[1] * 0.7).map(v => Math.hypot(v.y, v.z)))) || 0.032 * h, R = Math.min(r, 0.06 * h) + 0.004;
    const wrist = (s: 'l' | 'r', t: number, own: Sock) => { const w = pos(get('b', 'hand_' + s, t, own)), e = pos(get('b', 'lowerarm_' + s, t, own)), d = e.sub(w).normalize(); return { p: w.addScaledVector(d, 0.022 * h), d }; };
    for (const s of ['l', 'r'] as const) S.node('Handcuff', (t, own) => { if (t < t1) return null; const { p, d } = wrist(s, t, own); return new Matrix4().compose(p, new Quaternion().setFromUnitVectors(v3(0, 1, 0), d), v3(1, 1, 1)); }, paint => paint(steel, g => { const n = 12; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; g.at(Math.sin(a) * R, 0, Math.cos(a) * R, a, 0, 0, () => g.box((2.15 * Math.PI * R) / n, 0.012 * h, 0.007 * h, 0)); } }));
    S.node('Handcuff chain', (t, own) => { if (t < t1) return null; const a = wrist('l', t, own).p, b = wrist('r', t, own).p, d = b.clone().sub(a), l = d.length(); if (l < 2 * R + 0.01) return null; d.divideScalar(l); return span(a.addScaledVector(d, R), b.addScaledVector(d, -R)); }, paint => paint(steel, g => g.cyl(0.004 * h, 0.004 * h, 1, 6)));
  });
}

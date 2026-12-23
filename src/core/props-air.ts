/** What clips-air.ts and clips-rage.ts hang from, fly with and throw: ropes, webs, the jetpack, the cloth of a wingsuit, boulders. See props.ts for how a set works. */
import { Matrix4, Vector3 } from 'three';
import { CLIP } from './clips';
import { SWING, WEB } from './clips-air';
import { slamAt } from './clips-rage';
import { v3 } from './geo';
import { mat } from './materials';
import { along, ease, M, pos, slab, Stage, type Sock } from './props-kit';
import { lerp } from './rng';

interface Tools { on: (ids: string, f: (S: Stage) => void) => void; flight: (S: Stage, p: Vector3, v: Vector3, t: number, r?: number) => Vector3 }
const PI = Math.PI, HEMP = () => mat('linen', '#b79c6c'), SILK = () => mat('linen', '#eef0f2'), glow = (c: string, e: number) => mat('glow', c, { emissive: e });

export function airProps({ on, flight }: Tools) {
  // ---- ropes --------------------------------------------------------------------------------
  /** a hanging rope with knots; when the clip climbs, the body stays put and the knots come past */
  const line = (S: Stage, u: number, knots = 2) => {
    const s = S.s, p = S.mid(u), top = 2.1 * S.H, rise = (S.clip.rise ?? 0) * S.L, gap = rise ? Math.abs(rise * S.dur) / knots : 0.42 * S.L, first = p.y % gap;
    S.node('Rope', M(p.x, 0.02, p.z), m => m(HEMP(), g => g.cyl(0.016 * s, 0.016 * s, top, 7)));
    S.node('Knots', t => M(p.x, -((((rise * t) % gap) + gap) % gap), p.z), m => m(HEMP(), g => { for (let y = first; y < top - 0.05; y += gap) if (y > 0.1 * s) g.at(0, y, 0, 0, y, 0, () => g.sphere(0.03 * s, 7, 5, 1, 1.15, 1)); }));
  };
  on('rope_climb_up rope_climb_down rope_hang rope_let_go', S => line(S, 0)); on('rope_slide', S => line(S, 0, 5)); on('rope_grab', S => line(S, 1));
  /** from the branch to the hands and a loose end below them. The point it hangs from is the one the clip swings the body about */
  const swing = (S: Stage, from: number, to: number, u0: number) => {
    const s = S.s, home = new Stage(S.R, CLIP.rope_swing, true), c = home.p('pelvis', 0).add(v3(0, SWING.R * S.L, 0.02)), shift = S.clip.id === 'rope_swing' ? v3() : S.mid(u0).sub(home.mid(S.clip.id === 'rope_swing_jump' ? 0.25 : 0)), top = c.add(shift), idle = S.mid(u0);
    const hand = (t: number, k: Sock) => { const u = t / S.dur; return u < from || u > to ? idle.clone().lerp(v3(top.x, top.y - top.distanceTo(idle), top.z), ease(to, 1, u) * 0.8) : pos(k('hand_l_socket')).add(pos(k('hand_r_socket'))).multiplyScalar(0.5); };
    S.rope('Rope', hand, () => top, 0.016 * s); S.node('Rope end', (t, k) => { const h = hand(t, k); return along(h, h.clone().multiplyScalar(2).sub(top)); }, m => m(HEMP(), g => { g.cyl(0.016 * s, 0.016 * s, 0.75 * s, 7); g.at(0, 0.72 * s, 0, 0, 0, 0, () => g.sphere(0.035 * s, 7, 5, 1, 1.2, 1)); }));
    S.node('Branch', M(top.x, top.y, top.z), m => m(mat('wood', '#6b4a2e'), g => g.at(-0.6 * s, 0, 0, 0, 0, -PI / 2, () => g.cyl(0.06 * s, 0.05 * s, 1.2 * s, 7))));
  };
  on('rope_swing', S => swing(S, 0, 1, 0)); on('rope_swing_start', S => swing(S, 0.6, 1, 1)); on('rope_swing_jump', S => swing(S, 0, 0.36, 0));
  on('rope_twirl rope_throw', S => {
    const s = S.s, r = 0.4 * s, off = 0.4, spin = (t: number, h: Vector3) => { const a = (t / CLIP.rope_twirl.dur) * 2 * PI; return h.clone().add(v3(Math.sin(a) * r, 0.06 * s, Math.cos(a) * r)); }, cast = S.clip.id === 'rope_throw', go = cast ? off * S.dur : 1e9, from = cast ? S.hand('r', off).add(v3(0, 0.05 * s, r)) : v3();
    const hook = (t: number, k: Sock) => { const h = pos(k('hand_r_socket')); if (t >= go) return flight(S, from, v3(0, 5.2, 9.5), t - go, 0.05 * s); return spin(t, h).lerp(from, cast ? ease(off - 0.1, off, t / S.dur) : 0); };
    S.hands.add('l').add('r'); S.rope('Rope', (_t, k) => pos(k('hand_r_socket')), hook, 0.008 * s); S.rope('Rope', (_t, k) => pos(k('hand_l_socket')), (_t, k) => pos(k('hand_r_socket')), 0.008 * s);
    S.node('Hook', (t, k) => { const h = hook(t, k); return along(h, h.clone().add(h.clone().sub(t >= go ? from.clone().add(v3(0, -0.5, -0.5)) : pos(k('hand_r_socket'))))); }, m => m(mat('iron'), g => { g.cyl(0.012 * s, 0.012 * s, 0.12 * s, 6); for (let i = 0; i < 3; i++) g.push(q => q.multiply(new Matrix4().makeRotationY((i * 2 * PI) / 3))).tube([v3(0, 0.11 * s, 0), v3(0, 0.14 * s, 0.04 * s), v3(0, 0.1 * s, 0.08 * s), v3(0, 0.05 * s, 0.085 * s)], q => lerp(0.011, 0.004, q) * s, 5).pop(); }));
    S.node('Rope coil', (_t, k) => { const h = pos(k('hand_l_socket')); return M(h.x, h.y - 0.1 * s, h.z); }, m => m(HEMP(), g => { for (let i = 0; i < 3; i++) g.at((i - 1) * 0.018 * s, 0, 0, 0, PI / 2 + (i - 1) * 0.12, 0, () => g.torus((0.1 + i * 0.008) * s, 0.009 * s, 12, 4)); }));
  });

  // ---- webs ---------------------------------------------------------------------------------
  /** a strand shot from the hand between two moments of the clip */
  const strand = (S: Stage, side: 'l' | 'r', to: Vector3, a: number, b: number) => { S.hands.add(side); S.rope('Web', (t, k) => (t < a * S.dur || t > b * S.dur ? null : pos(k(`hand_${side}_socket`))), (t, k) => pos(k(`hand_${side}_socket`)).lerp(to, Math.max(0.02, ease(a, a + 0.12 / S.dur, t / S.dur))), 0.009 * S.s, SILK()); };
  on('web_shoot', S => { const h = S.hand('r', 0.5); strand(S, 'r', h.add(v3(0, 0.1, 6 * S.s)), 0.4, 0.74); });
  on('web_pull', S => { for (const s of ['l', 'r'] as const) strand(S, s, S.hand(s, 0.24).multiply(v3(0.3, 1, 1)).add(v3(0, 0, 5 * S.s)), 0.22, 0.76); });
  on('web_zip', S => { for (const s of ['l', 'r'] as const) strand(S, s, v3(0, 3.4 * S.L, 8 * S.L), 0.2, 0.62); });
  on('web_swing', S => { const { arc, top, hold: [a, b] } = WEB; for (const [s, o] of [['r', 0], ['l', 0.5]] as const) { S.hands.add(s); const k0 = (t: number) => ((((t / S.dur - o) % 1) + 1) % 1) * 2; S.rope('Web', (t, k) => (k0(t) < a || k0(t) > b ? null : pos(k(`hand_${s}_socket`))), (t, k) => pos(k(`hand_${s}_socket`)).lerp(v3(0, top * S.L, (0.5 - k0(t)) * arc * S.L), Math.max(0.02, ease(a, a + 0.1, k0(t)))), 0.009 * S.s, SILK()); } });
  on('web_hang', S => { S.hands.add('l').add('r'); S.rope('Web', () => v3(0, 2.4 * S.H, S.mid(0).z), (_t, k) => { const l = pos(k('hand_l_socket')), r = pos(k('hand_r_socket')); return l.y < r.y ? l : r; }, 0.009 * S.s, SILK()); });
  on('web_wall_up web_wall_down', S => { const s = S.s, z = S.reach('z', 1, [0, 0.25, 0.5, 0.75]) + 0.005, gap = 0.42 * S.L / 0.6, w = 1.0 * s, rise = (S.clip.rise ?? 0) * S.L, h = 1.7 * S.H, at = (t: number) => -((((rise * t) % gap) + gap) % gap); S.node('Wall', M(0, 0, z), m => m(mat('stone', '#7f4a3a'), g => slab(g, -w, w, 0, h, 0, 0.1 * s))); S.node('Mortar', t => M(0, at(t), z), m => m(mat('stone', '#b8a694'), g => { for (let y = gap; y < h; y += gap / 4) slab(g, -w, w, y - 0.006 * s, y + 0.006 * s, -0.004 * s, 0.002, 0); })); });

  // ---- jetpack ------------------------------------------------------------------------------
  /** strapped to the back, with a control stick for each hand. Measured once, hovering, so it is the same pack in every clip. `power` 0..1 is the length of the flame */
  function pack(S: Stage, power: (u: number) => number, sticks = true) {
    const calm = new Stage(S.R, CLIP.jet_hover, true), s = S.s, G = S.R.girth, worn = Math.max(...[...G.r].filter((_, i) => { const col = i % 32, row = Math.floor(i / 32); return col > 13 && col < 19 && row > 9 && row < 24; })), /* clothes included, so it sits on a fur collar and not inside it */ B = calm.bone('spine_03', 0), inv = B.clone().invert(), c = calm.p('spine_03', 0), hip = calm.p('pelvis', 0), back = Math.min(c.z - (S.R.b.bones[S.R.I.spine_03].bindPos.z - G.z + worn) + 0.02 * s, calm.reach('z', -1, [0], p => p.y > hip.y + 0.1 * s && p.y < c.y + 0.12 * s && Math.abs(p.x) < 0.17 * s)) - 0.01 * s, y0 = c.y - 0.3 * s, x = 0.115 * s, r = 0.075 * s, at = (_t: number, k: Sock) => k('spine_03').clone().multiply(inv);
    if (sticks) S.hands.add('l').add('r');
    S.node('Jetpack', at, m => {
      m(mat('ceramic', '#c8452c', { wear: 0.3 }), g => { for (const q of [-1, 1]) g.at(q * x, y0, back - r * 1.25, 0, 0, 0, () => g.lathe([[0, 0], [r * 0.8, 0], [r, 0.04 * s], [r, 0.34 * s], [r * 0.75, 0.42 * s], [0, 0.47 * s]], 9)); });
      m(mat('gunmetal'), g => { slab(g, -x, x, y0 + 0.05 * s, y0 + 0.34 * s, back - r * 1.5, back, 0.012 * s); for (const q of [-1, 1]) g.at(q * x, y0 - 0.075 * s, back - r * 1.25, 0, 0, 0, () => g.lathe([[r * 0.72, 0], [r * 0.95, 0], [r * 0.5, 0.08 * s], [r * 0.4, 0.08 * s]], 9)); g.at(0, y0 + 0.2 * s, back - r * 1.6, PI / 2, 0, 0, () => g.cyl(0.05 * s, 0.05 * s, 0.03 * s, 8)); });
      if (sticks) m(mat('polymer', '#2a2b2e'), g => { for (const e of ['l', 'r'] as const) { const h = calm.hand(e, 0), q = e === 'l' ? 1 : -1, out = calm.reach('x', q as 1 | -1, [0], p => Math.abs(p.y - y0) < 0.12 * s && Math.abs(p.z - c.z) < 0.1 * s && Math.abs(p.x) < 0.26 * s); const arm = v3(Math.sign(q) * Math.max(Math.abs(h.x), Math.abs(out) * 0.5), h.y - 0.085 * s, h.z); g.tube([v3(q * x, y0 + 0.06 * s, back - r), v3(q * (Math.abs(arm.x) + 0.06 * s), y0 + 0.02 * s, back + 0.03 * s), v3(q * (Math.abs(arm.x) + 0.05 * s), arm.y, (back + h.z) / 2), arm], () => 0.014 * s, 6); g.at(arm.x, arm.y, arm.z, 0, 0, 0, () => g.cyl(0.015 * s, 0.013 * s, 0.17 * s, 7)); g.at(arm.x, arm.y + 0.165 * s, arm.z, 0, 0, 0, () => g.sphere(0.018 * s, 6, 4)); } });
    });
    for (const q of [-1, 1]) for (const [c1, len, w, e] of [['#ff7a1c', 0.52, 0.62, 2], ['#ffe9a8', 0.3, 0.36, 3]] as [string, number, number, number][]) S.node('Flame', (t, k) => { const f = power(t / S.dur); if (f < 0.03) return null; const beat = 1 + 0.14 * Math.sin(t * 2 * PI * 10 + q) + 0.07 * Math.sin(t * 2 * PI * 20 + len); return k('spine_03').clone().multiply(inv).multiply(M(q * x, y0 - 0.07 * s, back - r * 1.25)).scale(v3(0.7 + 0.3 * f, f * beat, 0.7 + 0.3 * f)); }, m => m(glow(c1, e), g => g.lathe([[0, -len * s], [r * w * 0.7, -len * 0.55 * s], [r * w, -len * 0.18 * s], [r * w * 0.6, 0], [0, 0]], 7)));
  }
  on('jet_hover', S => pack(S, () => 0.55)); on('jet_forward jet_l jet_r', S => pack(S, () => 0.8)); on('jet_back', S => pack(S, () => 0.6)); on('jet_fast jet_up', S => pack(S, () => 1.35));
  on('jet_takeoff', S => pack(S, u => 0.3 * ease(0.3, 0.42, u) + 1.05 * ease(0.5, 0.58, u) - 0.8 * ease(0.85, 1, u))); on('jet_land', S => pack(S, u => 0.55 + 0.4 * ease(0.1, 0.3, u) - 0.95 * ease(0.5, 0.62, u)));

  // ---- wingsuit -----------------------------------------------------------------------------
  /** cloth between arm and leg on each side and between the legs. The clips keep the limbs still against the body, so stiff pieces fixed to chest and hips are enough. `u0`: moment at which it is measured */
  function cloth(S: Stage, u0 = 0, a = 0, b = 1) {
    const s = S.s, chest = S.bone('spine_03', u0), toChest = chest.clone().invert(), out = v3(0, 0, -1).transformDirection(chest), when = (bone: string, inv: Matrix4) => (t: number, k: Sock) => (t < a * S.dur - 1e-6 || t > b * S.dur + 1e-6 ? null : k(bone).clone().multiply(inv));
    /** a fan from one point to an edge that sags inwards between its two ends, puffed up a little by the air */
    const fan = (name: string, bone: string, inv: Matrix4, o: Vector3, p: Vector3, q: Vector3, sag: number, color: string) => S.node(name, when(bone, inv), m => { const skin = (lift: number) => (r: number, v: number) => o.clone().lerp(p.clone().lerp(q, v), r * (1 - sag * Math.sin(PI * v))).addScaledVector(out, (0.05 * Math.sin(PI * v) * Math.sin(PI * Math.min(1, r * 0.9)) + lift) * s); m(mat('canvas', color), g => { g.grid(4, 6, skin(0.004)); g.grid(4, 6, skin(-0.004), { flip: true }); }); });
    for (const e of ['l', 'r'] as const) fan('Wing', 'spine_03', toChest, S.p('upperarm_' + e, u0), S.p('hand_' + e, u0), S.p('calf_' + e, u0).lerp(S.p('foot_' + e, u0), 0.35), 0.1, '#c8452c');
    fan('Leg wing', 'pelvis', S.bone('pelvis', u0).clone().invert(), S.p('pelvis', u0), S.p('foot_l', u0), S.p('foot_r', u0), 0.08, '#2e3a48');
  }
  on('wing_glide wing_turn_l wing_turn_r wing_dive wing_climb wing_roll', S => cloth(S)); on('wing_boost', S => { cloth(S); pack(S, () => 1.2, false); }); on('wing_open', S => cloth(S, 1, 0.6)); on('wing_land', S => cloth(S, 0, 0, 0.2));

  // ---- boulders and other arguments -----------------------------------------------------------
  const rubble = (S: Stage, at: Vector3, u0: number) => { const s = S.s, t0 = u0 * S.dur; S.node('Crater', t => (t < t0 ? null : M(at.x, 0, at.z)), m => m(mat('stone', '#4b4640'), g => { for (let i = 0; i < 9; i++) { const a = i * 0.7 + 0.2 * Math.sin(i * 5), l = (0.34 + 0.16 * (i % 3)) * s; g.at(Math.sin(a) * l * 0.55, 0.004 * s, Math.cos(a) * l * 0.55, 0, a, 0, () => g.box(0.035 * s, 0.006 * s, l, 0)); } })); for (let i = 0; i < 9; i++) { const a = i * 2.4, v = v3(Math.sin(a) * (1 + (i % 3) * 0.5), 2 + (i % 4) * 0.55, Math.cos(a) * (0.9 + (i % 2) * 0.5)); S.node('Rubble', t => { const d = t - t0; if (d < 0) return null; const p = flight(S, v3(at.x + v.x * 0.1, 0.05, at.z + v.z * 0.1), v, d, 0.03 * s), k = Math.min(d, 0.7); return M(p.x, p.y, p.z, i + k * 5, k * 7); }, m => m(mat('stone', '#6d6a66'), g => g.sphere((0.035 + 0.012 * (i % 3)) * s, 5, 4, 1.2, 0.8, 1))); } };
  on('rage_smash', S => rubble(S, S.mid(0.5), 0.46)); on('rage_leap_land', S => rubble(S, S.mid(0.3), 0.24));
  const boulder = (S: Stage, at: (t: number, k: Sock) => Vector3, r: number, roll: (t: number) => number = () => 0) => { S.hands.add('l').add('r'); S.node('Boulder', (t, k) => { const p = at(t, k); return M(p.x, p.y, p.z, 0.4, roll(t)); }, m => m(mat('stone', '#77736c'), g => { g.sphere(r, 8, 6, 1.12, 0.92, 1); g.at(r * 0.4, r * 0.3, r * 0.35, 0.4, 0.7, 0, () => g.sphere(r * 0.62, 6, 5)); g.at(-r * 0.45, -r * 0.1, -r * 0.35, 0, 0.3, 0.5, () => g.sphere(r * 0.64, 6, 5)); })); };
  const both = (k: Sock) => pos(k('hand_l_socket')).add(pos(k('hand_r_socket'))).multiplyScalar(0.5), size = (S: Stage) => { const o = new Stage(S.R, CLIP.rage_lift_idle, true), w = o.hand('l', 0).x - o.hand('r', 0).x; return { r: Math.max(0.3 * S.s, w * 0.72), over: v3(0, Math.max(0.3 * S.s, w * 0.72) * 0.72, 0) }; };
  on('rage_lift_idle rage_lift_walk', S => { const { r, over } = size(S); boulder(S, (_t, k) => both(k).add(over), r); });
  on('rage_lift', S => { const { r, over } = size(S), g0 = 0.3, h = S.mid(g0), rest = v3(0, r * 0.86, Math.max(h.z + 0.32 * r, S.reach('z', 1, [g0], p => p.y < 0.4 * r && Math.abs(p.x) < 0.8 * r) + r * 0.7)), off = rest.clone().sub(h); boulder(S, (t, k) => (t < g0 * S.dur ? rest : both(k).add(off.clone().lerp(over, ease(g0 + 0.02, 0.86, t / S.dur)))), r); });
  on('rage_throw', S => { const { r, over } = size(S), u0 = 0.46, p = S.mid(u0).add(v3(0, r * 0.4, r * 0.6)); boulder(S, (t, k) => (t < u0 * S.dur ? both(k).add(over.clone().lerp(v3(0, r * 0.4, r * 0.6), ease(0.3, u0, t / S.dur))) : flight(S, p, v3(0, 2.6, 11), t - u0 * S.dur, r * 0.9)), r, t => Math.max(0, t - u0 * S.dur) * 5); });
  on('rage_slam', S => { const s = S.s, straw = mat('linen', '#c9a75c'); S.hands.add('l').add('r'); S.node('Straw dummy', (t, k) => { const h = both(k), { k: q } = slamAt(t / S.dur), a = q * 1.75, d = v3(Math.sin(a), Math.cos(a), 0.3 * Math.cos(a)).normalize(); return along(h, h.clone().add(d)); }, m => { m(straw, g => { for (const x of [-1, 1]) g.tube([v3(x * 0.03 * s, -0.08 * s, 0), v3(x * 0.07 * s, 0.4 * s, 0)], () => 0.05 * s, 6); g.at(0, 0.36 * s, 0, 0, 0, 0, () => g.lathe([[0, 0], [0.13 * s, 0.03 * s], [0.15 * s, 0.34 * s], [0.06 * s, 0.44 * s], [0, 0.44 * s]], 8, 1, 0.75)); g.at(0, 0.9 * s, 0, 0, 0, 0, () => g.sphere(0.11 * s, 8, 6)); for (const x of [-1, 1]) g.tube([v3(x * 0.12 * s, 0.7 * s, 0), v3(x * 0.4 * s, 0.86 * s, 0)], () => 0.04 * s, 6); }); m(mat('canvas', '#5a3a22'), g => { for (const y of [0.42, 0.78]) g.at(0, y * s, 0, 0, 0, 0, () => g.lathe([[0.13 * s, 0], [0.145 * s, 0.015 * s], [0.13 * s, 0.03 * s]], 8, 1, 0.75)); }); }); });
}

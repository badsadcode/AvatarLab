/**
 * The crew of a ship's gun. A gun has one size whoever serves it, so hands go to places in metres and every clip is made to measure (`forBody`): the match meets the vent of a dwarf's gun as well.
 * The measurements are those of BadShipyard's deck cannon (CannonFeature.cs), which NoorArmory's "Deck cannon on a slide" shares. Change them only together. The gun in the scenes is made in props-guns.ts.
 */
import { Matrix4, Vector3 } from 'three';
import { evalClip, joints, P, solve, type Clip, type ClipFn, type Pose, type Rig } from './anim';
import { act, both, breathe, CLIP, loop, sin, STAND } from './clipkit';
import { clamp, lerp, smooth } from './rng';

/** metres from the pivot on the deck: +Z is where the gun points, the barrel run out */
export const DECKGUN = { axis: 1, trunnion: 0.28, slideTop: 0.28, slideAft: -0.86, slideFore: 0.64, muzzle: 0.8, breech: -0.55, vent: -0.41, thick: 0.13, recoil: 0.42 };
/** a place beside a gun, looking along it, turned to the left by `turn` */
export const spot = (x: number, z: number, turn: number) => new Matrix4().makeTranslation(x, 0, z).multiply(new Matrix4().makeRotationY(turn));
const G = DECKGUN, inside = G.trunnion + G.muzzle - G.recoil;
/** where each of them stands beside the gun, and which way they look. Loading, aiming and firing are BadShipyard's `use_cannon_1_load`, `use_cannon_1` and `use_cannon_1_fire` */
export const GUNNERS: Record<string, Matrix4> = {
  cannon_ram: spot(0, inside + 1.5, Math.PI), cannon_load: spot(0, inside + 0.55, Math.PI), cannon_run_out: spot(0, -1.2, 0),
  cannon_aim: spot(0.62, G.trunnion + G.vent, Math.atan2(-0.62, 0.2 - G.trunnion - G.vent)), cannon_fire: spot(-0.62, G.trunnion + G.vent, Math.PI / 2),
};
/** a place on the gun as the gunner sees it */
const seen = (id: string, x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(GUNNERS[id].clone().invert());
/** when the shot goes off, and the barrel's way back in and out, as shares of the clip */
export const SHOT = 1.6 / 3.4, RUN = [0.2, 0.44, 0.52, 0.78] as const;
/** how far the gun still is from being run out, 1..0: two pushes */
export const runIn = (u: number) => 1 - 0.5 * smooth(RUN[0], RUN[1], u) - 0.5 * smooth(RUN[2], RUN[3], u);
/** how far the breech goes down while aiming, in degrees */
export const aimed = (u: number) => 2.5 * sin(u);

const LEG = 0.727, J = 'Ships & boats';
/** hand of side s at x y z metres (x to the LEFT, unlike the channels), held there however large the body is */
export const at = (s: 'l' | 'r', v: Vector3 | [number, number, number], p: Pose = {}): Pose => { const [x, y, z] = Array.isArray(v) ? v : v.toArray(), o: Pose = { [s + '.x']: s === 'l' ? x : -x, [s + '.y']: y, [s + '.z']: z, [s + '.m']: 1 }; for (const k in p) o[`${s}.${k}`] = p[k]; return o; };
/** the same place, but of a person of 1.75 m: others get it in proportion */
export const near = (s: 'l' | 'r', x: number, y: number, z: number, p: Pose = {}): Pose => ({ ...at(s, [x, y, z], p), [s + '.m']: 0 });
export const HANDS: Pose = { 'b.ik': 1, 'b.rs': 1, 'b.lg': 1, 'b.ho': 1, 'b.cl': 0 };
export const DOWN = P(HANDS, near('l', 0.27, 0.8, 0.06, { c: 0.3 }), near('r', -0.27, 0.8, 0.06, { c: 0.3 }));
/** where a point of the tool is from the hand that holds it, for a hand turned by bp by br */
export const swung = (side: 1 | -1, p: Pose, s: string, tool: [number, number]) => { const r = Math.PI / 180, a = (k: string) => (p[s + k] ?? 0) * r; return new Vector3(0, ...tool).applyMatrix4(new Matrix4().makeRotationY(side * a('.by')).multiply(new Matrix4().makeRotationX(a('.bp'))).multiply(new Matrix4().makeRotationZ(side * a('.br')))); };
/** turns metres into the channels of this body. Tools grow with their owner: `tool` is the point of it that has to stay where it is */
const measure = (leg: number, k: number, tool?: [number, number]): ClipFn => p => {
  for (const [s, side] of [['l', 1], ['r', -1]] as const) {
    const m = p[s + '.m'] ?? 0, q = lerp(1 / LEG, 1 / leg, m), d = tool && s === 'r' ? swung(side, p, s, tool).multiplyScalar((1 - k) * m) : new Vector3();
    p[s + '.x'] = (p[s + '.x'] + side * d.x) * q - side * (p.hx ?? 0) * m; p[s + '.y'] = (p[s + '.y'] + d.y) * q; p[s + '.z'] = (p[s + '.z'] + d.z) * q - (p.hz ?? 0) * m; delete p[s + '.m'];
  }
};
/** the lean this body needs to get its hands to the gun, at STEPS + 1 moments: 0 = as written, 1 = as deep as it goes */
const STEPS = 32, DEEP = { sp: 34, hz: 0.24, hy: -0.16 };
function leans(R: Rig, c: Clip, wanted: ClipFn): number[] {
  const L = R.b.legLen, tall = smooth(1.0, 1.25, R.b.bones[R.b.boneIndex.upperarm_l].bindPos.y), want = Array.from({ length: STEPS + 1 }, (_, i) => {
    const t = (i / STEPS) * c.dur, held = evalClip({ ...c, fn: wanted }, t), miss = (w: number) => { const p = lean(evalClip(c, t), w, tall), [l, r] = joints(R, solve(R, p, true), ['hand_l_socket', 'hand_r_socket']); let d = 0; for (const [s, side, h] of [['l', 1, l], ['r', -1, r]] as const) if (held[s + '.m'] === 1 && !p[s + '.wpn']) d = Math.max(d, h.distanceTo(new Vector3(side * p[s + '.x'] + (p.hx ?? 0), p[s + '.y'], p[s + '.z'] + (p.hz ?? 0)).multiplyScalar(L))); return d; };
    let best = 0, least = miss(0); for (let w = 0.125; w <= 1 && least > 0.008; w += 0.125) { const d = miss(w); if (d < least - 0.002) { least = d; best = w; } } return best;
  });
  // lean in and out gently, but never less than is needed
  return want.map((_, i) => Math.max(...want.map((w, j) => { const d = c.loop ? Math.min(Math.abs(i - j), STEPS - Math.abs(i - j)) : Math.abs(i - j); return w * (1 - smooth(1, 7, d)); })));
}
/** the hands stay where they are while the body goes down to them */
function lean(p: Pose, w: number, tall: number): Pose { const z = DEEP.hz * w; p.sp = (p.sp ?? 0) + DEEP.sp * w; p.np = (p.np ?? 0) - DEEP.sp * 0.6 * w; p.hz = (p.hz ?? 0) + z; p.hy = (p.hy ?? 0) + DEEP.hy * w * tall; for (const s of ['l', 'r']) p[s + '.z'] -= z; return p; }
/** makes a clip to measure for whoever plays it. `beside`: stands at the side of the gun; short arms bring their owner up to 15 cm closer. `own`: what the clip does by itself, where that depends on the length of the legs, and how fast it travels */
export const fit = (id: string, { tool, beside = false, own: per }: { tool?: [number, number]; beside?: boolean; own?: (leg: number) => { fn: ClipFn; speed: number } } = {}) => {
  const c = CLIP[id], mine = c.fn, ownOf = (leg: number) => per?.(leg).fn ?? mine, with_ = (leg: number, k: number) => { const own = ownOf(leg); return own ? both(own, measure(leg, k, tool)) : measure(leg, k, tool); }, done = new WeakMap<Rig, Clip>();
  const made = (R: Rig): Clip => { const step = beside ? clamp((0.44 - R.arm[0] - R.arm[1]) * 1.6, 0, 0.15) / R.b.legLen : 0, closer: ClipFn = p => { p.hz = (p.hz ?? 0) + step; p['l.fz'] += step; p['r.fz'] += step; }, fn = both(closer, with_(R.b.legLen, R.k)), plain: Clip = { ...c, forBody: undefined, fn, ...(per && { speed: per(R.b.legLen).speed }) }, w = leans(R, plain, ownOf(R.b.legLen) ?? (() => {})), tall = smooth(1.0, 1.25, R.b.bones[R.b.boneIndex.upperarm_l].bindPos.y); return { ...plain, fn: (p, t, u) => { fn(p, t, u); const x = u * STEPS, i = Math.min(STEPS - 1, Math.floor(x)); lean(p, lerp(w[i], w[i + 1], x - i), tall); } }; };
  c.fn = with_(LEG, 1); c.forBody = R => { let x = done.get(R); if (!x) done.set(R, (x = made(R))); return x; };
};

// ---- loading: the loader stands beside the pole, which passes in front of the belly
loop('cannon_ram', 'Ram a cannon', J, 'ship gunner load navy pirate fort', 2.4, P(STAND, HANDS, at('r', [0, G.axis, -0.2], { bp: 90, c: 0.92, eh: 20 }), { hx: 0.37, hyaw: -38, 'l.fx': 0.37, 'r.fx': -0.31, 'l.fz': 0.3, 'r.fz': -0.34, 'r.fyaw': 50, 'l.wpn': 1, 'l.gy': 0.5, 'l.bp': 0, 'l.br': 180, 'l.c': 0.92, 'l.eh': 20, 'l.x': 0, 'l.y': 1, 'l.z': 0.3, nyaw: 30 }),
  [[0, { 'r.z': -0.2, hz: -0.2, hy: -0.1, sp: 4, syaw: -14, 'l.gy': 0.5 }], [0.36, { 'r.z': 0.74, hz: 0.32, hy: -0.2, sp: 34, syaw: 24, 'l.gy': 0.16, 'r.fp': 26 }], [0.46, { 'r.z': 0.67 }], [0.54, { 'r.z': 0.76 }], [0.62, { 'r.z': 0.7, 'r.fp': 24, hz: 0.31, hy: -0.2, sp: 33, syaw: 24, 'l.gy': 0.16 }], [0.95, { 'r.z': -0.2, hz: -0.2, hy: -0.1, sp: 4, syaw: -14, 'l.gy': 0.5, 'r.fp': 0 }]]);
const BORE = 0.55;
act('cannon_load', 'Load a cannonball', J, 'ship gunner cannon shot ball navy pirate fort', 3, P(STAND, DOWN, near('r', -0.1, 0.98, 0.35, { bp: 0, br: -80, c: 0.3 }), near('l', 0.1, 0.94, 0.35, { br: -80, c: 0.3 }), { 'b.fx': 0.05, np: 14, sp: 4 }),
  [[0.12, { ...near('r', -0.1, 0.98, 0.35) }], [0.34, { ...at('r', [-0.02, G.axis - 0.045, BORE - 0.09], { br: -80 }), ...at('l', [0.13, G.axis + 0.06, BORE + 0.03], { br: 20, c: 0.35 }), sp: 14, hz: 0.04, hy: -0.03, 'l.fz': 0.14 }], [0.42, { ...at('r', [-0.02, G.axis - 0.02, BORE - 0.05]) }], [0.5, { ...at('r', [-0.01, G.axis, BORE - 0.13], { bp: -60, br: 0, c: 0.1 }) }], [0.6, { ...at('r', [0, G.axis, BORE - 0.02], { bp: -60, br: 0 }), sp: 18, hz: 0.08 }], [0.68, { ...at('r', [0, G.axis, BORE - 0.03]), sp: 17 }], [0.84, { sp: 4, hz: 0, ...near('r', -0.2, 0.95, 0.28, { br: 0, bp: 0, c: 0.3 }), ...near('l', 0.2, 0.92, 0.28, { br: 0 }) }]]);
/** the ball leaves the hand and is gone down the barrel at these moments */
export const LOADED = [0.42, 0.6] as const, MUZZLE_AHEAD = BORE;

// ---- running out: hands on both sides of the breech push all the way
const breech = (x: number, u: number) => seen('cannon_run_out', x, G.axis + 0.02, G.trunnion + G.breech + 0.02 - G.recoil * runIn(u));
act('cannon_run_out', 'Run a cannon out', J, 'ship gunner push heave gun navy pirate fort', 3.2, P(STAND, HANDS, near('l', 0.2, 0.86, 0.28, { c: 0.25 }), near('r', -0.2, 0.86, 0.28, { c: 0.25 }), { 'l.fz': 0.06, 'r.fz': -0.3, 'b.fx': 0.1, 'r.fyaw': 24 }),
  [[0.12, { 'l.m': 1, 'r.m': 1, 'b.bp': -62, 'b.br': 20, 'b.c': 0.12, 'b.eh': 30, sp: 20, hz: -0.06, hy: -0.12, np: -4 }], [0.2, { sp: 24, hz: -0.08, hy: -0.16, jaw: 0 }], [0.44, { sp: 32, hz: 0.1, hy: -0.14, 'r.fp': 16, jaw: 9 }], [0.52, { sp: 32, hz: 0.09, hy: -0.17, jaw: 2 }], [0.78, { sp: 42, hz: 0.26, hy: -0.18, 'r.fp': 32, np: -14, jaw: 10 }], [0.84, { 'l.m': 1, 'r.m': 1, 'b.bp': -62, 'b.br': 20, sp: 40, hz: 0.24, jaw: 0 }]],
  (p, _t, u) => { for (const [s, x] of [['l', 0.14], ['r', -0.14]] as const) { const m = p[s + '.m'] ?? 0, b = breech(x, u); p[s + '.x'] = lerp(p[s + '.x'], 0.14, m); p[s + '.y'] = lerp(p[s + '.y'], b.y, m); p[s + '.z'] = lerp(p[s + '.z'], b.z, m); } });

// ---- aiming: low behind the breech, eyes along the barrel
const top = (z: number, thick: number, u: number) => { const a = (-aimed(u) * Math.PI) / 180, y = thick, w = z - G.trunnion; return seen('cannon_aim', 0.03, G.axis + y * Math.cos(a) - w * Math.sin(a), G.trunnion + w * Math.cos(a) + y * Math.sin(a)); };
loop('cannon_aim', 'Aim a cannon', J, 'ship gunner sight elevate gun navy pirate fort', 4, P(STAND, HANDS, at('r', top(-0.22, 0.135, 0), { br: 90, c: 0.3, eh: 30 }), at('l', top(0.1, 0.13, 0), { br: 90, by: 20, c: 0.3, eh: 40 }), { 'l.fz': 0.06, 'r.fz': -0.24, 'b.fx': 0.12, 'r.fyaw': 30, 'b.kn': 14, hy: -0.2, hz: -0.1, hr: -4, sp: 40, syaw: 16, np: -16, nyaw: 40, nr: 6, hl: 0.3 }), [[0, { nyaw: 40, np: -16 }], [0.3, { np: -13 }], [0.7, { nyaw: 43, np: -19 }]],
  both(breathe(1), (p, _t, u) => { for (const [s, z, w] of [['r', -0.22, 0.135], ['l', 0.1, 0.13]] as const) { const v = top(z, w, u); p[s + '.x'] = s === 'l' ? v.x : -v.x; p[s + '.y'] = v.y; p[s + '.z'] = v.z; } p.hy = (p.hy ?? 0) - 0.012 * sin(u); }));

// ---- firing: the burning match meets the vent, the gunner turns away from it
export const MATCH: [number, number] = [0.53, 0.06];
const VENT = seen('cannon_fire', 0, G.axis + G.thick, G.trunnion + G.vent), lit = (up: number, away: number, turn: Pose) => at('r', VENT.clone().add(new Vector3(0, up, -away)).sub(swung(-1, P(at('r', [0, 0, 0], turn)), 'r', MATCH)), turn);
act('cannon_fire', 'Fire a cannon', J, 'ship gunner shoot navy pirate fort', 3.4, P(STAND, DOWN, near('r', -0.28, 0.98, 0.28, { bp: 20, c: 0.92, eh: 24 }), { 'b.fx': 0.08, 'l.fz': 0.06, 'r.fz': -0.12 }),
  [[0.14, { ...near('r', -0.34, 1.1, 0.28), 'r.bp': 14, nyaw: -10, hz: -0.02 }], [0.32, { ...lit(0.07, 0.02, { bp: 108, by: -55 }), sp: 4, hz: -0.1, hy: -0.06, nyaw: 0, np: 10 }], [0.38, { ...near('l', 0.16, 1.44, 0.24, { br: -20, bp: -20, by: -30, c: 0.15, eh: 50 }), nyaw: 44, np: 8, 'b.sh': 10 }], [0.44, { ...lit(0.004, 0, { bp: 112, by: -55 }) }], [0.475, { ...lit(0.004, 0, { bp: 112, by: -55 }) }], [0.55, { ...near('r', -0.42, 1.12, 0.26, { bp: 48, by: -20 }), sp: -4, hz: -0.18, hy: -0.12, syaw: 14, 'b.sh': 16 }], [0.68, { sp: 0, hy: -0.08 }], [0.85, { ...near('r', -0.3, 1.02, 0.28, { bp: 16, by: 0 }), ...near('l', 0.27, 0.8, 0.06, { bp: 0, br: 0, by: 0, eh: 0, c: 0.3 }), syaw: 0, nyaw: -20, np: -4, 'b.sh': 0, hz: 0, hy: 0 }]]);

fit('cannon_ram'); fit('cannon_load'); fit('cannon_run_out'); fit('cannon_aim', { beside: true }); fit('cannon_fire', { tool: MATCH, beside: true });

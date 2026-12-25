/**
 * The character controller of the playground: turns intentions (go there, jump, hit) into a position in the level and a pose from the animation library.
 * Pure logic, stepped with a time delta, so tests can run it without a screen.
 *
 * Every change of animation goes through `cut`: the difference between what was on screen and what comes next is remembered and fades out on top of
 * the new motion (inertial blending). Position and heading get the same treatment, so states may simply start where their clip needs them to.
 */
import { Quaternion, Vector3 } from 'three';
import { covered, WAVE, evalClip, graft, joints, mix, overlay, solve, type Clip, type Frame, type Pose, type Rig } from '../core/anim';
import { CLIP } from '../core/clips';
import { EQUIP } from '../core/equipment';
import { clamp, lerp, smooth } from '../core/rng';
import { ceilingAt, collide, groundAt, ledgeAhead, waterAt, type Dummy, type Ladder, type Ledge, type Level } from './level';

/** idle, then gaits by rising speed; `at` = which of them walking, moving and sprinting settle on */
export interface Style { label: string; idle: string; gaits: string[]; at: [number, number, number] }
export const STYLES: Record<string, Style> = {
  normal: { label: 'Normal', idle: 'idle', gaits: ['walk', 'jog', 'run', 'sprint'], at: [0, 2, 3] },
  confident: { label: 'Confident', idle: 'idle_heroic', gaits: ['walk_confident', 'jog', 'run', 'sprint'], at: [0, 0, 2] },
  happy: { label: 'Happy', idle: 'idle_happy', gaits: ['walk_happy', 'jog', 'run'], at: [0, 0, 2] },
  sad: { label: 'Sad', idle: 'idle_sad', gaits: ['walk_sad', 'walk_tired', 'jog'], at: [0, 0, 2] },
  tired: { label: 'Tired', idle: 'idle_tired', gaits: ['walk_tired', 'walk_heavy', 'jog'], at: [0, 0, 2] },
  old: { label: 'Old', idle: 'idle_old', gaits: ['walk_old', 'walk_tired', 'walk_casual'], at: [0, 0, 2] },
  drunk: { label: 'Drunk', idle: 'idle_drunk', gaits: ['walk_drunk', 'jog'], at: [0, 0, 1] },
  scared: { label: 'Scared', idle: 'idle_nervous', gaits: ['walk_scared', 'jog', 'run_scared'], at: [0, 0, 2] },
  sneaky: { label: 'Sneaky', idle: 'idle_guard', gaits: ['walk_sneaky', 'jog', 'run'], at: [0, 0, 2] },
  swagger: { label: 'Swagger', idle: 'idle_relaxed', gaits: ['walk_swagger', 'jog', 'run'], at: [0, 0, 2] },
  hurt: { label: 'Injured', idle: 'injured_idle', gaits: ['limp', 'jog'], at: [0, 0, 1] },
  heavy: { label: 'Heavy brute', idle: 'idle_monster', gaits: ['walk_heavy', 'brute_run', 'run'], at: [0, 1, 2] },
  zombie: { label: 'Zombie', idle: 'idle_zombie', gaits: ['zombie_drag', 'zombie_walk', 'zombie_run', 'zombie_sprint'], at: [0, 1, 2] },
  football: { label: 'Football', idle: 'soccer_idle', gaits: ['walk', 'soccer_jog', 'soccer_sprint'], at: [0, 1, 2] },
};
type Hold = 'none' | 'one' | 'two' | 'pole' | 'bat' | 'gun' | 'pistol' | 'bow';
interface Kit { ready?: string; hits: string[]; idle?: string; gaits?: string[]; crouch?: [string, string]; aim?: string; aimLow?: string; fire?: string; reload?: string }
const KIT: Record<Hold, Kit> = {
  none: { ready: 'fight_idle', hits: ['punch_l', 'punch_r', 'hook_l', 'uppercut'] },
  one: { ready: 'sword_idle', hits: ['sword_slash', 'sword_backhand', 'sword_overhead', 'sword_thrust'] },
  two: { ready: 'great_idle', hits: ['great_cleave', 'great_rising', 'great_smash'] },
  pole: { ready: 'spear_idle', hits: ['spear_thrust', 'staff_swing', 'staff_overhead'] },
  bat: { ready: 'bat_ready', hits: ['bat_swing', 'great_smash'] },
  gun: { idle: 'rifle_idle', gaits: ['walk_rifle', 'run_rifle', 'sprint_rifle'], crouch: ['rifle_crouch', 'rifle_crouch_walk'], aim: 'rifle_aim', aimLow: 'rifle_crouch_aim', fire: 'rifle_fire', reload: 'rifle_reload', hits: ['rifle_butt'] },
  pistol: { idle: 'pistol_ready', gaits: ['pistol_walk', 'pistol_run', 'pistol_sprint'], crouch: ['pistol_crouch', 'pistol_crouch_walk'], aim: 'pistol_aim', aimLow: 'pistol_crouch_aim', fire: 'pistol_fire', reload: 'pistol_reload', hits: ['punch_l'] },
  bow: { aim: 'bow_aim', fire: 'bow_shoot', hits: ['kick'] },
};
/** a place where E starts something: sit, open, warm hands */
export interface Spot { id: string; label: string; x: number; y: number; z: number; yaw: number; reach?: number; enter?: string; loop?: string; exit?: string; /** something to steer: moving does not get you off it, E does */ drive?: boolean }
export interface Intent { /** where to go in the world, length 0..1 */ x: number; z: number; /** where the camera looks */ yaw: number; sprint: boolean; walk: boolean; aim: boolean; /** held: climb faster, keep pulling up */ jump: boolean }
export type Happening = { type: 'step' | 'land' | 'splash' | 'jump' | 'swing' | 'spot'; id?: string; hard?: number } | { type: 'hit'; dummy: number; dir: [number, number]; force: number } | { type: 'shot'; from: [number, number, number]; dir: [number, number, number] } | { type: 'kick'; dir: [number, number]; force: number };
type Mode = 'ground' | 'air' | 'ladder' | 'hang' | 'swim' | 'script' | 'move' | 'show' | 'spot';
/** a one-off move. `script`: follows its own path through the level from an anchor. `move`: ordinary step on the ground, walls and drops still count */
interface Move { clip: Clip; t: number; rate: number; upper?: boolean; hitAt?: number; free?: number; anchor?: { x: number; y: number; z: number; yaw: number; up: number; along: number }; then?: () => void; tall?: number; hold?: boolean }

const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), damp = (a: number, b: number, k: number, dt: number) => lerp(a, b, 1 - Math.exp(-k * dt));
const FWD = (yaw: number): [number, number] => [Math.sin(yaw), Math.cos(yaw)];

export class Player {
  mode: Mode = 'ground'; x = 0; y = 0; z = 0; yaw = 0; speed = 0; vy = 0; crouch = false; style = 'normal'; hold: Hold = 'none'; shield = false;
  /** id of the animation that dominates right now, and the one worn on top of it */ now = 'idle'; over = '';
  events: Happening[] = []; spots: Spot[] = []; busy = 0;
  /** what goes on screen */ out: Frame = { rot: [], root: new Vector3(), pelvis: new Vector3() }; at = new Vector3(); face = 0;
  private R!: Rig; private L = 0.85; private H = 1.75; r = 0.25; step = 0.35;
  private ph = 0; private idleT = 0; private early = 0; private move: Move | null = null; private combo = 0; private comboT = 0; private alert = 0; private airT = 0; private peak = 0; private leap = false; private ladder: Ladder | null = null; private ledge: Ledge | null = null; private spot: Spot | null = null; private t = 0;
  private vx = 0; private vz = 0; private gd = { l: 0, r: 0 }; private bodyY = 0; private lean = 0; private side = ''; private noGrab = 0; private stage = '';
  private hang = { y: 1.8, z: 0.2 }; private rung = { y: 1.4, z: 0.4 }; private edge = { y: 0, z: 0.4 }; private floatY = 0; private treadY = 0;
  private wave = 0; private last: { rot: Quaternion[]; pelvis: Vector3; at: Vector3; face: number } | null = null; private off: { rot: Quaternion[]; pelvis: Vector3; at: Vector3; face: number; t: number; dur: number } | null = null; private want = 0;

  constructor(public level: Level, rig: Rig) { [this.x, this.y, this.z] = level.spawn; this.bodyY = this.y; this.setRig(rig); }
  /** a new body or new gear: measure what the climbing and swimming clips need */
  setRig(R: Rig) {
    const same = this.R && this.R.n === R.n; this.R = R; this.L = R.b.legLen; this.H = R.b.height; this.r = clamp(0.155 * this.H, 0.16, 0.4); this.step = Math.max(0.21, 0.42 * this.L); if (!same) this.last = this.off = null;
    const probe = (id: string, u: number, j: string) => joints(R, solve(R, evalClip(CLIP[id], u * CLIP[id].dur), false), [j])[0], h = probe('hang', 0, 'hand_l'), l = probe('climb_ladder', 0, 'hand_l_socket'), w = probe('climb_out_water', 0.16, 'hand_l');
    this.hang = { y: h.y, z: h.z }; this.rung = { y: l.y, z: l.z }; this.edge = { y: w.y, z: w.z }; this.floatY = probe('swim', 0, 'pelvis').y + 0.035 * this.H; this.treadY = probe('tread_water', 0, 'head').y + 0.01 * this.H;
    const eq = R.b.recipe.equipment.filter(e => !e.hidden && EQUIP[e.type]), hand = eq.find(e => /^hand_/.test(e.socket) && !['item', 'back', 'shield'].includes(EQUIP[e.type].hold)), k = hand && EQUIP[hand.type].hold; this.shield = eq.some(e => EQUIP[e.type].hold === 'shield');
    this.hold = !hand ? 'none' : k === 'two' && /^(spear|halberd|scythe|pitchfork|staff)$/.test(hand.type) ? 'pole' : k === 'two' && /bat/.test(hand.type) ? 'bat' : (k as Hold);
  }
  get legLen() { return this.L; } get height() { return this.H; } get rungGap() { return 0.39 * this.L; }
  private get kit() { return KIT[this.hold]; } private get tall() { return (this.move?.tall ?? (this.crouch ? 0.66 : 0.98)) * this.H; }
  /** blend from whatever is on screen to whatever comes next */
  private cut(dur = 0.18) { this.want = Math.max(this.want, dur); }
  private go(m: Mode, dur = 0.18) { if (this.mode !== m) this.cut(dur); this.mode = m; if (m !== 'move' && m !== 'script') this.move = null; }
  respawn() { [this.x, this.y, this.z] = this.level.spawn; this.bodyY = this.y; this.vy = this.speed = this.vx = this.vz = 0; this.crouch = false; this.go('ground'); this.last = this.off = null; }

  // ---- what the player can ask for ------------------------------------------------------------
  jump(it: Intent) {
    this.early = 0;
    if (this.seat?.drive) return; if (this.mode === 'show' || this.mode === 'spot') return this.leave(); if (this.mode === 'swim') return void this.leaveWater(); if (this.mode === 'ladder') { this.noGrab = 0.5; const [fx, fz] = FWD(this.yaw); this.vx = -fx * 2; this.vz = -fz * 2; this.vy = 1.5 * this.L; this.launch(false); return; }
    if (this.mode === 'hang') return this.pullUp(); if (this.mode !== 'ground') return; if (this.crouch) { this.toggleCrouch(); return; }
    const moving = this.speed > 1.6 * this.L, g = ledgeAhead(this.level, this.x, this.y, this.z, this.yaw, (moving ? 1.5 : 0.95) * this.L + this.r, this.step, this.hang.y + 0.1 * this.L);
    if (g && Math.hypot(it.x, it.z) + (moving ? 1 : 0) + (g.top - this.y > 0.7 * this.L ? 1 : 0) > 0) { if (g.deep < 0.5 * this.L && g.beyond < g.top - 0.3 * this.L && g.top - this.y < 1.25 * this.L) return this.vault(g, moving); if (g.top - this.y > 0.72 * this.L) return this.mantle(g); }
    if (moving && !g) { const far = ledgeAhead(this.level, this.x, this.y, this.z, this.yaw, 1.5 * this.L + this.r + this.speed * 0.4, 0.45 * this.L, 1.25 * this.L); if (far && far.deep < 0.5 * this.L && far.beyond < far.top - 0.3 * this.L) { this.early = 0.6; return; } } // a step or two too soon for the fence: keep running, `ground` vaults on arrival
    if (ceilingAt(this.level, this.x, this.z, this.y + 0.5 * this.H, this.r * 0.6) < this.y + 1.15 * this.H) return;
    this.vy = Math.sqrt(2 * this.g * (moving ? 0.62 : 0.78) * this.L); this.launch(moving); if (g && !moving && Math.hypot(it.x, it.z) > 0.2) { const [fx, fz] = FWD(this.yaw); this.vx = fx * 1.5 * this.L; this.vz = fz * 1.5 * this.L; this.hop = true; } this.events.push({ type: 'jump' });
  }
  private get g() { return 17 * (this.L / 0.85); }
  private launch(leap: boolean) { this.leap = leap; this.airT = 0; this.peak = this.y; this.go('air', 0.1); }
  toggleCrouch() { if (this.mode === 'hang') { this.noGrab = 0.6; this.vy = 0; return this.launch(false); } if (this.mode === 'ladder') { this.noGrab = 0.6; this.vy = 0; return this.launch(false); } if (this.mode !== 'ground') return; if (!this.crouch && this.speed > 4.8 * this.L && this.hold !== 'gun') { this.crouch = true; return this.start('slide', { tall: 0.5, free: 0.8 }); } if (this.crouch && !this.headroom()) return; this.crouch = !this.crouch; this.cut(0.22); }
  private headroom() { return ceilingAt(this.level, this.x, this.z, this.y + 0.3 * this.H, this.r * 0.7) > this.y + this.H * 1.02; }
  dodge(it: Intent) { if (this.mode !== 'ground') return; const l = Math.hypot(it.x, it.z); if (l > 0.2) { this.yaw = Math.atan2(it.x, it.z); this.cut(0.12); return this.start('roll', { tall: 0.5, free: 0.86 }); } this.start('dodge_back', { free: 0.8 }); }
  attack(it: Intent) {
    if (this.mode === 'show') this.leave(); if (this.mode !== 'ground' && !(this.mode === 'move' && this.move!.hitAt === undefined && this.move!.t > 0.6 * this.move!.clip.dur)) return; const k = this.kit;
    if (k.fire && (it.aim || this.hold !== 'bow')) { if (this.move && this.move.t < 0.18) return; this.alert = 3; if (!it.aim) { this.yaw = it.yaw; this.cut(0.12); } return this.start(k.fire, { upper: true, hitAt: this.hold === 'bow' ? 0.62 : 0.06, free: this.hold === 'bow' ? 0.9 : 0.3 }); }
    if (this.style === 'zombie' && this.hold === 'none') return this.strike(['claw', 'zombie_lunge', 'bite'][this.combo++ % 3], it);
    this.strike(k.hits[(this.combo = this.comboT > 0 ? this.combo + 1 : 0) % k.hits.length], it);
  }
  /** kicks a ball, or somebody */
  kick(it: Intent) { if (this.mode === 'show') this.leave(); if (this.mode !== 'ground') return; const run = this.speed > 1.5 * this.L; if (this.style === 'football') this.strike(run ? 'soccer_shot' : 'soccer_pass', it, 0.55); else this.strike(this.crouch ? 'kick_low_r' : ['kick', 'roundhouse_r', 'kick_high_l'][this.combo++ % 3], it); }
  special() { if (this.mode !== 'ground') return; if (this.kit.reload) return this.start(this.kit.reload, { upper: true, free: 1 }); if (this.shield) return this.start('shield_bash', { hitAt: 0.45, free: 0.9 }); this.start('cast_spell', { free: 0.9 }); }
  private strike(id: string, it: Intent, hitAt = 0.46) { const l = Math.hypot(it.x, it.z); this.alert = 5; this.comboT = CLIP[id].dur + 0.5; const upper = l > 0.2 && this.speed > 1.2 * this.L && !/kick|round|soccer|lunge/.test(id); if (l > 0.2 && !upper) { this.yaw = Math.atan2(it.x, it.z); } this.cut(0.1); this.start(id, { hitAt, upper, free: 0.72, rate: 1.15 }); this.events.push({ type: 'swing', id }); }
  /** any clip of the library, on the spot, until the player walks off */
  show(id: string) { const c = CLIP[id]; if (!c || !['ground', 'show', 'move', 'spot'].includes(this.mode) || this.seat?.drive) return; this.spot = null; this.speed = 0; this.crouch = false; this.mode = 'show'; this.cut(0.25); this.move = { clip: c.forBody?.(this.R) ?? c, t: 0, rate: 1 }; }
  /** nearest thing to use */
  prompt(): { spot?: Spot; ladder?: Ladder; label: string } | null {
    if (this.mode === 'hang') return { label: 'Space: pull up, C: let go' }; if (this.mode === 'spot') return { label: this.spot?.drive ? 'W A S D: drive, E: get out' : 'Move to get up' }; if (this.mode !== 'ground') return null;
    let best: Spot | null = null, d = Infinity; for (const s of this.spots) { const e = Math.hypot(s.x - this.x, s.z - this.z); if (Math.abs(s.y - this.y) < 1 && e < (s.reach ?? 1.3) && e < d) { d = e; best = s; } } if (best) return { spot: best, label: best.label };
    for (const l of this.level.ladders) { const [fx, fz] = FWD(l.yaw), dx = this.x - l.x, dz = this.z - l.z, side = Math.abs(dx * fz - dz * fx), ahead = dx * fx + dz * fz; if (side < 0.7 && Math.abs(ahead) < 1.1) { if (Math.abs(this.y - l.y0) < 0.5 && ahead < 0) return { ladder: l, label: 'Climb the ladder' }; if (Math.abs(this.y - l.y1) < 0.3) return { ladder: l, label: 'Climb down' }; } }
    return null;
  }
  /** the seat in use, and how long */
  get seat() { return this.mode === 'spot' ? this.spot : null; }
  /** clip and moment on show, for the things that go with it */
  get acting() { return this.move && (this.mode === 'show' || this.mode === 'script') ? { id: this.move.clip.id, t: this.move.t, clip: this.move.clip, anchor: this.move.anchor } : null; }
  /** id of the thing being used, getting on and off included */ using = '';
  /** seconds since the body settled there */ get t0() { return this.t; } get radius() { return this.r; }
  /** carried along by whatever is being ridden */
  carry(x: number, y: number, z: number, yaw: number) { this.x = x; this.z = z; this.y = this.bodyY = y; this.yaw = yaw; }
  use() {
    if (this.mode === 'spot' || this.mode === 'show') return this.leave(); if (this.mode === 'ladder') return this.toggleCrouch(); const p = this.prompt(); if (!p) return;
    if (p.ladder) return this.mount(p.ladder, this.y > (p.ladder.y0 + p.ladder.y1) / 2);
    if (p.spot) { const s = p.spot; this.spot = s; this.using = s.id; this.speed = 0; this.crouch = false; this.events.push({ type: 'spot', id: s.id }); const sit = () => { if (s.loop) { const e = s.enter ? evalClip(CLIP[s.enter], CLIP[s.enter].dur) : {}, [fx, fz] = FWD(s.yaw), a = (e.rz ?? 0) * this.L, b = (e.rx ?? 0) * this.L; this.x = s.x + fx * a + fz * b; this.y = s.y; this.z = s.z + fz * a - fx * b; this.yaw = s.yaw; this.t = 0; this.stage = s.loop; this.go('spot', 0.2); } else this.go('ground', 0.2); }; if (s.enter) this.script(s.enter, s.x, s.y, s.z, s.yaw, 1, 1, sit, 0.35); else { this.cut(0.45); sit(); } }
  }
  private leave() { const s = this.spot; if (this.mode === 'spot' && s?.exit) { this.spot = null; return this.script(s.exit, s.x, s.y, s.z, s.yaw, 1, 1, () => this.go('ground', 0.2)); } this.spot = null; this.move = null; this.go('ground', 0.3); }

  // ---- moves ------------------------------------------------------------------------------------
  private start(id: string, o: Partial<Move> = {}) { const c = CLIP[id]; this.move = { clip: c, t: 0, rate: 1, ...o }; this.cut(0.12); if (!o.upper) { this.mode = 'move'; this.now = id; } }
  private script(id: string, x: number, y: number, z: number, yaw: number, up = 1, along = 1, then?: () => void, dur = 0.2, t = 0) { this.cut(dur); this.mode = 'script'; this.move = { clip: CLIP[id], t, rate: 1, anchor: { x, y, z, yaw, up, along }, then }; this.speed = 0; this.vy = 0; this.scripted(); }
  private vault(g: Ledge, run: boolean) {
    const id = run ? 'fence_vault_run' : 'fence_vault', [fx, fz] = FWD(g.yaw), mid = run ? 1.62 : 0.98, h = (g.top - this.y) / this.L, d = (g.x - this.x) * fx + (g.z - this.z) * fz + g.deep / 2, out = this.speed, y = this.y; // `mid`: where the clip crosses the obstacle
    this.script(id, this.x + fx * (d - mid * this.L), y, this.z + fz * (d - mid * this.L), g.yaw, clamp(0.62 + h * 0.5, 0.8, 1.35), 1, () => { this.speed = out * 0.8; const q = groundAt(this.level, this.x, this.z, this.y + this.step); if (q < this.y - this.step) { this.vy = 0; const [a, b] = FWD(this.yaw); this.vx = a * this.speed; this.vz = b * this.speed; this.launch(true); } else this.go('ground', 0.16); }, 0.3); }
  /** up onto something at waist to chest height, using the last part of the pull-up */
  private mantle(g: Ledge) { const up = this.hang.y / (1.6 * this.L), c = CLIP.climb_up, rise = 1.6 - (g.top - this.y) / this.L / up; let t = 0; while (t < 0.6 * c.dur && (evalClip(c, t).ry ?? 0) < rise) t += 0.02; this.climb(g, t, 0.3); }
  private climb(g: Ledge, t = 0, dur = 0.2) { const [fx, fz] = FWD(g.yaw), k = this.hang.z + 0.02; this.script('climb_up', g.x - fx * k, g.top - this.hang.y, g.z - fz * k, g.yaw, this.hang.y / (1.6 * this.L), (k + this.r + 0.08) / (0.62 * this.L), () => { this.y = g.top; this.go('ground', 0.2); }, dur, t); this.move!.rate = 1.25; }
  private pullUp() { if (this.ledge) this.climb(this.ledge); }
  private grab(g: Ledge) { this.ledge = g; const [fx, fz] = FWD(g.yaw), k = this.hang.z + 0.02; this.x = g.x - fx * k; this.z = g.z - fz * k; this.y = g.top - this.hang.y; this.yaw = g.yaw; this.vy = this.speed = 0; this.t = 0; this.go('hang', 0.22); this.airT = 0; }
  private mount(l: Ladder, top: boolean) { this.ladder = l; const [fx, fz] = FWD(l.yaw), k = this.rung.z + 0.06; this.x = l.x - fx * k; this.z = l.z - fz * k; this.yaw = l.yaw; this.y = top ? l.y1 - 1.3 * this.L : l.y0 + 0.12; this.speed = 0; this.crouch = false; this.go('ladder', top ? 0.55 : 0.3); }
  private leaveWater() { const w = waterAt(this.level, this.x, this.z); if (!w) return; const g = ledgeAhead(this.level, this.x, w.top, this.z, this.yaw, this.r + 0.35, -0.05, 0.6 * this.L); if (!g) return; const [fx, fz] = FWD(g.yaw), k = this.edge.z - 0.06; this.script('climb_out_water', g.x - fx * k, g.top, g.z - fz * k, g.yaw, 1, Math.max(1, (k + this.r + 0.05) / (0.8 * this.L)), () => { this.y = g.top; this.go('ground', 0.2); }, 0.3); this.move!.rate = 1.2; }

  // ---- every frame ------------------------------------------------------------------------------
  update(dt: number, it: Intent): Frame {
    let left = Math.min(dt, 0.1), p: Pose | null = null; while (left > 1e-6) { const h = Math.min(left, 1 / 60); p = this.tick(h, it); left -= h; if (this.off) this.off.t += h; if (this.want && left > 1e-6) this.finish(p, 0); /* a cut in the middle of a long frame */ } return this.finish(p ?? {}, dt);
  }
  private tick(dt: number, it: Intent): Pose {
    this.alert = Math.max(0, this.alert - dt); this.comboT = Math.max(0, this.comboT - dt); this.noGrab = Math.max(0, this.noGrab - dt); this.idleT += dt; const q = this.queue; this.queue = null; q?.(); const m = this.move; this.over = ''; this.lift = 0;
    if (m) { const t0 = m.t; m.t += dt * m.rate; if (m.hitAt !== undefined && t0 < m.hitAt * m.clip.dur && m.t >= m.hitAt * m.clip.dur) this.impact(m, it); }
    switch (this.mode) { case 'ground': return this.ground(dt, it); case 'air': return this.air(dt, it); case 'move': return this.moving(dt, it); case 'script': return this.scripted(); case 'ladder': return this.onLadder(dt, it); case 'hang': return this.hanging(dt, it); case 'swim': return this.swim(dt, it); case 'show': return this.showing(dt, it); case 'spot': return this.atSpot(dt, it); }
  }
  /** walk the body over the floor by a distance, returns how far it really got */
  private slide(dx: number, dz: number): number { const x = this.x, z = this.z, p = { x: x + dx, y: this.y, z: z + dz }; collide(this.level, p, this.r, this.step, this.tall); this.x = p.x; this.z = p.z; return Math.hypot(p.x - x, p.z - z); }
  /** stay on the floor, or notice there is none */
  private settle(): boolean { const g = groundAt(this.level, this.x, this.z, this.y + this.step, this.r * 0.6); if (g < this.y - this.step * 1.05) return false; this.y = g; return true; }
  private fall() { const [fx, fz] = FWD(this.yaw); this.vx = fx * this.speed; this.vz = fz * this.speed; this.vy = 0; this.launch(false); this.airT = 0.2; }

  private ground(dt: number, it: Intent): Pose {
    if (this.early > 0) { this.early -= dt; if (this.speed > 1.6 * this.L && ledgeAhead(this.level, this.x, this.y, this.z, this.yaw, 1.4 * this.L + this.r, this.step, 1.25 * this.L)) { this.early = 0; this.queue = () => this.jump(it); } }
    const k = this.kit, len = Math.min(1, Math.hypot(it.x, it.z)), st = STYLES[this.style], L = this.L, plain = this.style === 'normal';
    const gaits = plain && k.gaits ? k.gaits : st.gaits, at: Style['at'] = plain && k.gaits ? [0, 1, 2] : st.at, low = k.crouch ?? ['crouch_idle', 'crouch_walk'], aiming = it.aim && !!k.aim; if (this.crouch && this.headroom() && it.sprint && len > 0.5) { this.crouch = false; this.cut(0.2); }
    if (aiming !== this.aimed) { this.aimed = aiming; this.cut(0.22); } if (this.move && !this.move.upper) this.move = null; if (this.move && this.move.t >= this.move.clip.dur) { this.move = null; this.cut(0.2); }
    const idle = CLIP[this.crouch ? low[0] : plain && k.idle ? k.idle : this.alert > 0 && !aiming && k.ready && !k.fire && this.style !== 'zombie' ? k.ready : st.idle], ladder = this.crouch ? [CLIP[low[1]]] : gaits.map(g => CLIP[g]); let p: Pose;
    if (aiming) { // face where the camera looks and step sideways or back
      const a = angle(Math.atan2(it.x, it.z) - it.yaw), goal = len > 0.1 ? 1.15 * L * (this.crouch ? 0.6 : 1) : 0; this.speed = damp(this.speed, goal, 12, dt); this.yaw += angle(it.yaw - this.yaw) * (1 - Math.exp(-14 * dt)); if (len > 0.1) { this.vx = damp(this.vx, it.x / len, 12, dt); this.vz = damp(this.vz, it.z / len, 12, dt); }
      const got = this.slide(this.vx * this.speed * dt, this.vz * this.speed * dt), q = this.crouch ? 'crouch_walk' : Math.abs(a) < 0.9 ? 'walk' : Math.abs(a) > 2.2 ? 'walk_back' : a > 0 ? 'strafe_l' : 'strafe_r', id = this.crouch && Math.abs(a) > 1.6 ? 'crouch_walk_back' : q; if (len > 0.1 && id !== this.side) { this.side = id; this.cut(0.18); } const c = CLIP[this.side || 'walk'], v = got / dt / L, w = smooth(0, 0.8, v); this.ph = (this.ph + (dt * Math.max(v, 0.5 * w) / (c.speed! * c.dur))) % 1;
      const aim = CLIP[this.crouch ? k.aimLow ?? k.aim! : k.aim!], still = evalClip(aim, this.idleT); if (this.now !== aim.id && this.now !== c.id) this.cut(0.2); this.now = w > 0.5 ? c.id : aim.id; p = w > 0 ? mix(overlay(evalClip(CLIP[this.crouch ? low[0] : 'idle_guard'], this.idleT), still), overlay(evalClip(c, this.ph * c.dur), still), w) : still; if (w > 0 && w < 1) p = mix(still, p, smooth(0, 0.3, w)); if (w > 0.5) this.over = aim.id;
    } else {
      if (this.side) { this.side = ''; this.cut(0.2); }
      const n = ladder.length - 1, cruise = (i: number) => ladder[Math.min(n, i)].speed! * L, goal = len < 0.08 ? 0 : (this.crouch ? cruise(0) : cruise(at[it.sprint ? 2 : it.walk ? 0 : 1])) * (it.walk || it.sprint ? 1 : lerp(0.35, 1, len)), turn = len < 0.08 ? 0 : angle(Math.atan2(it.x, it.z) - this.yaw), was = this.yaw;
      if (len >= 0.08) this.yaw += clamp(turn * (1 - Math.exp(-12 * dt)), -10 * dt, 10 * dt); const aim = goal * Math.max(0.12, Math.cos(turn) * 0.5 + 0.5) ** 1.5; this.speed += clamp(aim - this.speed, -16 * L * dt, 9 * L * dt); if (this.speed < 0.02 * L && !goal) this.speed = 0;
      const [fx, fz] = FWD(this.yaw), got = this.slide(fx * this.speed * dt, fz * this.speed * dt) / dt; if (got < this.speed * 0.9) this.speed = damp(this.speed, got, 14, dt); this.lean = damp(this.lean, clamp((angle(this.yaw - was) / dt) * this.speed * 1.1, -14, 14), 8, dt);
      const v = this.speed / L; let i = 0; while (i < n && v > ladder[i].speed!) i++; const B = ladder[i], A = i ? ladder[i - 1] : null, w = A ? clamp((v - A.speed!) / (B.speed! - A.speed!), 0, 1) : clamp(v / B.speed!, 0, 1), S = (c: Clip) => c.speed! * c.dur, over = Math.max(1, v / B.speed!);
      // cadence follows from the distance really covered, so a planted foot stays where it is at any speed
      if (v > 0.01) { const f0 = this.ph; this.ph = (this.ph + dt * (A ? v / lerp(S(A), S(B), w) : over / B.dur)) % 1; if ((f0 < 0.02 || f0 > 0.9) !== (this.ph < 0.02 || this.ph > 0.9) || (f0 < 0.5 && this.ph >= 0.5)) this.events.push({ type: 'step', hard: v }); } else this.ph = 0;
      const id = w < 0.5 ? (A ?? idle).id : B.id; if (this.now !== id) { if (!(ladder.some(c => c.id === this.now) || this.now === idle.id)) this.cut(0.2); else if (id === idle.id && ladder.length && this.last && this.stage !== idle.id) this.cut(0.12); this.now = id; } this.stage = idle.id;
      p = this.blend(A ? evalClip(A, this.ph * A.dur) : evalClip(idle, this.idleT), evalClip(B, this.ph * B.dur), w); p.sr = (p.sr ?? 0) - this.lean; p.hr = (p.hr ?? 0) - this.lean * 0.4;
    }
    if (this.move?.upper) { if (this.move.t > (this.move.free ?? 1) * this.move.clip.dur) { this.move = null; this.cut(0.25); } else { p = overlay(p, evalClip(this.move.clip, this.move.t)); this.over = this.move.clip.id; } }
    if (!this.settle()) this.queue = () => this.fall(); return p;
  }
  /** a strike, a roll, a slide: the clip's own travel moves the character, walls and drops included */
  private moving(dt: number, it: Intent): Pose {
    const m = this.move!, a = evalClip(m.clip, m.t - dt * m.rate), b = evalClip(m.clip, m.t), [fx, fz] = FWD(this.yaw), dz = ((b.rz ?? 0) - (a.rz ?? 0)) * this.L, dx = ((b.rx ?? 0) - (a.rx ?? 0)) * this.L; this.slide(fx * dz + fz * dx, fz * dz - fx * dx); this.speed = damp(this.speed, Math.max(0, dz / dt), 10, dt); this.now = m.clip.id; const ry = b.ry; b.rx = b.rz = b.ry = 0; if (ry) this.lift = ry * this.L;
    const done = m.t >= m.clip.dur, go = Math.hypot(it.x, it.z) > 0.2 && m.t > (m.free ?? 1) * m.clip.dur; if (done || go) this.queue = () => { this.go('ground', 0.2); if (!this.crouch && !this.headroom()) this.crouch = true; m.then?.(); }; if (!this.settle()) this.queue = () => this.fall(); return b;
  }
  private lift = 0; private hop = false;
  private scripted(): Pose {
    const m = this.move!, a = m.anchor!, p = evalClip(m.clip, m.t), [fx, fz] = FWD(a.yaw), z = (p.rz ?? 0) * this.L * a.along, x = (p.rx ?? 0) * this.L; this.x = a.x + fx * z + fz * x; this.z = a.z + fz * z - fx * x; this.y = a.y + (p.ry ?? 0) * this.L * a.up; this.yaw = a.yaw + ((p.ryaw ?? 0) * Math.PI) / 180; this.now = m.clip.id; p.rx = p.ry = p.rz = p.ryaw = 0;
    if (m.t >= m.clip.dur) this.queue = () => { this.bodyY = this.y; this.go('ground', 0.2); m.then?.(); }; return p;
  }
  /** blend two gaits. Arms that hang and arms that hold a guard have nothing halfway in common, so those switch over with a cut */
  private blend(a: Pose, b: Pose, w: number): Pose { const kind = (p: Pose) => (['l.ik', 'r.ik', 'l.wpn', 'l.ho', 'r.ho'].map(k => ((p[k] ?? 0) > 0.5 ? 1 : 0)).join('')), q = mix(a, b, w), ka = kind(a), kb = kind(b); if (ka === kb) { if (this.arms && this.arms !== ka) this.cut(0.2); this.arms = ka; return { ...q }; } const pick = w > (this.arms === kb ? 0.3 : 0.45) ? b : a, k = kind(pick); if (this.arms !== k) this.cut(0.2); this.arms = k; return graft(q, pick); }
  /** what happens once this frame is on screen: the switch and the first pose after it have to fall in the same tick */ private queue: (() => void) | null = null;
  private arms = ''; private aimed = false;
  private air(dt: number, it: Intent): Pose {
    const L = this.L, len = Math.hypot(it.x, it.z); if (!this.airT) { const [fx, fz] = FWD(this.yaw); if (this.speed) { this.vx = fx * this.speed; this.vz = fz * this.speed; } else if (this.noGrab < 0.4 && !this.hop) this.vx = this.vz = 0; this.hop = false; } this.airT += dt;
    if (len > 0.1) { const top = Math.max(2.2 * L, this.speed); this.vx = damp(this.vx, it.x * top, 5, dt); this.vz = damp(this.vz, it.z * top, 5, dt); this.yaw += angle(Math.atan2(it.x, it.z) - this.yaw) * (1 - Math.exp(-5 * dt)); }
    this.vy -= this.g * dt; if (this.vy > 0 && ceilingAt(this.level, this.x, this.z, this.y + 0.6 * this.H, this.r * 0.5) < this.y + this.H + this.vy * dt) this.vy = 0; const p = { x: this.x + this.vx * dt, y: this.y, z: this.z + this.vz * dt }, hit = collide(this.level, p, this.r, 0.12 * L, this.tall); this.x = p.x; this.z = p.z; if (hit && this.vy < 0) { const d = this.vx * hit.nx + this.vz * hit.nz; if (d < 0) { this.vx -= hit.nx * d; this.vz -= hit.nz * d; } } this.y += this.vy * dt; this.peak = Math.max(this.peak, this.y);
    const w = waterAt(this.level, this.x, this.z); if (w && this.y < w.top - 0.5 * L) { this.events.push({ type: 'splash', hard: -this.vy }); this.speed = Math.hypot(this.vx, this.vz) * 0.5; this.t = 0; this.go('swim', 0.35); return evalClip(CLIP.tread_water, 0); }
    if (this.vy < 0.6 * L && !this.noGrab && len > 0.1) { const g = ledgeAhead(this.level, this.x, this.y, this.z, this.yaw, this.r + 0.3 * L, 1.15 * L, this.hang.y + 0.12 * L); if (g && Math.abs(g.top - this.y - this.hang.y) < 0.42 * L && !waterAt(this.level, this.x, this.z)) { this.grab(g); return evalClip(CLIP.hang, 0); } }
    const g = groundAt(this.level, this.x, this.z, this.y + 0.25 * L + Math.max(0, -this.vy * dt), this.r * 0.6); if (this.vy <= 0 && this.y <= g + 1e-3) { this.y = g; return this.touchdown(it); } if (this.y < -20) this.respawn();
    // the leap clips are read by vertical speed instead of time, so the legs tuck and reach whatever the height of the jump
    const v0 = Math.sqrt(2 * this.g * 0.7 * L), k = clamp((v0 - this.vy) / (2 * v0), 0, 1); if (this.vy < -1.35 * v0) { if (this.now !== 'fall') { this.now = 'fall'; this.cut(0.3); } const q = evalClip(CLIP.fall, this.airT); return q; }
    const id = this.leap ? 'jump_forward' : 'jump', c = CLIP[id], q = evalClip(c, (this.leap ? lerp(0.3, 0.7, k) : lerp(0.36, 0.68, k)) * c.dur); if (this.now !== id) { this.now = id; this.cut(0.14); } q.rx = q.ry = q.rz = 0; return q;
  }
  private touchdown(it: Intent): Pose {
    const drop = (this.peak - this.y) / this.L, len = Math.hypot(it.x, it.z), v = Math.hypot(this.vx, this.vz); this.speed = v; this.vy = 0; this.events.push({ type: 'land', hard: drop }); this.bodyY = this.y; this.mode = 'ground';
    if (drop > 6) { this.speed = 0; this.start('knockdown', { free: 9, then: () => this.start('get_up', { free: 9 }) }); this.move!.t = 0.42 * this.move!.clip.dur; } else if (drop > 2 && len > 0.3) this.start('roll', { tall: 0.5, free: 0.84, rate: 1.1 }); else if (drop > 2) { this.speed = 0; this.start('land', { free: 0.6 }); this.move!.t = 0.12; } else if (len > 0.2) this.cut(0.2); else { this.start('land_soft', { free: 0.25, rate: 1.2 }); this.move!.t = 0.08; } return this.move ? strip(evalClip(this.move.clip, this.move.t)) : this.ground(1e-3, it);
  }
  private onLadder(dt: number, it: Intent): Pose {
    const l = this.ladder!, [cx, cz] = FWD(it.yaw), v = clamp(it.x * cx + it.z * cz, -1, 1) * (it.sprint ? 1.7 : 1), c = CLIP.climb_ladder; this.y += v * c.rise! * this.L * 1.25 * dt; const gap = c.rise! * c.dur * this.L;
    if (v > 0 && this.y > l.y1 - 1.02 * this.L) { const up = this.hang.y / (1.6 * this.L), rise = (this.y - (l.y1 - this.hang.y)) / this.L / up; let t = 0; while (t < 0.7 * CLIP.climb_up.dur && (evalClip(CLIP.climb_up, t).ry ?? 0) < rise) t += 0.02; this.climb({ top: l.y1, x: l.x, z: l.z, yaw: l.yaw, deep: 1, beyond: 0 }, t, 0.35); return strip(evalClip(CLIP.climb_up, t)); }
    if (v < 0 && this.y < l.y0 + 0.05) { this.y = l.y0; this.go('ground', 0.25); return evalClip(CLIP.idle, 0); }
    this.now = v < 0 ? 'climb_ladder_down' : 'climb_ladder'; const u = (((this.y + this.rung.y - l.y0) / gap) % 1 + 1) % 1; return evalClip(c, u * c.dur); // hands meet the rungs because the stride is read off the height
  }
  private hanging(dt: number, it: Intent): Pose {
    this.t += dt; const g = this.ledge!, [fx, fz] = FWD(g.yaw), side = it.x * fz - it.z * fx, into = it.x * fx + it.z * fz; let c = CLIP.hang;
    if (Math.abs(side) > 0.5) { const id = side > 0 ? 'ledge_shimmy_l' : 'ledge_shimmy_r', s = CLIP[id], d = s.speed! * this.L * dt * 1.4 * Math.sign(side), n = ledgeAhead(this.level, this.x + fz * d, g.top - 1, this.z - fx * d, g.yaw, 1, 0.9, 1.1); if (n && Math.abs(n.top - g.top) < 0.02) { this.x += fz * d; this.z -= fx * d; g.x += fz * d; g.z -= fx * d; c = s; } } else if (into > 0.6 && this.t > 0.45) { this.pullUp(); return strip(evalClip(CLIP.climb_up, 0)); }
    if (this.now !== c.id) { this.now = c.id; this.cut(0.2); } return strip(evalClip(c, this.t * (c.speed ? 1.4 : 1)));
  }
  private swim(dt: number, it: Intent): Pose {
    this.t += dt; const L = this.L, w = waterAt(this.level, this.x, this.z), len = Math.min(1, Math.hypot(it.x, it.z)), c = CLIP[it.walk ? 'swim_breast' : 'swim']; if (!w) { this.go('ground', 0.3); return evalClip(CLIP.idle, 0); }
    const goal = len > 0.1 ? c.speed! * L * (it.sprint ? 1.7 : 1.15) : 0; this.speed = damp(this.speed, goal, 3, dt); if (len > 0.1) this.yaw += angle(Math.atan2(it.x, it.z) - this.yaw) * (1 - Math.exp(-4 * dt)); const [fx, fz] = FWD(this.yaw), p = { x: this.x + fx * this.speed * dt, y: w.top - 0.6, z: this.z + fz * this.speed * dt }, hit = collide(this.level, p, this.r, 0.1, 0.5); this.x = p.x; this.z = p.z;
    const lying = smooth(0.25, 0.8, this.speed / (c.speed! * L)), y = w.top - lerp(this.treadY, this.floatY, lying) + 0.012 * Math.sin(this.t * 2.2); this.vy += (y - this.y) * 30 * dt; this.vy *= Math.exp(-5.5 * dt); this.y += this.vy * dt; if (hit && len > 0.3 && this.t > 0.5 && it.x * -hit.nx + it.z * -hit.nz > 0.5) { this.yaw = Math.atan2(-hit.nx, -hit.nz); this.leaveWater(); if ((this.mode as Mode) === 'script') return strip(evalClip(CLIP.climb_out_water, 0)); }
    const id = lying > 0.5 ? c.id : 'tread_water'; if (id !== this.now) { this.now = id; this.cut(0.5); } return evalClip(CLIP[id], id === 'tread_water' ? this.t : this.t * (it.sprint ? 1.5 : 1.1));
  }
  private showing(dt: number, it: Intent): Pose {
    const m = this.move!, c = m.clip, a = evalClip(c, m.t - dt), p = evalClip(c, m.t), [fx, fz] = FWD(this.yaw), d = ((c.dir ?? 0) * Math.PI) / 180, v = covered(c, m.t - dt, m.t), wrap = c.loop ? 0 : 1; this.now = c.id; const dz = (((p.rz ?? 0) - (a.rz ?? 0)) * wrap + Math.cos(d) * v) * this.L, dx = (((p.rx ?? 0) - (a.rx ?? 0)) * wrap + Math.sin(d) * v) * this.L; this.slide(fx * dz + fz * dx, fz * dz - fx * dx); if (p.ry > 0) this.lift = p.ry * this.L; p.rx = p.ry = p.rz = 0; if (!wrap || !this.settle()) this.settle();
    if (Math.hypot(it.x, it.z) > 0.2) this.queue = () => this.leave(); else if (!c.loop && m.t > c.dur + 0.15) { const low = Math.max(p.gnd ?? 0, p.hg ?? 0, p.hc ?? 0) > 0.5 || (p.hy ?? 0) < -0.3; if (!low) this.queue = () => this.leave(); } return p;
  }
  private atSpot(dt: number, it: Intent): Pose { this.t += dt; const c = CLIP[this.stage]; this.now = c.id; if (!this.spot?.drive && Math.hypot(it.x, it.z) > 0.3 && this.t > 0.3) this.queue = () => this.leave(); return strip(evalClip(c, this.t)); }
  private impact(m: Move, it: Intent) {
    const [fx, fz] = FWD(this.yaw), h = this.hold;
    if (KIT[h].fire === m.clip.id) { const y = this.y + this.H * (this.crouch ? 0.55 : 0.82); this.events.push({ type: 'shot', from: [this.x + fx * 0.5, y, this.z + fz * 0.5], dir: [Math.sin(it.yaw), 0, Math.cos(it.yaw)] }); return; }
    const far = (h === 'pole' ? 2.6 : h === 'two' || h === 'bat' ? 2.2 : h === 'one' ? 1.9 : 1.35) * this.L + 0.25, force = /kick|round|great|smash|soccer/.test(m.clip.id) ? 1.6 : 1; this.level.dummies.forEach((d: Dummy, i) => { const dx = d.x - this.x, dz = d.z - this.z, l = Math.hypot(dx, dz); if (l < far && (dx * fx + dz * fz) / l > 0.55) this.events.push({ type: 'hit', dummy: i, dir: [fx, fz], force }); }); if (/kick|soccer|round/.test(m.clip.id)) this.events.push({ type: 'kick', dir: [fx, fz], force: /pass/.test(m.clip.id) ? 0.55 : 1 });
  }

  // ---- onto the screen ----------------------------------------------------------------------------
  /** feet follow steps and slopes, then the leftovers of the previous motion are blended out */
  private finish(pose: Pose, dt: number): Frame {
    const p: Pose = { ...pose, tc: (this.wave += dt / WAVE) }, flat = this.mode === 'ground' || this.mode === 'move', L = this.L; this.bodyY = flat ? (Math.abs(this.y - this.bodyY) > this.step * 1.6 ? this.y : damp(this.bodyY, this.y, 13, dt)) : this.y;
    for (const s of ['l', 'r'] as const) { let want = 0; if (flat && !(p[s + '.fk'] > 0.5) && !(p.hg > 0.3)) { const sg = s === 'l' ? 1 : -1, x = sg * (this.R.b.hipHalf + (p[s + '.fx'] ?? 0) * L), z = (p[s + '.fz'] ?? 0) * L + 0.06, [fx, fz] = FWD(this.yaw), g = groundAt(this.level, this.x + fx * z + fz * x, this.z + fz * z - fx * x, this.y + this.step * 1.2); want = clamp((g - this.bodyY) / L, -0.42, 0.34); if (want > 0) want *= 1 - smooth(0.12, 0.4, p[s + '.fy'] ?? 0); } this.gd[s] = damp(this.gd[s], want, 20, dt); if (Math.abs(this.gd[s]) > 1e-4) p[s + '.gd'] = this.gd[s]; }
    // one foot far below the other: the hips come down to let it reach
    const low = Math.min(this.gd.l, this.gd.r); if (low < -0.02 && flat) p.hy = (p.hy ?? 0) + Math.max(-0.3, low * 0.75);
    const f = solve(this.R, p, true), at = new Vector3(this.x, this.bodyY + this.lift, this.z), n = f.rot.length;
    if (this.want && this.last && this.last.rot.length === n) { this.off = { rot: f.rot.map((q, i) => this.last!.rot[i].clone().multiply(q.clone().invert())), pelvis: this.last.pelvis.clone().sub(f.pelvis), at: this.last.at.clone().sub(at), face: angle(this.last.face - this.yaw), t: 0, dur: this.want }; for (const q of this.off.rot) if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w); } this.want = 0;
    let face = this.yaw; if (this.off) { const o = this.off, u = o.t / o.dur; if (u >= 1) this.off = null; else { const k = 1 - smooth(0, 1, u); f.rot.forEach((q, i) => q.premultiply(new Quaternion().slerp(o.rot[i], k))); f.pelvis.addScaledVector(o.pelvis, k); at.addScaledVector(o.at, k); face += o.face * k; } }
    f.root.set(0, 0, 0); this.last = { rot: f.rot.map(q => q.clone()), pelvis: f.pelvis.clone(), at: at.clone(), face }; this.at.copy(at); this.face = face; this.out = f; return f;
  }
}
/** the controller moves the character itself; what the clip says about travel is only used where asked for */
const strip = (p: Pose): Pose => { p.rx = p.ry = p.rz = p.ryaw = 0; return p; };

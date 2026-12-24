/** Playground glue: keyboard, mouse and gamepad in, follow camera and effects out. The rules of movement live in src/play. */
import { Vector3 } from 'three';
import type { Rig } from '../core/anim';
import { givesWay } from '../core/props';
import { CLIP } from '../core/clips';
import { EQUIP } from '../core/equipment';
import { LEVEL, rayHit } from '../play/level';
import { Player, STYLES, type Intent } from '../play/player';
import type { Viewport } from '../view/viewport';
import { Yard } from '../view/yard';
import { Toys } from './toys';
import { get, member, set } from './store';

export interface Hud { now: string; over: string; prompt: string; slow: boolean; mode: string; note: string }
let vp: Viewport, player: Player | null = null, yard: Yard | null = null, toys: Toys | null = null, note = '', noteT = 0, off: (() => void)[] = [], slow = false, heard = 0, hidden = '';
const down = new Set<string>(), cam = { yaw: 0, pitch: 0.24, dist: 4.4, want: 4.4, at: new Vector3(), idle: 0, aim: 0 }, listeners = new Set<(h: Hud) => void>(), pad = { was: [] as boolean[] };
export const onHud = (f: (h: Hud) => void) => { listeners.add(f); return () => void listeners.delete(f); };
export const current = () => player;

export function open(v: Viewport, rig: Rig) {
  vp = v; const level = { ...LEVEL, boxes: [...LEVEL.boxes] }; player = new Player(level, rig); player.style = STYLES[get().style] ? get().style : 'normal'; yard = new Yard(LEVEL); yard.fit(player.rungGap); vp.enterYard(yard); toys = new Toys(vp, yard, level, rig); player.spots = toys.spots; slow = false; note = ''; down.clear(); hidden = '-'; Object.assign(cam, { yaw: 0, pitch: 0.2, want: rig.b.height * 2.3, dist: rig.b.height * 2.3 }); cam.at.set(0, rig.b.height * 0.7, 0); listen(vp.canvas); (document.activeElement as HTMLElement | null)?.blur?.();
}
export function close() { off.forEach(f => f()); off = []; toys?.dispose(); toys = null; player = null; yard = null; vp.leaveYard(); }
export function dressed(rig: Rig) { if (!player || !yard) return; player.setRig(rig); yard.fit(player.rungGap); toys?.fit(rig); hidden = '-'; }
/** the switch for props changed */
export const showProps = () => { hidden = '-'; };
export function show(id: string) { player?.show(id); }
export function setStyle(style: string) { set({ style }); if (player) player.style = style; }
export const respawn = () => player?.respawn();
export const setSlow = (on = !slow) => { slow = on; };

// ---- input --------------------------------------------------------------------------------------
/** number keys: a handful of clips worth showing off */
export const EMOTES = ['wave', 'cheer', 'dance', 'bow', 'clap', 'taunt', 'sit_ground', 'laugh', 'pray'];
const typing = (e: Event) => { const t = e.target as HTMLElement; return !!t?.closest?.('input:not([type=range]):not([type=checkbox]),select,textarea,dialog'); };
function press(code: string) {
  const p = player!, it = intent(); const m: Record<string, () => void> = { Space: () => p.jump(it), KeyC: () => p.toggleCrouch(), KeyQ: () => p.dodge(it), KeyF: () => p.kick(it), KeyJ: () => p.attack(it), KeyR: () => p.special(), KeyE: () => p.use(), KeyT: () => setSlow(), Backspace: () => p.respawn() };
  if (m[code]) { m[code](); return true; } const n = /^Digit([1-9])$/.exec(code); if (n) { p.show(EMOTES[+n[1] - 1]); return true; } return /^(Key[WASD]|Arrow\w+|Shift\w+|KeyX)$/.test(code);
}
let walking = false;
function listen(cv: HTMLCanvasElement) {
  const on = <T extends Event>(t: EventTarget, k: string, f: (e: T) => void, o?: AddEventListenerOptions) => { t.addEventListener(k, f as EventListener, o); off.push(() => t.removeEventListener(k, f as EventListener, o)); }; walking = false;
  on<KeyboardEvent>(window, 'keydown', e => { if (typing(e) || get().dialog || e.ctrlKey || e.metaKey || e.altKey) return; if (e.code === 'Escape' || e.code === 'KeyP') return; if (!e.repeat) { down.add(e.code); if (e.code === 'KeyX') walking = !walking; } if (e.repeat ? down.has(e.code) : press(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); } else down.delete(e.code); }, { capture: true });
  on<KeyboardEvent>(window, 'keyup', e => { if (down.delete(e.code) && !typing(e)) e.preventDefault(); }, { capture: true }); on(window, 'blur', () => down.clear());
  let drag: { x: number; y: number; far: number; b: number } | null = null;
  on<PointerEvent>(cv, 'pointerdown', e => { (document.activeElement as HTMLElement | null)?.blur?.(); drag = { x: e.clientX, y: e.clientY, far: 0, b: e.button }; try { cv.setPointerCapture(e.pointerId); } catch { /* the pointer may already be gone */ } if (e.button === 2) down.add('Aim'); });
  on<PointerEvent>(cv, 'pointermove', e => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.far += Math.abs(dx) + Math.abs(dy); if (drag.far > 4) { cam.yaw -= dx * 0.0062; cam.pitch = Math.min(1.35, Math.max(-0.35, cam.pitch + dy * 0.005)); cam.idle = 0; } if (down.has('Aim') && e.buttons & 1 && !down.has('Fire')) { down.add('Fire'); player?.attack(intent()); } if (!(e.buttons & 1)) down.delete('Fire'); });
  on<PointerEvent>(cv, 'pointerup', e => { if (e.button === 2) down.delete('Aim'); if (drag && drag.b === 0 && drag.far <= 4) player?.attack(intent()); if (!e.buttons) drag = null; }); on(cv, 'pointercancel', () => { drag = null; down.delete('Aim'); });
  on(cv, 'contextmenu', e => e.preventDefault()); on<WheelEvent>(cv, 'wheel', e => { e.preventDefault(); cam.want = Math.min(14, Math.max(player!.height * 0.9, cam.want * Math.exp(e.deltaY * 0.0011))); }, { passive: false });
}
/** forward and left, before the camera turns them */
let stick: [number, number] = [0, 0];
function intent(): Intent {
  let f = 0, s = 0, sprint = down.has('ShiftLeft') || down.has('ShiftRight'), aim = down.has('Aim'); if (down.has('KeyW') || down.has('ArrowUp')) f++; if (down.has('KeyS') || down.has('ArrowDown')) f--; if (down.has('KeyA') || down.has('ArrowLeft')) s++; if (down.has('KeyD') || down.has('ArrowRight')) s--;
  const g = gamepad(); if (g) { const dead = (v: number) => (Math.abs(v) < 0.18 ? 0 : v); f -= dead(g.axes[1] ?? 0); s -= dead(g.axes[0] ?? 0); sprint ||= !!g.buttons[7]?.pressed; aim ||= !!g.buttons[6]?.pressed; }
  stick = [Math.max(-1, Math.min(1, f)), Math.max(-1, Math.min(1, s))]; const l = Math.max(1, Math.hypot(f, s)), sy = Math.sin(cam.yaw), cy = Math.cos(cam.yaw); return { x: (f * sy + s * cy) / l, z: (f * cy - s * sy) / l, yaw: cam.yaw, sprint, walk: walking, aim, jump: down.has('Space') };
}
function gamepad() { try { return [...navigator.getGamepads()].find(g => g?.connected) ?? null; } catch { return null; } }
function pollPad(dt: number) { const g = gamepad(); if (!g) return; const dead = (v = 0) => (Math.abs(v) < 0.15 ? 0 : v), rx = dead(g.axes[2]), ry = dead(g.axes[3]); cam.yaw -= rx * 2.8 * dt; cam.pitch = Math.min(1.35, Math.max(-0.35, cam.pitch + ry * 1.8 * dt)); if (rx || ry) cam.idle = 0; ['Space', 'KeyC', 'KeyJ', 'KeyE', 'KeyQ', 'KeyF', '', '', 'KeyT', 'Backspace', 'KeyX', 'KeyR'].forEach((k, i) => { const on = !!g.buttons[i]?.pressed; if (on && !pad.was[i] && k) { if (k === 'KeyX') walking = !walking; else press(k); } pad.was[i] = on; }); }

// ---- every frame ----------------------------------------------------------------------------------
export function frame(real: number) {
  const p = player, y = yard; if (!p || !y) return; const busy = !!get().dialog, dt = real * (slow ? 0.25 : 1); if (!busy) pollPad(real); const it = busy ? { x: 0, z: 0, yaw: cam.yaw, sprint: false, walk: false, aim: false, jump: false } : intent();
  const crash = toys!.ride(dt, p, busy ? 0 : stick[0], busy ? 0 : stick[1], it.sprint); if (crash > 2.5) y.burst(new Vector3(p.x + Math.sin(p.yaw) * 1.4, p.y + 0.4, p.z + Math.cos(p.yaw) * 1.4), 8, '#ffd98a', 2);
  const f = p.update(dt, it); vp.place(p.at, p.face); vp.setPose(f.rot, f.root, f.pelvis); if (toys!.update(dt, p, get().props) === 'goal') { const b = toys!.ball; note = b.goals === 1 ? 'Goal!' : `Goal! That makes ${b.goals}`; noteT = 3; for (const c of ['#ffd98a', '#7fd0c4', '#e2574a', '#c9a0ff']) y.burst(new Vector3(b.x, b.y + 0.6, b.z), 12, c, 4); } if ((noteT -= real) < 0) note = ''; for (const e of p.events.splice(0)) effect(e); y.update(dt); stow(p); follow(real, it, p);
  if ((heard += real) > 0.08) { heard = 0; const l = (id: string) => CLIP[id]?.label ?? id, h: Hud = { now: l(p.now), over: p.over ? l(p.over) : '', prompt: p.prompt()?.label ?? '', slow, mode: p.mode, note }; listeners.forEach(g => g(h)); }
}
function effect(e: Player['events'][number]) {
  const p = player!, y = yard!; if (e.type === 'hit') { y.hit(e.dummy, e.dir, e.force); const d = LEVEL.dummies[e.dummy]; y.burst(new Vector3(d.x - e.dir[0] * 0.2, p.y + p.height * 0.65, d.z - e.dir[1] * 0.2), 5, '#d9b873', 1.6); }
  if (e.type === 'land' && (e.hard ?? 0) > 1.2) y.burst(new Vector3(p.x, p.y + 0.03, p.z), 7, '#b9b2a4', 1.2); if (e.type === 'splash') y.burst(new Vector3(p.x, p.y + p.height * 0.5, p.z), 22, '#bfe8f2', Math.min(5, 1.5 + (e.hard ?? 0) * 0.35));
  if (e.type === 'kick') toys!.kick(p, e.dir, e.force); if (e.type === 'shot') { const o = e.from, pitch = -Math.sin(cam.pitch - 0.2) * 0.6, d: [number, number, number] = [e.dir[0] * Math.cos(pitch), Math.sin(pitch), e.dir[2] * Math.cos(pitch)]; let far = rayHit(LEVEL, o, d, 40); LEVEL.dummies.forEach((t, i) => { const along = (t.x - o[0]) * d[0] + (t.z - o[2]) * d[2]; if (along < 0 || along > far) return; const miss = Math.hypot(o[0] + d[0] * along - t.x, o[2] + d[2] * along - t.z), h = o[1] + d[1] * along; if (miss < 0.42 && h > 0.5 && h < 1.9) { far = along; y.hit(i, [e.dir[0], e.dir[2]], 0.8); } }); y.shot(new Vector3(...o), new Vector3(o[0] + d[0] * far, o[1] + d[1] * far, o[2] + d[2] * far)); }
}
/** hands have to be free to climb and swim, and to sit about */
function stow(p: Player) { const free = ['ladder', 'hang', 'swim'].includes(p.mode) || (p.mode === 'script' && /climb|water/.test(p.now)) || ((p.mode === 'show' || p.mode === 'spot') && !CLIP[p.now]?.needs), taken = p.mode === 'show' ? toys?.set : undefined, key = free + (taken ? [...taken.hands, ...taken.lent, taken.strung].join() : ''); if (key === hidden) return; hidden = key; const eq = member()?.recipe.equipment ?? []; vp.meshes.forEach(m => { const e = eq.find(x => x.uid === m.userData.part.uid); if (e) m.visible = !((free && /^(hand|shield)/.test(e.socket) && EQUIP[e.type]?.hold !== 'item') || (taken && givesWay(taken, e.socket, e.type, m.userData.part.name))); }); }
function follow(dt: number, it: Intent, p: Player) {
  cam.idle += dt; const moving = Math.hypot(it.x, it.z) > 0.1 && ['ground', 'move', 'swim'].includes(p.mode), k = (r: number) => 1 - Math.exp(-r * dt); cam.aim += ((it.aim ? 1 : 0) - cam.aim) * k(9);
  const ride = !!p.seat?.drive; if (ride && cam.idle > 0.6) { const d = Math.atan2(Math.sin(p.yaw - cam.yaw), Math.cos(p.yaw - cam.yaw)); cam.yaw += d * k(2.6); }
  if (moving && !it.aim && cam.idle > 0.8) { const d = Math.atan2(Math.sin(p.yaw - cam.yaw), Math.cos(p.yaw - cam.yaw)); cam.yaw += Math.sin(d) * 0.9 * dt * Math.min(1, p.speed / (2 * p.legLen)); } // drift round behind a runner, unless the player is steering the view
  const H = p.height, low = p.mode === 'swim' ? 0.95 : p.crouch ? 0.5 : 0.72, sy = Math.sin(cam.yaw), cy = Math.cos(cam.yaw), side = -0.32 * H * cam.aim, goal = new Vector3(p.at.x + cy * side, p.at.y + H * (low + 0.1 * cam.aim), p.at.z - sy * side); cam.at.x += (goal.x - cam.at.x) * k(16); cam.at.z += (goal.z - cam.at.z) * k(16); cam.at.y += (goal.y - cam.at.y) * k(8); if (cam.at.distanceTo(goal) > 3) cam.at.copy(goal);
  const c = Math.cos(cam.pitch), dir: [number, number, number] = [-sy * c, Math.sin(cam.pitch), -cy * c], want = cam.want * (1 - 0.45 * cam.aim) * (ride ? 1.35 : 1), free = Math.max(0.35, rayHit(LEVEL, [cam.at.x, cam.at.y, cam.at.z], dir, want + 0.2) - 0.2); cam.dist = free < cam.dist ? free : cam.dist + (Math.min(free, want) - cam.dist) * k(5); vp.look(new Vector3(cam.at.x + dir[0] * cam.dist, Math.max(0.06, cam.at.y + dir[1] * cam.dist), cam.at.z + dir[2] * cam.dist), cam.at);
}

/** Things to use in the playground: a chair, a fire, an anvil, a car to drive and a ball to kick. All made to measure for whoever is playing. */
import { Matrix4, Vector3 } from 'three';
import { evalClip, type Rig } from '../core/anim';
import { CLIP } from '../core/clips';
import { goalFor, propsFor, type PropSet } from '../core/props';
import type { PropNode } from '../core/props-kit';
import { Ball } from '../play/ball';
import { Car } from '../play/car';
import type { Level } from '../play/level';
import type { Player, Spot } from '../play/player';
import type { Rack } from '../view/rack';
import type { Viewport } from '../view/viewport';
import type { Yard } from '../view/yard';

const PLACES: Spot[] = [
  { id: 'chair', label: 'Sit down', x: 3.6, y: 0, z: 3.4, yaw: Math.PI, enter: 'sit_down', loop: 'sit_chair', exit: 'stand_up' },
  { id: 'fire', label: 'Warm up by the fire', x: 4.4, y: 0, z: -2.6, yaw: Math.PI / 2, loop: 'warm_hands' },
  { id: 'anvil', label: 'Hammer away', x: -4.2, y: 0, z: 1.2, yaw: -Math.PI / 2, loop: 'hammer' },
  { id: 'car', label: 'Get in the car', x: 14, y: 0, z: -8, yaw: Math.PI / 2, reach: 1.6, enter: 'car_enter_l', loop: 'drive_car', exit: 'car_exit_l', drive: true },
];
const GOAL: [number, number] = [14.5, -18], BALL: [number, number] = [14.5, -12.5], ROLL = 1 / 0.112;
/** pieces that stand still, and pieces that hang on the body */
const split = (nodes: PropNode[]) => { const fixed: PropNode[] = [], held: PropNode[] = []; for (const n of nodes) { try { n.at(0, () => { throw 0; }); fixed.push(n); } catch { held.push(n); } } return { fixed, held }; };

export class Toys {
  readonly spots = PLACES.map(s => ({ ...s })); private stand = new Map<string, { fixed: Rack; held: Rack | null; clip: string }>(); private racks: Rack[] = []; private solid: Level['boxes'] = [];
  private wheel!: Rack; ball!: Ball; private ballRack!: Rack; car!: Car; private carAt: Vector3 | null = null; private carYaw = 0; private driving = false; private shown = ''; set: PropSet | null = null; private L = 1; private rig!: Rig; private spin = new Vector3();
  constructor(private vp: Viewport, private yard: Yard, private level: Level, rig: Rig) { this.fit(rig); }
  /** a different body needs different furniture */
  fit(rig: Rig) {
    const was = this.ball?.goals ?? 0; this.car?.free(); this.racks.forEach(r => r.dispose()); this.racks = []; this.stand.clear(); this.level.boxes = this.level.boxes.filter(b => !this.solid.includes(b)); this.solid = []; this.rig = rig; this.L = rig.b.legLen; this.shown = '';
    const rack = (n: PropNode[]) => { const r = this.vp.makeRack(n); this.yard.group.add(r.group); this.racks.push(r); return r; }, s = rig.b.height / 1.75, turn = (r: Rack, p: Spot) => { r.group.position.set(p.x, p.y, p.z); r.group.rotation.y = p.yaw; };
    for (const p of this.spots) { const clip = p.enter ?? p.loop!, set = propsFor(rig, CLIP[clip], true)!, { fixed, held } = split(set.nodes), o = { fixed: rack(fixed), held: held.length ? rack(held) : null, clip }; this.stand.set(p.id, o); turn(o.fixed, p); if (o.held) { turn(o.held, p); o.held.group.visible = false; } o.fixed.move(0, this.vp.boneAt);
      const top = { chair: 0.45, anvil: 0.7 }[p.id]; if (top) { const b = o.fixed.box(); this.solid.push({ look: 'block', x0: b.min.x, x1: b.max.x, y0: 0, y1: Math.min(b.max.y, top * s), z0: b.min.z, z1: b.max.z }); } }
    this.level.boxes.push(...this.solid);
    this.wheel = rack(split(propsFor(rig, CLIP.drive_car, true)!.nodes).fixed); this.wheel.group.visible = false; this.wheel.group.position.set(0, 0, 0); this.wheel.move(0, this.vp.boneAt); const b = this.wheel.box(/^(Car|Front wheel|Rear wheel)$/), tyre = this.wheel.box(/^Front wheel$/); this.car = new Car(this.level, { half: Math.max(b.max.x, -b.min.x), front: b.max.z, back: -b.min.z, top: 0.62 * s, wheel: (tyre.max.y - tyre.min.y) / 2 });
    const spot = this.spots.find(p => p.drive)!, seat = this.seatOf(spot); if (this.carAt) this.car.put(this.carAt.x, this.carAt.y, this.carAt.z, this.carYaw); else this.car.put(seat.x, 0, seat.z, spot.yaw); this.parkSpot(spot); if (!this.driving) this.car.park();
    const goal = rack(goalFor(rig)); goal.group.position.set(GOAL[0], 0, GOAL[1]); goal.move(0, this.vp.boneAt); this.ball = new Ball(this.level, BALL, 0.112 * rig.k, { x: GOAL[0], z: GOAL[1], w: 3.8 * s, h: 1.5 * rig.b.height, deep: 0.8 * s }); this.ball.goals = was;
    this.ballRack = rack(propsFor(rig, CLIP.soccer_idle, true)!.nodes.filter(n => n.name === 'Football')); this.ballRack.pieces[0].g.visible = true;
  }
  private seatOf(p: Spot) { const c = CLIP[p.enter!], e = evalClip(c, c.dur), a = (e.rz ?? 0) * this.L, b = (e.rx ?? 0) * this.L, fx = Math.sin(p.yaw), fz = Math.cos(p.yaw); return { x: p.x + fx * a + fz * b, z: p.z + fz * a - fx * b, dx: fx * a + fz * b, dz: fz * a - fx * b }; }
  /** the place to get in stands beside the car, wherever it was left */
  private parkSpot(p: Spot) { p.yaw = this.car.yaw; p.x = p.z = 0; const o = this.seatOf(p); p.x = this.car.x - o.dx; p.z = this.car.z - o.dz; p.y = this.car.y; const r = this.stand.get(p.id)!.fixed.group; r.position.set(p.x, p.y, p.z); r.rotation.y = p.yaw; this.carAt = new Vector3(this.car.x, this.car.y, this.car.z); this.carYaw = this.car.yaw; }
  /** before the body moves: a driver goes where the car goes. Returns the force of a crash */
  ride(dt: number, p: Player, gas: number, steer: number, fast: boolean): number {
    const on = !!p.seat?.drive; if (on !== this.driving) { this.driving = on; if (on) this.car.free(); else { this.car.speed = 0; this.parkSpot(this.spots.find(s => s.drive)!); this.car.park(); } } if (!on) return 0; const c = this.car; let bump = 0;
    for (let left = dt; left > 1e-5; left -= 1 / 60) bump = Math.max(bump, c.drive(Math.min(left, 1 / 60), gas, steer, fast)); p.carry(c.x, c.y, c.z, c.yaw); this.parkSpot(p.seat!); return bump;
  }
  /** after the body moved. `props` = whether clips played from the library bring theirs */
  update(dt: number, p: Player, props: boolean): 'goal' | null {
    const a = p.acting, vp = this.vp; for (const s of this.spots) { const o = this.stand.get(s.id)!, d = CLIP[o.clip].dur, at = p.mode === 'script' && a && p.using === s.id ? (a.id === s.exit ? d - a.t : a.t) : p.seat?.id === s.id && s.enter ? d : 0, busy = p.seat?.id === s.id; if (s.drive) { o.fixed.group.visible = !this.driving; } if (s.enter && o.fixed.group.visible) o.fixed.move(Math.min(d, Math.max(0, at)), vp.boneAt); else if (!s.enter) o.fixed.move(p.t0 % d, vp.boneAt); if (o.held) { o.held.group.visible = busy; if (busy) o.held.move(p.t0 % d, vp.boneAt); } }
    this.wheel.group.visible = this.driving; if (this.driving) { const c = this.car, g = this.wheel.group; g.position.set(c.x, c.y, c.z); g.rotation.y = c.yaw; this.wheel.move(p.t0 % CLIP.drive_car.dur, vp.boneAt); for (const q of this.wheel.pieces) if (/wheel$/.test(q.n.name) && q.n.name !== 'Steering wheel') { q.g.matrix.multiply(new Matrix4().makeRotationY(q.n.name[0] === 'F' ? c.steer : 0)).multiply(new Matrix4().makeRotationX(c.roll)); q.g.updateMatrixWorld(true); }
      this.yard.level.dummies.forEach((m, i) => { const dx = m.x - c.x, dz = m.z - c.z, f = dx * Math.sin(c.yaw) + dz * Math.cos(c.yaw), sd = dx * Math.cos(c.yaw) - dz * Math.sin(c.yaw); if (Math.abs(c.speed) > 1 && f > -c.size.back && f < c.size.front + 0.3 && Math.abs(sd) < c.size.half + 0.3) this.yard.hit(i, [Math.sin(c.yaw) * Math.sign(c.speed), Math.cos(c.yaw) * Math.sign(c.speed)], Math.min(0.5, Math.abs(c.speed) * 0.04)); }); }
    // clips from the library
    const id = p.mode === 'show' && props && a ? a.id : ''; if (id !== this.shown) { this.shown = id; this.set = id ? propsFor(this.rig, CLIP[id]) : null; vp.setProps(this.set?.nodes ?? null); }
    if (vp.rack && a) { const c = a.clip, t = c.loop ? a.t % c.dur : Math.min(a.t, c.dur), e = c.loop ? {} as Record<string, number> : evalClip(c, t), x = (e.rx ?? 0) * this.L, z = (e.rz ?? 0) * this.L, fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), g = vp.rack.group; g.position.set(p.x - fx * z - fz * x, p.y, p.z - fz * z + fx * x); g.rotation.set(0, p.yaw, 0); vp.rack.move(t, vp.boneAt); }
    // the ball: feet nudge it, cars launch it
    const b = this.ball, c = this.car, near = this.driving ? c.size.half + 0.35 : p.radius + b.r, cx = this.driving ? c.x + Math.sin(c.yaw) * (c.size.front - c.size.half) : p.x, cz = this.driving ? c.z + Math.cos(c.yaw) * (c.size.front - c.size.half) : p.z, dx = b.x - cx, dz = b.z - cz, l = Math.hypot(dx, dz) || 1, v = this.driving ? Math.abs(c.speed) : p.speed;
    if (l < near && b.y - b.r < p.y + 0.5 * this.L && b.y + b.r > p.y) { const push = Math.max(0.6, v * 1.3); if ((b.vx * dx + b.vz * dz) / l < push) { b.vx = (dx / l) * push; b.vz = (dz / l) * push; if (this.driving && v > 3) b.vy = v * 0.3; } b.x = cx + (dx / l) * near; b.z = cz + (dz / l) * near; }
    const ox = b.x, oz = b.z, goal = b.update(dt); this.spin.set(b.z - oz, 0, -(b.x - ox)); const piece = this.ballRack.pieces[0].g; this.ballRack.group.position.set(b.x, b.y, b.z); if (this.spin.length() > 1e-5) this.turn.premultiply(new Matrix4().makeRotationAxis(this.spin.clone().normalize(), Math.min(0.6, (this.spin.length() * ROLL) / this.rig.k))); piece.matrix.copy(this.turn).multiply(new Matrix4().makeTranslation(0, 0, -0.13 * this.rig.k)); piece.updateMatrixWorld(true); return goal ? 'goal' : null;
  }
  private turn = new Matrix4();
  /** a kick lands: is there a ball to meet it? */
  kick(p: Player, dir: [number, number], force: number) { const b = this.ball, dx = b.x - p.x, dz = b.z - p.z, l = Math.hypot(dx, dz) || 1; if (l > 0.95 * this.L + p.radius + b.r || (dx * dir[0] + dz * dir[1]) / l < 0.35 || b.y > p.y + 0.8 * p.height) return false; const x = dir[0] * 2 + dx / l, z = dir[1] * 2 + dz / l, n = Math.hypot(x, z); b.hit(x / n, z / n, 13 * force, 3.2 * force); return true; }
  dispose() { this.car.free(); this.racks.forEach(r => r.dispose()); this.vp.setProps(null); }
}

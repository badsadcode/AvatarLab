/** Arcade driving: one point, one heading, and wheels that mostly do what they are told. */
import { collide, groundAt, type Box, type Level } from './level';
export class Car {
  x = 0; y = 0; z = 0; yaw = 0; speed = 0; steer = 0; roll = 0; vy = 0; /** what the rest of the world bumps into while it is parked */ private boxes: Box[] = [];
  /** `half` width, `front` and `back` measured from the point the car turns round */
  constructor(private level: Level, readonly size: { half: number; front: number; back: number; top: number; wheel: number }) {}
  put(x: number, y: number, z: number, yaw: number) { this.x = x; this.y = y; this.z = z; this.yaw = yaw; this.speed = this.steer = this.vy = 0; }
  /** a parked car is solid: a row of squares, so it may stand at any angle */
  park() { this.free(); const { half, front, back, top } = this.size, n = Math.max(2, Math.round((front + back) / (1.5 * half))), k = Math.max(Math.abs(Math.sin(this.yaw)), Math.abs(Math.cos(this.yaw))) * half; for (let i = 0; i < n; i++) { const d = -back + k + ((front + back - 2 * k) * i) / (n - 1), x = this.x + Math.sin(this.yaw) * d, z = this.z + Math.cos(this.yaw) * d; this.boxes.push({ look: 'block', x0: x - k, x1: x + k, z0: z - k, z1: z + k, y0: this.y, y1: this.y + top }); } this.level.boxes.push(...this.boxes); }
  free() { if (this.boxes.length) this.level.boxes = this.level.boxes.filter(b => !this.boxes.includes(b)); this.boxes = []; }
  /** gas and wheel, -1..1; + steers left. Returns how hard it hit something */
  drive(dt: number, gas: number, wheel: number, fast: boolean): number {
    const top = fast ? 15 : 9; this.speed += gas * (gas * this.speed < 0 ? 16 : 7) * dt; if (!gas) this.speed *= Math.exp(-0.9 * dt); this.speed = Math.max(-4.5, Math.min(this.speed, Math.max(top, this.speed - 9 * dt)));
    this.steer += (wheel * (0.62 / (1 + Math.abs(this.speed) * 0.09)) - this.steer) * (1 - Math.exp(-7 * dt)); this.yaw += (this.speed / (this.size.front + this.size.back) / 0.62) * Math.tan(this.steer) * dt; const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw); this.x += fx * this.speed * dt; this.z += fz * this.speed * dt; this.roll += (this.speed * dt) / this.size.wheel;
    let bump = 0; const { half, front, back } = this.size; for (const d of [front - half, (front - back) / 2, half - back]) { const p = { x: this.x + fx * d, y: this.y, z: this.z + fz * d }, x = p.x, z = p.z, hit = collide(this.level, p, half, 0.3, 1.2); if (!hit) continue; this.x += p.x - x; this.z += p.z - z; const v = (fx * hit.nx + fz * hit.nz) * this.speed; if (v < 0) { bump = Math.max(bump, -v); this.speed *= 1 - 0.9 * Math.min(1, -v / Math.abs(this.speed)); } }
    const g = groundAt(this.level, this.x, this.z, this.y + 0.35); if (this.y > g + 0.02) { this.vy -= 12 * dt; this.y = Math.max(g, this.y + this.vy * dt); if (this.y === g) this.vy = 0; } else { this.y = g; this.vy = 0; } return bump;
  }
}

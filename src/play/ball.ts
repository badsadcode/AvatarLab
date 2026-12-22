/** The football in the playground, and the goal it wants to end up in. */
import { collide, groundAt, waterAt, type Level } from './level';
/** goal line at `z`, open towards +Z */
export interface GoalMouth { x: number; z: number; w: number; h: number; deep: number }
export class Ball {
  x: number; y: number; z: number; vx = 0; vy = 0; vz = 0; goals = 0; /** seconds until it returns to its spot */ private back = 0; private was = 0;
  constructor(private level: Level, private home: [number, number], readonly r: number, private goal: GoalMouth) { [this.x, this.z] = home; this.y = r; this.was = this.z; }
  reset() { [this.x, this.z] = this.home; this.y = this.r + 0.4; this.vx = this.vy = this.vz = this.back = 0; this.was = this.z; }
  hit(dx: number, dz: number, force: number, lift: number) { this.vx = dx * force; this.vz = dz * force; this.vy = lift; }
  /** true on the frame a goal is scored */
  update(dt: number): boolean {
    const n = Math.max(1, Math.ceil(dt / 0.012)); let scored = false; for (let i = 0; i < n; i++) scored = this.step(dt / n) || scored; const speed = Math.hypot(this.vx, this.vy, this.vz); if (this.back > 0 && (this.back -= dt) <= 0) this.reset(); else if (!(speed < 1e3) || this.y < -6) this.reset(); return scored;
  }
  private step(dt: number): boolean {
    const w = waterAt(this.level, this.x, this.z), g = this.goal, r = this.r; this.vy -= 9.8 * dt; if (w && this.y - r * 0.4 < w.top) { this.vy += (w.top + r * 0.4 - this.y) * 160 * dt; const k = Math.exp(-3 * dt); this.vx *= k; this.vz *= k; this.vy *= k; }
    this.x += this.vx * dt; this.z += this.vz * dt; const p = { x: this.x, y: this.y - r, z: this.z }, hit = collide(this.level, p, r, 0.04, 2 * r); if (hit) { this.x = p.x; this.z = p.z; const v = this.vx * hit.nx + this.vz * hit.nz; if (v < 0) { this.vx -= 1.6 * v * hit.nx; this.vz -= 1.6 * v * hit.nz; } }
    this.y += this.vy * dt; const floor = groundAt(this.level, this.x, this.z, this.y + 0.04) + r; if (this.y < floor) { this.y = floor; this.vy = this.vy < -0.9 ? -0.58 * this.vy : 0; const k = Math.exp(-1.1 * dt); this.vx *= k; this.vz *= k; }
    // posts, bar and net
    let scored = false; const dx = this.x - g.x, half = g.w / 2, over = this.was > g.z && this.z <= g.z; if (over && this.back <= 0) { if (Math.abs(dx) < half - r * 0.5 && this.y < g.h - r * 0.5) { scored = true; this.goals++; this.back = 2.6; } else if (Math.abs(dx) < half + r && this.y < g.h + r) { this.vz = Math.abs(this.vz) * 0.6; this.vx += Math.sign(dx) * 1.2; this.z = g.z + 0.01; } }
    if (this.back > 0 && this.z < g.z && this.z > g.z - g.deep - 1) { const k = Math.exp(-6 * dt); this.vx *= k; this.vz *= k; if (this.z < g.z - g.deep + r) { this.z = g.z - g.deep + r; this.vz = 0; } this.x = Math.min(g.x + half - r, Math.max(g.x - half + r, this.x)); } this.was = this.z; return scored;
  }
}

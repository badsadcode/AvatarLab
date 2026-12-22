import { describe, expect, it } from 'vitest';
import { Ball } from '../src/play/ball';
import { Car } from '../src/play/car';
import { LEVEL, type Level } from '../src/play/level';
const level = (): Level => ({ ...LEVEL, boxes: [...LEVEL.boxes] }), GOAL = { x: 14.5, z: -18, w: 3.8, h: 2.6, deep: 0.8 };

describe('football', () => {
  const run = (b: Ball, s: number) => { let g = 0; for (let t = 0; t < s; t += 1 / 60) if (b.update(1 / 60)) g++; return g; };
  it('scores once, stays in the net and comes back', () => { const b = new Ball(level(), [14.5, -12.5], 0.112, GOAL); b.hit(0.05, -1, 13, 3); expect(run(b, 1.5)).toBe(1); expect(b.z).toBeGreaterThan(-19); run(b, 4); expect(b.z).toBeCloseTo(-12.5, 1); expect(b.goals).toBe(1); });
  it('misses when it is wide', () => { const b = new Ball(level(), [14.5, -12.5], 0.112, GOAL); b.hit(0.6, -0.8, 13, 3); expect(run(b, 2)).toBe(0); });
  it('never leaves the yard or sinks into it', () => { for (let a = 0; a < 40; a++) { const b = new Ball(level(), [0, 2], 0.112, GOAL); b.hit(Math.sin(a), Math.cos(a), 6 + a / 2, 1 + (a % 7)); for (let i = 0; i < 400; i++) { b.update(1 / 60); expect(Math.abs(b.x) < 20.2 && Math.abs(b.z) < 20.2 && b.y > -2.7).toBe(true); } } });
  it('floats', () => { const b = new Ball(level(), [12, 0], 0.112, GOAL); b.y = 1; run(b, 6); expect(b.y).toBeGreaterThan(-0.4); expect(b.y).toBeLessThan(0); });
});
describe('car', () => {
  const size = { half: 0.5, front: 1.3, back: 0.9, top: 0.6, wheel: 0.27 };
  it('drives, turns left and stops at walls', () => { const c = new Car(level(), size); c.put(4, 0, -12, 0); for (let i = 0; i < 60; i++) c.drive(1 / 60, 1, 0, false); expect(c.z).toBeGreaterThan(-10); const y = c.yaw; for (let i = 0; i < 30; i++) c.drive(1 / 60, 1, 1, false); expect(c.yaw).toBeGreaterThan(y); for (let i = 0; i < 900; i++) { c.drive(1 / 60, 1, Math.sin(i / 90), true); expect(Math.abs(c.x) < 20 && Math.abs(c.z) < 20 && Number.isFinite(c.y)).toBe(true); } });
  it('is solid only while parked', () => { const l = level(), n = l.boxes.length, c = new Car(l, size); c.put(4, 0, -12, 0.7); c.park(); expect(l.boxes.length).toBeGreaterThan(n); c.park(); const k = l.boxes.length; c.free(); expect(l.boxes.length).toBe(n); expect(k - n).toBeLessThan(6); });
});

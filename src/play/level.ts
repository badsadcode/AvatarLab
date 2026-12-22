/**
 * The playground: plain data plus the few questions the controller asks about it. No rendering, no DOM.
 * Metres, Y up. The level keeps its size whoever is walking in it, so a dwarf and a brute meet different obstacles.
 * Furniture (`spots`) is the exception: it is built to fit whoever uses it, because the animations are too.
 */
export type Look = 'floor' | 'wall' | 'step' | 'block' | 'fence' | 'pool' | 'beam' | 'roof';
export interface Box { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; look: Look; label?: string; /** a wedge: the top climbs from y0 to y1 towards this side */ ramp?: '+x' | '-x' | '+z' | '-z' }
export interface Ladder { x: number; z: number; y0: number; y1: number; /** direction a climber faces */ yaw: number }
export interface Water { x0: number; x1: number; z0: number; z1: number; top: number }
export interface Dummy { x: number; z: number; kind: 'dummy' | 'target' }
export interface Level { boxes: Box[]; ladders: Ladder[]; water: Water[]; dummies: Dummy[]; spawn: [number, number, number] }

const S = 20; // half the size of the yard
const box = (look: Look, x: number, z: number, w: number, d: number, y0: number, y1: number, more: Partial<Box> = {}): Box => ({ look, x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, y0, y1, ...more });
export const POOL: Water = { x0: 8, x1: 17, z0: -4, z1: 4, top: -0.22 };

function build(): Level {
  const b: Box[] = [], P = POOL, D = -2.6;
  // ground around the pool, then its basin
  b.push({ look: 'floor', x0: -S, x1: P.x0, z0: -S, z1: S, y0: D, y1: 0 }, { look: 'floor', x0: P.x1, x1: S, z0: -S, z1: S, y0: D, y1: 0 }, { look: 'floor', x0: P.x0, x1: P.x1, z0: -S, z1: P.z0, y0: D, y1: 0 }, { look: 'floor', x0: P.x0, x1: P.x1, z0: P.z1, z1: S, y0: D, y1: 0 }, { look: 'pool', x0: P.x0, x1: P.x1, z0: P.z0, z1: P.z1, y0: D - 0.4, y1: D });
  for (const [x, z, w, d] of [[0, S + 0.25, 2 * S + 1, 0.5], [0, -S - 0.25, 2 * S + 1, 0.5], [S + 0.25, 0, 0.5, 2 * S], [-S - 0.25, 0, 0.5, 2 * S]]) b.push(box('wall', x, z, w, d, 0, 4.5));
  // straight ahead: stairs up to a deck, a ramp down its left side, a ladder and a hanging edge on the others
  for (let i = 0; i < 12; i++) b.push(box('step', 0, 7.15 + i * 0.3, 3, 0.3, 0, 0.2 * (i + 1)));
  b.push(box('block', 0, 13.1, 9, 5, 0, 2.4, { label: '2.4 m' }), box('step', 7.5, 13.6, 6, 2.6, 0, 2.4, { ramp: '-x' }), box('block', -2.9, 14.6, 3, 2, 2.4, 4, { label: '1.6 m' }));
  // left: blocks from ankle to overhead, then fences to vault
  [[0.25, 1.6], [0.5, 1.6], [0.8, 1.6], [1.1, 1.6], [1.5, 1.6], [1.9, 1.6], [2.3, 1.6]].forEach(([h, w], i) => b.push(box('block', -17.4 + i * 2.1, 5.2, w, 2.2, 0, h, { label: h + ' m' })));
  for (const [i, h] of [0.6, 0.8, 1].entries()) b.push(box('fence', -9.5, -1 - i * 3.2, 3.2, 0.16, 0, h, { label: h + ' m' }));
  // behind: a crawl tunnel, a beam between two blocks
  b.push(box('wall', -4.6, -11, 0.4, 5, 0, 1.25), box('wall', -2.4, -11, 0.4, 5, 0, 1.25), box('roof', -3.5, -11, 2.6, 5, 1.25, 1.5));
  b.push(box('block', -16.5, -13, 2, 2, 0, 0.8), box('block', -8.5, -13, 2, 2, 0, 0.8), box('beam', -12.5, -13, 6, 0.24, 0.62, 0.8), box('step', -16.5, -10.9, 2, 2.2, 0, 0.8, { ramp: '-z' }));
  // a tower with a ladder beside the pool, high enough to regret
  b.push(box('block', 12.5, 6.2, 2.4, 2, 0, 4.2, { label: '4.2 m' }), box('beam', 12.5, 4.4, 0.9, 1.8, 4.05, 4.2));
  return { boxes: b, water: [P], ladders: [{ x: -4.5, z: 12.2, y0: 0, y1: 2.4, yaw: Math.PI / 2 }, { x: 12.5, z: 7.2, y0: 0, y1: 4.2, yaw: Math.PI }], dummies: [{ x: 2.6, z: -7.5, kind: 'dummy' }, { x: 4.6, z: -8.2, kind: 'dummy' }, { x: 6.6, z: -7.5, kind: 'dummy' }, { x: 2, z: -17, kind: 'target' }, { x: 5, z: -18, kind: 'target' }, { x: 8, z: -17, kind: 'target' }], spawn: [0, 0, 0] };
}
export const LEVEL = build();

/** top of a box above a point, following the slope of a ramp */
export function topAt(b: Box, x: number, z: number) {
  if (!b.ramp) return b.y1; const u = b.ramp === '+x' ? (x - b.x0) / (b.x1 - b.x0) : b.ramp === '-x' ? (b.x1 - x) / (b.x1 - b.x0) : b.ramp === '+z' ? (z - b.z0) / (b.z1 - b.z0) : (b.z1 - z) / (b.z1 - b.z0); return b.y0 + (b.y1 - b.y0) * Math.min(1, Math.max(0, u));
}
const over = (b: Box, x: number, z: number, r: number) => x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r;
/** highest surface not above `max` under a disc of radius r */
export function groundAt(L: Level, x: number, z: number, max: number, r = 0): number { let y = -Infinity; for (const b of L.boxes) if (over(b, x, z, r)) { const t = topAt(b, x, z); if (t <= max && t > y) y = t; } return y; }
/** underside of the lowest thing above `from` */
export function ceilingAt(L: Level, x: number, z: number, from: number, r = 0): number { let y = Infinity; for (const b of L.boxes) if (over(b, x, z, r) && b.y0 >= from && b.y0 < y) y = b.y0; return y; }
/** push a standing cylinder out of everything it cannot step onto; returns the wall normal it met, if any */
export function collide(L: Level, p: { x: number; y: number; z: number }, r: number, step: number, tall: number): { nx: number; nz: number } | null {
  let hit: { nx: number; nz: number } | null = null;
  for (let pass = 0; pass < 3; pass++) for (const b of L.boxes) {
    if (b.y0 >= p.y + tall || !over(b, p.x, p.z, r)) continue; const cx = Math.min(b.x1, Math.max(b.x0, p.x)), cz = Math.min(b.z1, Math.max(b.z0, p.z)); if (topAt(b, cx, cz) <= p.y + step) continue;
    const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz); if (d >= r) continue;
    if (d > 1e-6) { p.x = cx + (dx / d) * r; p.z = cz + (dz / d) * r; hit = { nx: dx / d, nz: dz / d }; continue; }
    const out: [number, number, number][] = [[p.x - b.x0, -1, 0], [b.x1 - p.x, 1, 0], [p.z - b.z0, 0, -1], [b.z1 - p.z, 0, 1]], [, nx, nz] = out.sort((a, c) => a[0] - c[0])[0]; // centre is inside: leave through the nearest side
    if (nx) p.x = nx < 0 ? b.x0 - r : b.x1 + r; else p.z = nz < 0 ? b.z0 - r : b.z1 + r; hit = { nx, nz };
  }
  return hit;
}
export interface Ledge { /** height of the edge */ top: number; /** point on the edge, level with the climber */ x: number; z: number; /** direction into the wall */ yaw: number; /** how far the top reaches back */ deep: number; /** floor on the far side */ beyond: number }
/** the nearest edge in front of a point: what a hand could grab */
export function ledgeAhead(L: Level, x: number, y: number, z: number, yaw: number, reach: number, lo: number, hi: number): Ledge | null {
  const fx = Math.sin(yaw), fz = Math.cos(yaw); let best: Ledge | null = null, bd = Infinity;
  for (const b of L.boxes) {
    if (b.ramp || b.y1 < y + lo || b.y1 > y + hi || b.look === 'step') continue;
    for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { // nx,nz: into the wall
      if (nx * fx + nz * fz < 0.7) continue; const face = nx > 0 ? b.x0 : nx < 0 ? b.x1 : nz > 0 ? b.z0 : b.z1, d = nx ? (face - x) * nx : (face - z) * nz; if (d < -0.15 || d > reach || d >= bd) continue;
      const lx = nx ? face : x, lz = nz ? face : z; if (nx ? z < b.z0 || z > b.z1 : x < b.x0 || x > b.x1) continue;
      if (ceilingAt(L, lx + nx * 0.2, lz + nz * 0.2, b.y1 - 0.01) < b.y1 + 1 || groundAt(L, lx + nx * 0.2, lz + nz * 0.2, Infinity) > b.y1 + 0.05) continue; // something stands on top
      const deep = nx ? b.x1 - b.x0 : b.z1 - b.z0; bd = d; best = { top: b.y1, x: lx, z: lz, yaw: Math.atan2(nx, nz), deep, beyond: groundAt(L, lx + nx * (deep + 0.5), lz + nz * (deep + 0.5), b.y1 - 0.05) };
    }
  }
  return best;
}
export const waterAt = (L: Level, x: number, z: number): Water | null => L.water.find(w => x > w.x0 && x < w.x1 && z > w.z0 && z < w.z1) ?? null;
/** distance along a ray to the first solid thing: camera and bullets */
export function rayHit(L: Level, o: [number, number, number], d: [number, number, number], far: number): number {
  let best = far; for (const b of L.boxes) { let t0 = 0, t1 = best; const lo = [b.x0, b.y0, b.z0], hi = [b.x1, b.y1, b.z1]; let ok = true; for (let i = 0; i < 3 && ok; i++) { if (Math.abs(d[i]) < 1e-9) { ok = o[i] >= lo[i] && o[i] <= hi[i]; continue; } let a = (lo[i] - o[i]) / d[i], c = (hi[i] - o[i]) / d[i]; if (a > c) [a, c] = [c, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, c); ok = t0 <= t1; } if (ok && t0 < best && !(b.ramp && o[1] + d[1] * t0 > topAt(b, o[0] + d[0] * t0, o[2] + d[2] * t0) + 0.4)) best = t0; }
  return best;
}

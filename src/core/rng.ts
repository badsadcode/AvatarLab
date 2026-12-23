/** Deterministic PRNG (mulberry32). Same seed, same character, on every machine. */
export class Rng {
  private s: number;
  constructor(seed: number) { this.s = (seed >>> 0) || 1; }
  next() { let t = (this.s += 0x6d2b79f5); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  range(a: number, b: number) { return a + (b - a) * this.next(); }
  int(a: number, b: number) { return Math.floor(this.range(a, b + 1)); }
  pick<T>(a: readonly T[]): T { return a[Math.floor(this.next() * a.length)]; }
  chance(p: number) { return this.next() < p; }
  /**
   * Random order. Never use sort(() => next() - 0.5) for this: how often sort calls its comparator is up to the engine, in Electron 45 it even
   * changes while the app runs, and everything drawn afterwards shifts: same seed, other clothes. This is a fixed insertion sort with the steps Node 24 takes.
   */
  shuffle<T>(list: readonly T[]): T[] {
    const a = [...list], n = a.length, flip = () => this.next() - 0.5; if (n < 2) return a;
    let run = 2; const down = flip() < 0; while (run < n && flip() < 0 === down) run++; if (down) a.splice(0, run, ...a.slice(0, run).reverse());
    for (let i = run; i < n; i++) { const x = a[i]; let lo = 0, hi = i; while (lo < hi) { const mid = lo + ((hi - lo) >> 1); if (flip() < 0) hi = mid; else lo = mid + 1; } a.splice(i, 1); a.splice(lo, 0, x); } return a;
  }
  /** Approximately normal, clamped to +-2.5 sigma. */
  gauss(mean = 0, sd = 1) { let s = 0; for (let i = 0; i < 6; i++) s += this.next(); return mean + sd * Math.max(-2.5, Math.min(2.5, (s - 3) * 1.414)); }
}
export const hash1 = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
export const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Smooth 3D value noise in -1..1. */
export function noise3(x: number, y: number, z: number) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const f = (t: number) => t * t * (3 - 2 * t), u = f(x - xi), v = f(y - yi), w = f(z - zi);
  const h = (i: number, j: number, k: number) => { let n = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1274126177); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 2147483648 - 1; };
  return lerp(lerp(lerp(h(xi, yi, zi), h(xi + 1, yi, zi), u), lerp(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), u), v),
    lerp(lerp(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), u), lerp(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), u), v), w);
}

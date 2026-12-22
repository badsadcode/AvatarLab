/**
 * Hair cards: hair made of flat strips with a strand texture that is see-through between the strands.
 * An experiment next to the sculpted hair in hair.ts: one hairstyle and one beard. A thin sculpted layer underneath hides the skin.
 */
import { Vector3 } from 'three';
import type { Fit } from './fit';
import type { MatInst } from './types';
import { Builder, spline, v3, type W4 } from './geo';
import { clamp, lerp, smooth } from './rng';

const PI = Math.PI, CLUMPS = 4; // strand clumps side by side in the texture, see HAIR_FS
/** repeatable random number 0..1 */
const rnd = (n: number) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

/** lays strips into one part and gives it soft normals, so light runs over the hair as over one rounded volume instead of over single planes */
function cards(f: Fit, name: string, m: MatInst, axis: Vector3, soft: number, fn: (strip: (pts: Vector3[], out: Vector3[], width: number, clump: number, w: (t: number, p: Vector3) => W4) => void) => void) {
  const p = f.build(name, m, (g: Builder) => fn((pts, out, width, clump, w) => { const c = Math.floor(clump * CLUMPS) % CLUMPS; g.ribbon(pts, t => width * lerp(1, 0.7, t), out, [c / CLUMPS + 0.004, 0.01, (c + 1) / CLUMPS - 0.004, 0.99], w, f.low ? 0 : 0.12); }), 'head', 180, { kind: 'hair', alpha: true, doubleSided: true });
  if (!p) return; const P = p.position, N = p.normal, I = p.index, a = new Vector3(), n = new Vector3();
  // ribbons face inwards; turned round, because the back of a double-sided surface is lit from the wrong side
  for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; }
  for (let i = 0; i < P.length; i += 3) { a.fromArray(P, i).sub(axis); if (a.y < 0) a.y *= 0.15; a.normalize(); n.fromArray(N, i).multiplyScalar(soft - 1).addScaledVector(a, soft).normalize().toArray(N, i); }
}

const dir = (az: number, el: number) => v3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));

export interface CardHair { H: number; k: number; L: number; V: number; seed: number; underHat: boolean; m: MatInst; /** elevation of a height between eyes (0) and crown (1) */ elAt: (az: number, h: number) => number; clear: (y: number, az: number) => number; weight: (t: number, p: Vector3) => W4 }
/** long hair with a centre parting: strips run from the parting over the head, then hang over the shoulders */
export function longCards(f: Fit, o: CardHair) {
  const { H, k, L, V, seed } = o, c = f.head().c, low = f.low, layers = low ? 2 : 3, per = low ? 11 : 15, y1 = f.headP(PI, o.elAt(PI, 0.35), 0).y - (0.26 + 0.3 * L) * H;
  cards(f, 'Hair strands', o.m, c, 0.75, strip => {
    for (let l = 0; l < layers; l++) for (const s of [-1, 1]) for (let i = 0; i < per; i++) {
      const id = seed + l * 97 + i * 7.3 + (s > 0 ? 500 : 0), m = clamp((i + (l % 2) * 0.5 + 0.5 * (rnd(id) - 0.5)) / (per - 0.5), 0, 1), out = (o.underHat ? 0.002 + 0.003 * l : 0.007 + 0.007 * l) * (0.6 + 0.4 * V) + 0.004 * rnd(id + 1);
      // from the parting (forehead at m = 0, crown, back of the head at m = 1) in a bow round the temple to where the hair starts to hang; under a hat just the last bit
      const hat = o.underHat, a1 = lerp(1.32, PI, Math.pow(m, 0.9)), hang = o.elAt(a1, -0.1), pts: Vector3[] = [];
      const root = m < 0.5 ? dir(0, lerp(o.elAt(0, 0.66), PI / 2, m / 0.5)) : dir(PI, lerp(PI / 2, 0.9, (m - 0.5) / 0.5)), bow = dir(lerp(0.95, PI - 0.2, m), lerp(1.0, 0.75, m)), tip = dir(a1, hang);
      for (let j = 0; j <= 5; j++) { const t = j / 5, d = root.clone().multiplyScalar((1 - t) ** 2).addScaledVector(bow, 2 * t * (1 - t)).addScaledVector(tip, t * t).normalize(), az = hat ? a1 : Math.atan2(d.x, d.z), el = hat ? lerp(o.elAt(a1, 0.12), hang, t) : Math.asin(d.y); pts.push(f.headP(s * az, el, (hat ? out : lerp(0.002 + 0.002 * l, out + 0.01 * V * Math.sin(PI * t), smooth(0, 0.35, t))) * k)); }
      const q = pts[5], end = lerp(y1, q.y, 0.16 * rnd(id + 2) + 0.1 * (layers - 1 - l)), n = 5; let R = Math.hypot(q.x, q.z - c.z);
      for (let j = 1; j <= n; j++) { const y = lerp(q.y, end, j / n), az = s * (a1 + 0.05 * (rnd(id + 3) - 0.5) * j), far = o.clear(Math.max(y, f.joint('pelvis').y), az) + (0.006 + 0.007 * l) * H; R = Math.max(R * 0.985, y < f.joint('neck_01').y + 0.02 * f.H ? far : 0); pts.push(v3(Math.sin(az) * R, y, c.z * lerp(1, 0.5, j / n) + Math.cos(az) * R)); }
      const line = low ? pts : spline(pts, 13), up = line.map(p => { const d = p.clone().sub(c); if (d.y < 0) d.y = 0; return d.normalize(); });
      strip(line, up, H * (low ? 1.45 : 1) * lerp(0.05, 0.068, rnd(id + 4)), rnd(id + 5), o.weight);
    }
  });
}

export interface CardBeard { H: number; k: number; L: number; seed: number; m: MatInst; mouth: Vector3; /** upper edge of the beard by azimuth */ top: (a: number) => number; weight: (p: Vector3) => W4 }
/** full beard: rows of short strips from the jaw down, lower rows first, and a moustache */
export function beardCards(f: Fit, o: CardBeard) {
  const { H, k, L, seed, mouth } = o, c = f.head().c, low = f.low, rows = low ? 4 : 6, per = low ? 11 : 21;
  cards(f, 'Beard strands', o.m, c, 0.6, strip => {
    for (let r = 0; r < rows; r++) for (let i = 0; i < per; i++) {
      const id = seed + r * 61 + i * 3.7, az = lerp(-1.42, 1.42, clamp((i + (r % 2) * 0.5 + 0.4 * (rnd(id) - 0.5)) / (per - 0.5), 0, 1)), a = Math.abs(az), chin = smooth(1.2, 0.15, a), el = lerp(-0.98, o.top(a) - 0.02, r / (rows - 1)), root = f.headP(az, el, 0.002 * k), out = root.clone().sub(c).setY(0).normalize();
      const len = H * lerp(0.034, 0.06 + 0.06 * L, chin) * lerp(1, 0.85, r / (rows - 1)) * (0.65 + 0.6 * rnd(id + 1)), away = lerp(0.1, 0.3, chin) * lerp(0.6, 1.15, r / (rows - 1)), pts = [0, 0.33, 0.66, 1].map(t => root.clone().addScaledVector(out, len * away * Math.sin(t * PI * 0.6) + 0.004 * H * t).add(v3(-root.x * 0.4 * t * t * chin + (rnd(id + 6) - 0.5) * 0.25 * len * t, -len * t, 0)));
      strip(pts, pts.map(() => out), H * (low ? 2 : 1) * lerp(0.026, 0.038, rnd(id + 2)), rnd(id + 3), (_t, p) => o.weight(p.y < root.y ? root : p));
    }
    const y = mouth.y + (f.h.kind === 'block' ? 0.019 : 0.0115) * H, n = low ? 4 : 6; for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const at = (x: number, yy: number, d: number) => { const z = mouth.z - c.z, p = f.headP(Math.atan2(x, z), f.elAt(yy), d * k); p.y = yy; return p; }, u = i / (n - 1), id = seed + 900 + i * 5.1 + s, x0 = s * lerp(0.003, 0.028, u) * H, x1 = x0 + s * lerp(0.022, 0.026, u) * H, pts = [at(x0, y + 0.004 * H, 0.003), at((x0 + x1) / 2, y - 0.004 * H, 0.011), at(x1, y - lerp(0.02, 0.034, u) * H, 0.009)];
      strip(pts, pts.map(p => p.clone().sub(c).setY(0).normalize()), H * 0.021, rnd(id), () => [[f.bone('head'), 0.7], [f.bone('jaw'), 0.3]]); }
  });
}

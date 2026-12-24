/**
 * Finds out where somebody sits, holds on and puts their feet in a vehicle model that was not made here.
 * Space: metres, +Z ahead, +X left, y = 0 the ground, origin wherever the model has it. core/ride.ts then moves the riding clips onto these places.
 *
 * Parts are recognised by `extras.noor.part` (seat, steering), as BadMotors writes it, or by their names. Everything between them is measured with rays,
 * so a car needs no markers for its floor, pedals or roof. What cannot be found gets a sensible guess, listed in `guessed`, for a person to correct.
 */
import { Box3, DoubleSide, Matrix4, Mesh, MeshBasicMaterial, Raycaster, Vector3, type Object3D } from 'three';

export type P3 = [number, number, number];
export interface Fit {
  /** car: steering wheel, feet on a floor in front of the seat. The others: handlebar, astride; it decides which clips suit */
  kind: 'car' | 'bicycle' | 'motorbike' | 'moped';
  /** middle of the seat, on the cushion; z of a car seat = front of the backrest, of a saddle = its middle */ seat: P3;
  /** steering wheel: middle, radius and how far it is tipped back from upright, in degrees */ wheel?: { at: P3; r: number; tilt: number };
  /** bike: left handlebar grip, the right one mirrors it. On a passenger's seat of a car there is neither */ grip?: P3;
  /** car: y = floor under the heels, z = where the balls of the feet press. bike: left footrest or, with a crank, the middle of the cranks at the height of the axle */ foot: P3;
  /** bicycles: length of the cranks */ crank?: number;
  /** ceiling above and around the seat, if there is one: [z, height] from back to front */ roof?: [number, number][];
  /** x of the outside of the vehicle beside the seat */ side: number;
  /** height of the road */ ground: number;
  /** where the back and front tyres touch it, for wheelies and hard braking */ tyres?: [number, number];
}
export interface Place { id: string; label: string; fit: Fit; guessed: string[] }

const partOf = (o: Object3D): string => { const n = (o.userData as { noor?: { part?: string } }).noor; return typeof n?.part === 'string' ? n.part : ''; };
const isSeat = (o: Object3D) => partOf(o) === 'seat' || /seat|saddle/i.test(o.name), isWheel = (o: Object3D) => partOf(o) === 'steering' || /steering[ _-]?wheel/i.test(o.name), isBars = (o: Object3D) => /handle[ _-]?bar|^bars?$|fork and bars/i.test(o.name), isRest = (o: Object3D) => /foot[ _-]?(peg|rest)|^pegs?/i.test(o.name), isCrank = (o: Object3D) => /crank/i.test(o.name);
const meshes = (o: Object3D) => { const l: Mesh[] = []; o.traverse(x => { if ((x as Mesh).isMesh && !/colonly|collision/i.test(x.name)) l.push(x as Mesh); }); return l; };
/** outermost objects that match, so the pieces of a seat do not count as seats of their own */
const top = (root: Object3D, is: (o: Object3D) => boolean) => { const l: Object3D[] = [], go = (o: Object3D) => { if (o !== root && is(o)) l.push(o); else o.children.forEach(go); }; go(root); return l; };
export const points = (o: Object3D): Vector3[] => meshes(o).flatMap(m => { const p = m.geometry.attributes.position; return Array.from({ length: p.count }, (_, i) => new Vector3().fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld)); });

export const wheelOf = (root: Object3D): Object3D | undefined => top(root, isWheel)[0], barsOf = (root: Object3D): Object3D | undefined => top(root, isBars)[0];

/** first thing a ray meets, whichever way its faces look */
class Rays {
  private rc = new Raycaster(); private solid = new MeshBasicMaterial({ side: DoubleSide });
  constructor(private list: Mesh[]) {}
  hit(from: Vector3, dir: Vector3, far = 5): number | null { this.rc.set(from, dir); this.rc.far = far; let best: number | null = null; for (const m of this.list) { const keep = m.material; m.material = this.solid; const h = this.rc.intersectObject(m, false)[0]; m.material = keep; if (h && (best === null || h.distance < best)) best = h.distance; } return best; }
}
const UP = new Vector3(0, 1, 0), DOWN = new Vector3(0, -1, 0), AHEAD = new Vector3(0, 0, 1), BACK = new Vector3(0, 0, -1), median = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];

/** middle, radius and tilt of a steering wheel from the points of its rim */
export function rim(p: Vector3[]): NonNullable<Fit['wheel']> {
  const box = new Box3().setFromPoints(p), x = (box.min.x + box.max.x) / 2, r = (box.max.x - box.min.x) / 2, c = box.getCenter(new Vector3()); let best = { tilt: 25, thick: Infinity, mid: 0 };
  // the rim is where the wheel is widest: look at it from every angle and keep the one from which it is flattest
  const outer = p.filter(v => Math.hypot(v.x - x, v.y - c.y, v.z - c.z) > r * 0.86); for (let t = 0; t <= 85; t++) { const a = (t * Math.PI) / 180, d = outer.map(v => (v.z - c.z) * Math.cos(a) - (v.y - c.y) * Math.sin(a)); /* along the column, which points ahead and down */ const lo = Math.min(...d), hi = Math.max(...d); if (hi - lo < best.thick) best = { tilt: t, thick: hi - lo, mid: (lo + hi) / 2 }; }
  const a = (best.tilt * Math.PI) / 180; return { at: [x, c.y - Math.sin(a) * best.mid, c.z + Math.cos(a) * best.mid], r, tilt: best.tilt };
}

function carSeat(seat: Object3D, wheel: Object3D | undefined, rays: Rays, onSeat: Rays, all: Box3): { fit: Fit; guessed: string[] } {
  const b = new Box3().setFromPoints(points(seat)), x = (b.min.x + b.max.x) / 2, h = b.max.y - b.min.y, guessed: string[] = [], tops: number[] = [];
  for (let i = 1; i < 12; i++) { const d = onSeat.hit(new Vector3(x, b.max.y + 0.1, b.min.z + ((b.max.z - b.min.z) * i) / 12), DOWN, h + 0.2); if (d !== null && b.max.y + 0.1 - d < b.min.y + h * 0.5) tops.push(b.max.y + 0.1 - d); }
  const y = tops.length ? median(tops) : b.min.y + h * 0.25; if (!tops.length) guessed.push('seat');
  const d = onSeat.hit(new Vector3(x, y + 0.22, b.max.z + 0.02), BACK, 2), back = d === null ? b.min.z + 0.1 : b.max.z + 0.02 - d, front = b.max.z;
  const fl = rays.hit(new Vector3(x, y - 0.03, front + 0.14), DOWN, 1.2), floor = fl === null ? y - 0.3 : y - 0.03 - fl; if (fl === null) guessed.push('floor');
  const w = rays.hit(new Vector3(x, floor + 0.14, front + 0.05), AHEAD, 1.6), wall = w === null ? front + 0.55 : front + 0.05 + w; if (w === null) guessed.push('pedals');
  // the ceiling curves down towards the sides, the windscreen and the rear window: a strip as wide as a head, from back to front
  const roof: [number, number][] = []; for (let i = -2; i <= 7; i++) { const z = back + i * 0.1, d = [-0.1, 0, 0.1].map(dx => rays.hit(new Vector3(x + dx, y + 0.35, z), UP, 2)).filter(h => h !== null); if (d.length) roof.push([z, y + 0.35 + Math.min(...d)]); } const s = Math.sign(x) || 1;
  return { fit: { kind: 'car', seat: [x, y, back], ...(wheel ? { wheel: rim(points(wheel)) } : {}), foot: [x, floor, wall - 0.03], ...(roof.length ? { roof } : {}), side: s > 0 ? all.max.x : all.min.x, ground: all.min.y }, guessed };
}

/** everybody who can sit in it, drivers first */
export function placesIn(root: Object3D): Place[] {
  root.updateMatrixWorld(true); const seats = top(root, isSeat).filter(o => meshes(o).length), wheel = top(root, isWheel)[0], bars = top(root, isBars)[0], solid = meshes(root), all = new Box3().setFromPoints(points(root)), size = all.getSize(new Vector3());
  if (wheel || (!bars && size.x > 0.9)) {
    const wx = wheel ? rim(points(wheel)).at[0] : 0, out: Place[] = [], name = (x: number) => (Math.abs(x) < 0.12 ? 'middle' : x > 0 ? 'left' : 'right');
    for (const s of seats) { const b = new Box3().setFromPoints(points(s)), wide = b.max.x - b.min.x, x = (b.min.x + b.max.x) / 2, own = new Rays(meshes(s)), mine = new Set([s, ...(wheel ? [wheel] : [])].flatMap(meshes)), rays = new Rays(solid.filter(m => !mine.has(m))), drives = !!wheel && Math.abs(x - wx) < Math.min(0.25, wide / 2) && rim(points(wheel)).at[2] > b.min.z && !out.some(p => p.id === 'driver');
      const at = carSeat(s, drives ? wheel : undefined, rays, own, all); if (drives) { out.push({ id: 'driver', label: 'Driver', ...at }); continue; }
      // a bench has room for two at its sides
      for (const px of wide > 0.85 ? [x + wide * 0.27, x - wide * 0.27] : [x]) { const row = b.min.z < (wheel ? rim(points(wheel)).at[2] : 0) - 1.05 || wide > 0.85 ? 'Back' : 'Front', id = `${row}_${name(px)}`.toLowerCase(); out.push({ id: out.some(p => p.id === id) ? id + '_' + out.length : id, label: `${row} ${name(px)}`, guessed: at.guessed, fit: { ...at.fit, seat: [px, at.fit.seat[1], at.fit.seat[2]], foot: [px, at.fit.foot[1], at.fit.foot[2]], side: px >= 0 ? all.max.x : all.min.x } }); } }
    if (!out.length) { const w = wheel && rim(points(wheel)), x = w ? w.at[0] : 0, y = w ? w.at[1] - 0.42 : all.min.y + size.y * 0.35, z = w ? w.at[2] - 0.62 : 0; out.push({ id: 'driver', label: 'Driver', guessed: ['seat', 'floor', 'pedals'], fit: { kind: 'car', seat: [x, y, z], ...(w ? { wheel: w } : { wheel: { at: [x, y + 0.42, z + 0.62] as P3, r: 0.18, tilt: 25 } }), foot: [x, y - 0.3, z + 1], side: x >= 0 ? all.max.x : all.min.x, ground: all.min.y } }); }
    return out.sort((a, b) => +(b.id === 'driver') - +(a.id === 'driver'));
  }
  // something to sit astride: the saddle is the highest thing in the middle, unless it has a name
  const guessed: string[] = [], rays = new Rays(solid), long = size.z, mid = (all.min.z + all.max.z) / 2, sb = seats[0] && new Box3().setFromPoints(points(seats[0])), sz = sb ? (sb.min.z + sb.max.z) / 2 : mid - long * 0.12, down = rays.hit(new Vector3(0, all.max.y + 0.1, sz), DOWN, size.y + 0.2), y = sb ? sb.max.y : down === null ? size.y * 0.7 : all.max.y + 0.1 - down; if (!sb) guessed.push('seat');
  // a bicycle saddle without a name: the highest thing in the back half that is wider than a tube. (The top tube often rises above it towards the bars.)
  let sy = y, sat = sz; if (!sb && top(root, isCrank).length) { const l: [number, number][] = []; for (let i = 0; i <= 40; i++) { const z = all.min.z + long * (0.12 + (0.43 * i) / 40), d = [-0.04, 0, 0.04].map(x => rays.hit(new Vector3(x, all.max.y + 0.1, z), DOWN, size.y + 0.2)); if (d.every(q => q !== null) && Math.max(...(d as number[])) - Math.min(...(d as number[])) < 0.03) l.push([z, all.max.y + 0.1 - d[1]!]); } const hi = Math.max(...l.map(q => q[1])), on = l.filter(q => q[1] > hi - 0.035); if (on.length) { sy = hi; sat = (on[0][0] + on[on.length - 1][0]) / 2; } }
  // grips: the outer ends of the handlebar
  const hp = bars ? points(bars) : points(root).filter(v => v.y > y && v.z > sz), wideX = Math.max(0.2, ...hp.map(v => v.x)), ends = hp.filter(v => v.x > wideX - 0.1), g = ends.length ? ends.reduce((a, v) => a.add(v), new Vector3()).divideScalar(ends.length) : new Vector3(0.32, y + 0.25, sz + 0.6); if (!bars) guessed.push('grips');
  const cr = top(root, isCrank)[0], rest = top(root, isRest), cb = cr && new Box3().setFromPoints(points(cr)), rp = rest.flatMap(points).filter(v => v.x > 0); let foot: P3, crank: number | undefined;
  if (cb) { crank = Math.max(cb.max.y - cb.min.y, cb.max.z - cb.min.z) / 2; foot = [Math.max(0.09, cb.max.x - 0.04), (cb.min.y + cb.max.y) / 2, (cb.min.z + cb.max.z) / 2]; } else if (rp.length) { const q = new Box3().setFromPoints(rp); foot = [q.max.x - 0.05, q.max.y, (q.min.z + q.max.z) / 2]; } else { foot = [0.17, all.min.y + (y - all.min.y) * 0.42, sz + 0.08]; guessed.push('footrests'); }
  const low = points(root).filter(v => v.y < all.min.y + 0.02), back = low.filter(v => v.z < mid), ahead = low.filter(v => v.z >= mid), mean = (l: Vector3[]) => l.reduce((a, v) => a + v.z, 0) / l.length;
  return [{ id: 'driver', label: 'Rider', guessed, fit: { kind: crank ? 'bicycle' : 'motorbike', ground: all.min.y, ...(back.length && ahead.length ? { tyres: [mean(back), mean(ahead)] as [number, number] } : {}), seat: [0, sy, sat], grip: [g.x, g.y, g.z], foot, ...(crank ? { crank } : {}), side: all.max.x } }];
}
/** turned by quarter turns and scaled so that it points along +Z and is as big as in life; the model itself is not changed */
export const place = (yaw: number, scale: number) => new Matrix4().makeRotationY((yaw * Math.PI) / 180).multiply(new Matrix4().makeScale(scale, scale, scale));

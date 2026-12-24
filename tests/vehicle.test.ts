import { BoxGeometry, Group, Matrix4, Mesh, MeshBasicMaterial, TorusGeometry, Vector3, BufferAttribute, BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { exportList, EMPTY_GARAGE, measure } from '../src/app/garage';
import { bake, evalClip, leaning, makeRig } from '../src/core/anim';
import { generate } from '../src/core/archetypes';
import { CLIP } from '../src/core/clips';
import { propsFor } from '../src/core/props';
import { Stage } from '../src/core/props-kit';
import { onRim, ride, ridesFor, seatOf } from '../src/core/ride';
import { place, placesIn, type Place } from '../src/core/vehicle';
import { build } from './util';

const box = (name: string, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, part?: string) => { const m = new Mesh(new BoxGeometry(x1 - x0, y1 - y0, z1 - z0), new MeshBasicMaterial()); m.name = name; m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); if (part) m.userData.noor = { v: 1, part }; return m; };
/** the simplest thing one can sit in. `marked`: parts say what they are, otherwise only their names do */
function car(roof = 1.55, marked = true) {
  const g = new Group(), seat = (n: string, x0: number, x1: number, z: number) => { const s = new Group(); s.name = marked ? 'Part_' + n : 'Seat_' + n; if (marked) s.userData.noor = { v: 1, part: 'seat' }; s.add(box('a', x0, x1, 0.36, 0.5, z - 0.4, z + 0.12), box('b', x0, x1, 0.5, 1.0, z - 0.52, z - 0.4)); return s; };
  g.add(box('floor', -0.8, 0.8, 0.18, 0.22, -1.6, 1), box('firewall', -0.8, 0.8, 0.2, 0.9, 1, 1.05), box('roof', -0.7, 0.7, roof, roof + 0.05, -1.5, 0.5), box('left', 0.8, 0.85, 0.2, 0.9, -1.6, 1), box('right', -0.85, -0.8, 0.2, 0.9, -1.6, 1), box('tyres', -0.85, 0.85, 0, 0.2, -1.2, -0.7), seat('FL', 0.12, 0.62, 0), seat('FR', -0.62, -0.12, 0), seat('Rear', -0.6, 0.6, -0.95));
  const w = new Mesh(new TorusGeometry(0.18, 0.012, 8, 32), new MeshBasicMaterial()); w.name = marked ? 'Rim' : 'SteeringWheel'; if (marked) w.userData.noor = { v: 1, part: 'steering' }; w.position.set(0.37, 0.88, 0.3); w.rotation.x = (25 * Math.PI) / 180; g.add(w); return g;
}
const rig = (id: string, seed: number) => { const c = build(generate(id, seed, { style: 'chunky' })); return makeRig(c.body, c.parts); }, CIV = rig('civilian', 5), DWARF = rig('dwarf', 3), BRUTE = rig('brute', 3), us = [0, 0.2, 0.4, 0.6, 0.8], SIDES = [['l', 1], ['r', -1]] as const;
const vec = (p: [number, number, number]) => new Vector3(...p);

describe('finding the seats', () => {
  it.each([true, false])('knows its way around a car (marked: %s)', marked => {
    const p = placesIn(car(1.55, marked)); expect(p.map(x => x.id)).toEqual(['driver', 'front_right', 'back_left', 'back_right']); const f = p[0].fit; expect(p[0].guessed).toEqual([]);
    expect(f.seat[0]).toBeCloseTo(0.37, 2); expect(f.seat[1]).toBeCloseTo(0.5, 2); expect(f.seat[2]).toBeCloseTo(-0.4, 2); expect(f.wheel!.at[1]).toBeCloseTo(0.88, 1); expect(f.wheel!.at[2]).toBeCloseTo(0.3, 1); expect(f.wheel!.tilt).toBeCloseTo(25, -0.5); expect(f.wheel!.r).toBeCloseTo(0.19, 1); expect(f.foot[1]).toBeCloseTo(0.22, 2); expect(f.foot[2]).toBeCloseTo(0.97, 1); expect(f.roof![3][1]).toBeCloseTo(1.55, 2);
  });
  it('says what it had to guess', () => { const g = new Group(); g.add(box('body', -0.8, 0.8, 0.2, 1.4, -2, 2)); const [p] = placesIn(g); expect(p.id).toBe('driver'); expect(p.guessed).toContain('seat'); });
  it('measures a model that lies the wrong way round and in another size', () => { const root = new Group(), c = car(); c.applyMatrix4(place(90, 0.5)); root.add(c); const v = measure({ id: 'x', name: 'x', root, places: [], found: [], yaw: 0, scale: 1 }, 270, 2); expect(v.places[0].id).toBe('driver'); expect(vec(v.places[0].fit.wheel!.at).distanceTo(new Vector3(0.37, 0.88, 0.3))).toBeLessThan(0.02); });
  it('offers what suits the seat', () => { const p = placesIn(car()); expect(ridesFor(p[0])).toContain('drive_car'); expect(ridesFor(p[0])).not.toContain('drive_cart'); expect(ridesFor(p[0])).toContain('car_enter_l'); expect(ridesFor(p[1])).toEqual(['car_passenger', 'car_enter_r', 'car_exit_r']); });
});

describe('sitting in a car', () => {
  const [driver, , back] = placesIn(car());
  it.each([['civilian', CIV], ['dwarf', DWARF]] as const)('%s holds the wheel through every turn', (_n, R) => { for (const id of ridesFor(driver).filter(i => /^drive_(?!reverse|shift)/.test(i))) { const c = ride(R, CLIP[id], driver.fit), S = new Stage(R, c, true); for (const u of us) { const p = evalClip(c, u * c.dur); for (const [s, g] of SIDES) expect(S.hand(s, u).distanceTo(onRim(driver.fit.wheel!, p[s + '.ra'], g)), `${id} ${s} @${u}`).toBeLessThan(0.02); } } });
  it('sits on the cushion, in front of the backrest, feet on the floor', () => { const S = new Stage(CIV, ride(CIV, CLIP.drive_car, driver.fit), true), h = S.p('pelvis', 0), f = driver.fit; expect(h.x).toBeCloseTo(f.seat[0], 2); const low = S.reach('y', -1, [0], q => Math.abs(q.z - h.z) < 0.1 && Math.abs(q.x - h.x) < 0.2); expect(low).toBeLessThan(f.seat[1] + 0.02); expect(low).toBeGreaterThan(f.seat[1] - 0.12); expect(S.reach('z', -1, [0], q => q.y > f.seat[1] && q.y < f.seat[1] + 0.15)).toBeGreaterThan(f.seat[2] - 0.03); for (const s of ['l', 'r']) { const b = S.p('ball_' + s, 0); expect(b.y).toBeGreaterThan(f.foot[1]); expect(b.y).toBeLessThan(f.foot[1] + 0.2); expect(b.z).toBeLessThan(f.foot[2] + 0.02); } });
  it('fits under a low roof, or says that it does not', () => {
    const top = (R: typeof CIV, q: Place) => { const S = new Stage(R, ride(R, CLIP.drive_car, q.fit), true); return S.p('head', 0).y + R.b.height - R.b.bones[R.I.head].bindPos.y; }, low = placesIn(car(1.36))[0]; expect(seatOf(CIV, low.fit).misses.head).toBeUndefined(); expect(top(CIV, low)).toBeLessThan(1.37); expect(top(CIV, low)).toBeLessThan(top(CIV, driver)); expect(seatOf(BRUTE, placesIn(car(1.1))[0].fit).misses.head).toBeGreaterThan(0.02); });
  it('is not thrown through a low roof either', () => { const low = placesIn(car(1.36))[0], c = ride(CIV, CLIP.drive_impact, low.fit), S = new Stage(CIV, c, true); for (let i = 0; i < 24; i++) expect(S.p('head', i / 24).y + CIV.b.height - CIV.b.bones[CIV.I.head].bindPos.y, `@${i}`).toBeLessThan(1.38); });
  it('gets in from beside the door and out again', () => { for (const q of [driver, back]) for (const id of ['car_enter_l', 'car_exit_l']) { const c = ride(CIV, CLIP[id], q.fit), S = new Stage(CIV, c, true), into = id === 'car_enter_l', out = S.p('pelvis', into ? 0 : 1), sit = S.p('pelvis', into ? 1 : 0), calm = new Stage(CIV, ride(CIV, CLIP[q.fit.wheel ? 'drive_car' : 'car_passenger'], q.fit), true).p('pelvis', 0); expect(out.x).toBeGreaterThan(q.fit.side + 0.1); expect(sit.distanceTo(calm)).toBeLessThan(0.03); expect(c.rooted).toBe(true); } });
  it('keeps the way to the seat in an in-place export', () => { const b = bake(CIV, exportList(['car_enter_l'], { ...EMPTY_GARAGE, list: [measure({ id: 'x', name: 'Test car', root: new Group().add(car()) as Group, places: [], found: [], yaw: 0, scale: 1 }, 0, 1)] }).clips[0], { inPlace: true }); expect(b.root[0]).toBeGreaterThan(1); expect(Math.abs(b.root[b.root.length - 3])).toBeLessThan(1e-4); });
});

describe('riding a bike that was built for somebody else', () => {
  /** one of our own bikes, frozen into a plain model as it would come out of a file */
  const model = (R: typeof CIV, id: string) => { const S = new Stage(R, { ...CLIP[id], fn: undefined, tracks: {} }, true), g = new Group(); for (const n of propsFor(R, CLIP[id])!.nodes) { const o = new Group(); o.name = n.name; n.at(0, b => S.bone(b, 0).clone())!.decompose(o.position, o.quaternion, o.scale); for (const q of n.parts) { const geo = new BufferGeometry(); geo.setAttribute('position', new BufferAttribute(q.position, 3)); geo.setIndex(new BufferAttribute(q.index, 1)); o.add(new Mesh(geo, new MeshBasicMaterial())); } g.add(o); } return g; };
  const [bike] = placesIn(model(CIV, 'bike_ride')), [moto] = placesIn(model(CIV, 'moto_ride'));
  const aboard = (S: Stage, bone: string, u: number) => S.p(bone, u).applyMatrix4(new Matrix4().copy(S.bone('root', u)).multiply(leaning(evalClip(S.clip, u * S.dur), S.L)).invert());
  it('finds the saddle, not the top tube', () => { const hip = new Stage(CIV, { ...CLIP.bike_ride, fn: undefined, tracks: {} }, true).p('pelvis', 0); expect(Math.abs(bike.fit.seat[2] - hip.z)).toBeLessThan(0.06); });
  it('tells them apart', () => { expect(bike.fit.kind).toBe('bicycle'); expect(moto.fit.kind).toBe('motorbike'); expect(ridesFor(bike).every(i => i.startsWith('bike_'))).toBe(true); });
  it.each([['civilian', CIV], ['dwarf', DWARF], ['brute', BRUTE]] as const)('%s reaches bars and pedals', (_n, R) => {
    for (const [q, ids] of [[bike, ['bike_ride', 'bike_coast', 'bike_lean_l']], [moto, ['moto_ride', 'moto_lean_r', 'moto_wheelie']]] as const) { const f = q.fit, far = seatOf(R, f).misses.hands ?? 0; for (const id of ids) { const S = new Stage(R, ride(R, CLIP[id], f), true); for (const u of us) { for (const [s, g] of SIDES) { const h = aboard(S, `hand_${s}_socket`, u), d = h.distanceTo(new Vector3(g * f.grip![0], f.grip![1] - f.ground, f.grip![2])); expect(d, `${id} ${s} @${u}`).toBeLessThan(0.1 + far); } const l = aboard(S, 'ball_l', u); if (f.crank && !seatOf(R, f).misses.feet) expect(Math.abs(Math.hypot(l.y - R.b.bones[R.I.ball_l].bindPos.y - f.foot[1], l.z - f.foot[2]) - f.crank), `${id} pedal @${u}`).toBeLessThan(0.05); } } } });
  it('keeps the feet of someone waiting on the ground', () => { const S = new Stage(CIV, ride(CIV, CLIP.moto_idle, moto.fit), true); expect(S.reach('y', -1, [0])).toBeLessThan(0.06); });
});

describe('exporting for several vehicles', () => {
  const v = (id: string, name: string) => measure({ id, name, root: new Group().add(car()) as Group, places: [], found: [], yaw: 0, scale: 1 }, 0, 1), garage = { ...EMPTY_GARAGE, list: [v('a', 'Old car'), v('b', 'Old car')] };
  it('writes one version for each seat and leaves the rest alone', () => { const l = exportList(['idle', 'drive_car', 'car_passenger', 'moto_ride'], garage), ids = l.clips.map(c => c.id); expect(new Set(ids).size).toBe(ids.length); expect(ids.slice(0, 2)).toEqual(['idle', 'moto_ride']); expect(l.plain).toEqual(['idle', 'moto_ride']); expect(ids.length).toBe(2 + 2 * (1 + 3)); const s = JSON.parse(l.sheet!); expect(s.vehicles).toHaveLength(2); for (const x of s.vehicles.flatMap((q: any) => q.seats)) for (const n of Object.values(x.clips)) expect(ids).toContain(n); });
  it('changes nothing without vehicles', () => { const l = exportList(['idle', 'drive_car'], EMPTY_GARAGE); expect(l.clips).toEqual([CLIP.idle, CLIP.drive_car]); expect(l.sheet).toBeNull(); });
  it('bakes each under its own name and for the body at hand', () => { const c = exportList(['drive_car'], garage).clips[0], a = bake(CIV, c), b = bake(DWARF, c); expect(a.clip.id).toBe(c.id); expect(a.pelvis[0]).toBeCloseTo(0.37, 1); for (const [R, k] of [[CIV, a], [DWARF, b]] as const) expect([...k.pelvis]).toEqual([...bake(R, ride(R, CLIP.drive_car, garage.list[0].places[0].fit)).pelvis]); expect([...a.pelvis]).not.toEqual([...b.pelvis]); });
});

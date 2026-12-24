/** Vehicles from outside that riding clips are fitted to. They live only for this session: what a project keeps is the character, and what an export needs are a few measurements. */
import { Group, Matrix4, Quaternion, Vector3, type Mesh, type Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { leaning, type Clip, type Pose } from '../core/anim';
import { CLIP } from '../core/clips';
import { rideClip, ridesFor } from '../core/ride';
import { barsOf, place, placesIn, wheelOf, type Fit, type Place } from '../core/vehicle';
import { safe } from '../export/names';
import type { Picked } from './platform';

export interface Vehicle { id: string; name: string; /** the model inside a group that turns and scales it */ root: Group; places: Place[]; /** as they were found, to go back to */ found: Place[]; yaw: number; scale: number }
export interface Garage { list: Vehicle[]; active: string | null; seat: string; /** draw the vehicle see-through */ ghost: boolean }
export const EMPTY_GARAGE: Garage = { list: [], active: null, seat: 'driver', ghost: true };

let n = 0;
export async function loadVehicle(f: Picked): Promise<Vehicle> {
  const ext = f.name.split('.').pop()!.toLowerCase(), buf = f.bytes.slice().buffer as ArrayBuffer; if (ext !== 'glb' && ext !== 'gltf') throw new Error('Vehicles have to be GLB files.');
  const root = new Group(); root.add((await new GLTFLoader().parseAsync(ext === 'glb' ? buf : new TextDecoder().decode(buf), '')).scene); return measure({ id: 'v' + ++n, name: f.name.replace(/\.\w+$/, ''), root, places: [], found: [], yaw: 0, scale: 1 }, 0, 1);
}
/** turn or scale it, then look for the seats again */
export function measure(v: Vehicle, yaw: number, scale: number): Vehicle { v.root.matrixAutoUpdate = true; place(yaw, scale).decompose(v.root.position, v.root.quaternion, v.root.scale); v.root.updateMatrixWorld(true); reset(v.root); const found = placesIn(v.root); return { ...v, yaw, scale, found, places: found }; }
export const tweak = (v: Vehicle, seat: string, fn: (f: Fit) => Fit): Vehicle => ({ ...v, places: v.places.map(p => (p.id === seat ? { ...p, fit: fn(structuredClone(p.fit)) } : p)) });

export const discard = (v: Vehicle) => v.root.traverse(o => { const m = o as Mesh; if (m.isMesh) { m.geometry.dispose(); [m.material].flat().forEach(x => x.dispose()); } });

/** put moving parts back to where the model has them */
const reset = (root: Object3D) => root.traverse(o => { const h = o.userData.home as Matrix4 | undefined; if (h) { h.decompose(o.position, o.quaternion, o.scale); o.updateMatrixWorld(true); } });
/** the model during a clip: a bike leans and travels with its rider, and whatever steers turns with the hands */
export function drive(v: Vehicle, fit: Fit, p: Pose, L: number, travel: Vector3) {
  reset(v.root); place(v.yaw, v.scale).decompose(v.root.position, v.root.quaternion, v.root.scale); v.root.updateMatrixWorld(true);
  const wheel = fit.wheel ?? v.places.find(q => q.fit.wheel)?.fit.wheel, node = wheel ? wheelOf(v.root) : barsOf(v.root), a = ((p.steer ?? 0) * Math.PI) / 180;
  if (node && a) { const t = ((wheel?.tilt ?? 0) * Math.PI) / 180, axis = wheel ? new Vector3(0, Math.sin(t), -Math.cos(t)) : new Vector3(0, 0.95, -0.3).normalize(), hub = wheel ? new Vector3(...wheel.at) : new Vector3(0, fit.grip![1], fit.grip![2] + 0.05); node.userData.home ??= node.matrix.clone();
    const turn = new Matrix4().makeTranslation(hub.x, hub.y, hub.z).multiply(new Matrix4().makeRotationFromQuaternion(new Quaternion().setFromAxisAngle(axis, a))).multiply(new Matrix4().makeTranslation(-hub.x, -hub.y, -hub.z)), up = node.parent!.matrixWorld; up.clone().invert().multiply(turn).multiply(up).multiply(node.userData.home as Matrix4).decompose(node.position, node.quaternion, node.scale); }
  if (fit.kind !== 'car') { const D = Math.PI / 180, m = new Matrix4().makeTranslation(travel.x, travel.y - fit.ground, travel.z).multiply(leaning(p, L)).multiply(new Matrix4().makeTranslation((p.vx ?? 0) * L, (p.vy ?? 0) * L, (p.vz ?? 0) * L)).multiply(new Matrix4().makeRotationY((p.vyaw ?? 0) * D)).multiply(new Matrix4().makeRotationX(-(p.vnose ?? 0) * D)).multiply(new Matrix4().makeRotationZ(-(p.vroll ?? 0) * D)); m.multiply(place(v.yaw, v.scale)).decompose(v.root.position, v.root.quaternion, v.root.scale); }
  v.root.updateMatrixWorld(true);
}

/** the clips to write: whatever suits a vehicle is replaced by one version for each of its seats, everything else stays as it is */
export function exportList(ids: string[], garage: Garage): { clips: Clip[]; /** the ids that were not replaced */ plain: string[]; sheet: string | null } {
  const plain = ids.map(i => CLIP[i]).filter(Boolean); if (!garage.list.length) return { clips: plain, plain: ids, sheet: null };
  const taken = new Set<string>(), used = new Set<string>(), out: Clip[] = [], vehicles = garage.list.map(v => { let tag = safe(v.name), k = 2; while (used.has(tag)) tag = `${safe(v.name)}_${k++}`; used.add(tag);
    return { file: v.name, turned: v.yaw, scaled: v.scale, seats: v.places.map(p => { const clips: Record<string, string> = {}; for (const id of ridesFor(p)) if (ids.includes(id)) { const name = `${id}_${tag}` + (p.id === 'driver' ? '' : '_' + p.id); taken.add(id); clips[id] = name; out.push(rideClip(CLIP[id], p.fit, name, `${CLIP[id].label}, ${v.name}, ${p.label.toLowerCase()}`)); } return { place: p.id, ...rounded(p.fit), clips }; }) }; });
  return { clips: [...plain.filter(c => !taken.has(c.id)), ...out], plain: ids.filter(i => !taken.has(i)), sheet: out.length ? JSON.stringify({ about: 'Animations made to measure for these vehicles. Put the character on the origin of the vehicle, facing the same way, and play the clip named here: hands, seat and feet then meet. Clips that get in, out, on or off move the root bone, starting or ending beside the vehicle; let them. Metres, +Z ahead, +X left. `turned` (degrees) and `scaled` are what was done to the model before measuring; do the same in the game if they are not 0 and 1.', vehicles }, null, 1) : null };
}
const rounded = <T,>(x: T): T => JSON.parse(JSON.stringify(x, (_k, v) => (typeof v === 'number' ? +v.toFixed(4) : v)));
/** every clip that suits at least one seat of the loaded vehicles */
export const allRides = (g: Garage) => [...new Set(g.list.flatMap(v => v.places.flatMap(ridesFor)))];

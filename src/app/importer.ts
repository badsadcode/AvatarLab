/** Turns GLB, OBJ and FBX files into CustomAssets that live inside the recipe. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { b64, bindToBody, headSize, type RawMesh } from '../core/assets';
import { equipMatrix } from '../core/equipment';
import type { BodyState } from '../core/body';
import type { CustomAsset } from '../core/types';
import type { Picked } from './platform';

export interface Imported { name: string; mesh: RawMesh; size: [number, number, number]; tris: number; map?: string; color: string; rough: number; metal: number; /** see-through texture, as strand hair has */ cutout?: boolean; notes: string[] }
export type Region = 'asis' | 'torso' | 'trunk' | 'legs' | 'feet' | 'head' | 'body';
export const REGIONS: Record<Region, string> = { asis: 'As modelled', body: 'Whole body', trunk: 'Torso, no sleeves', torso: 'Torso & arms', legs: 'Hips & legs', feet: 'Feet', head: 'Head' };

async function textureUrl(t: THREE.Texture | null | undefined): Promise<string | undefined> {
  const im = t?.image as any; if (!im) return undefined; if (im instanceof HTMLImageElement && !im.complete) await im.decode().catch(() => {}); const w = im.width, h = im.height; if (!w || !h) return undefined;
  const k = Math.min(1, 2048 / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k); const g = c.getContext('2d')!;
  // glTF stores rows top first, everything inside the app is bottom-left
  if (t!.flipY === false) { /* image rows already match the flipped v below */ } try { g.drawImage(im, 0, 0, c.width, c.height); return c.toDataURL('image/png'); } catch { return undefined; }
}

/** average roughness (green) and metalness (blue) of a glTF texture; the plain factors are only multipliers then and would turn cloth into chrome */
function surfaceOf(m: THREE.MeshStandardMaterial | undefined): { rough: number; metal: number } {
  const o = { rough: m?.roughness ?? 0.7, metal: m?.metalness ?? 0 }, im = (m?.roughnessMap ?? m?.metalnessMap)?.image as CanvasImageSource | undefined; if (!m || !im) return o;
  try { const n = 32, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d')!; g.drawImage(im, 0, 0, n, n); const d = g.getImageData(0, 0, n, n).data; let G = 0, B = 0; for (let i = 0; i < d.length; i += 4) { G += d[i + 1]; B += d[i + 2]; } const k = 255 * n * n; return { rough: m.roughnessMap ? (o.rough * G) / k : o.rough, metal: m.metalnessMap ? (o.metal * B) / k : o.metal }; } catch { return { rough: 0.7, metal: 0 }; }
}

export async function readMesh(f: Picked): Promise<Imported> {
  const ext = f.name.split('.').pop()!.toLowerCase(), buf = f.bytes.slice().buffer as ArrayBuffer, notes: string[] = []; let root: THREE.Object3D, flipV = false;
  if (ext === 'glb' || ext === 'gltf') { root = (await new GLTFLoader().parseAsync(ext === 'glb' ? buf : new TextDecoder().decode(buf), '')).scene; flipV = true; } else if (ext === 'obj') root = new OBJLoader().parse(new TextDecoder().decode(buf)); else if (ext === 'fbx') { root = new FBXLoader().parse(buf, ''); await new Promise(r => setTimeout(r, 150)); } else throw new Error('Unsupported file type');
  root.updateMatrixWorld(true); const geos: THREE.BufferGeometry[] = [], mats: THREE.Material[] = [];
  root.traverse(o => { const m = o as THREE.SkinnedMesh; if (!m.isMesh) return; const s = m.geometry, g = new THREE.BufferGeometry(), n = s.attributes.position.count, P = new Float32Array(n * 3), v = new THREE.Vector3(); for (let i = 0; i < n; i++) m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).toArray(P, i * 3); g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    if (s.attributes.normal && !m.isSkinnedMesh) { const N = s.attributes.normal.clone(); const a = new Float32Array(n * 3), nm = new THREE.Matrix3().getNormalMatrix(m.matrixWorld); for (let i = 0; i < n; i++) v.fromBufferAttribute(N as THREE.BufferAttribute, i).applyMatrix3(nm).normalize().toArray(a, i * 3); g.setAttribute('normal', new THREE.BufferAttribute(a, 3)); }
    const U = new Float32Array(n * 2), u = s.attributes.uv; if (u) for (let i = 0; i < n; i++) { U[i * 2] = u.getX(i); U[i * 2 + 1] = flipV ? 1 - u.getY(i) : u.getY(i); } g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setIndex(s.index ? [...(s.index.array as any)] : [...Array(n).keys()]); if (m.matrixWorld.determinant() < 0) { const I = g.index!.array; for (let i = 0; i < I.length; i += 3) { const t = I[i]; I[i] = I[i + 2]; I[i + 2] = t; } } if (!g.attributes.normal) g.computeVertexNormals(); geos.push(g); mats.push(...(Array.isArray(m.material) ? m.material : [m.material])); });
  if (!geos.length) throw new Error('No meshes in this file'); const g = geos.length > 1 ? mergeGeometries(geos)! : geos[0], tris = g.index!.count / 3; if (tris > 150000) throw new Error(`${tris.toLocaleString('en')} triangles is too heavy for a game character part. Reduce it below 150,000 first.`);
  g.computeBoundingBox(); let size = g.boundingBox!.getSize(new THREE.Vector3()), k = 1; if (Math.max(size.x, size.y, size.z) > 12) { k = 0.01; notes.push('The file looked like it was in centimetres, so it was scaled to metres.'); g.scale(k, k, k); size.multiplyScalar(k); }
  const m = (mats.find(x => (x as any).map) ?? mats[0]) as THREE.MeshStandardMaterial; if (new Set(mats).size > 1) notes.push(`${new Set(mats).size} materials were merged into one. Bake them to a single texture for an exact match.`); const map = await textureUrl(m?.map); if (map === undefined && m?.map) notes.push('Its texture could not be read. Add one in the material settings.');
  return { name: f.name.replace(/\.\w+$/, ''), mesh: { position: g.attributes.position.array as Float32Array, normal: g.attributes.normal.array as Float32Array, uv: g.attributes.uv.array as Float32Array, index: new Uint32Array(g.index!.array) }, size: [size.x, size.y, size.z], tris, map, color: '#' + (m?.color?.getHexString() ?? 'b0b0b0'), ...surfaceOf(m), cutout: !!map && mats.some(x => !!(x as THREE.MeshStandardMaterial).map && (x.alphaTest > 0 || x.transparent)), notes };
}
const region = (b: BodyState, r: Region): THREE.Box3 => { const P = b.pos, J = (n: string) => b.bones[b.boneIndex[n]].bindPos, neck = J('neck_01').y, hip = J('pelvis').y, ankle = J('foot_l').y, box = new THREE.Box3(), v = new THREE.Vector3(), nb = b.human.bodyVerts; for (let i = 0; i < nb; i++) { v.fromArray(P, i * 3); const ok = r === 'body' || (r === 'torso' && v.y < neck && v.y > hip * 0.96 && b.bones[b.human.skinIndex[i * 4]].name.search(/^(hand|index|middle|ring|pinky|thumb)/) < 0) || (r === 'trunk' && v.y < neck && v.y > hip * 0.96 && b.bones[b.human.skinIndex[i * 4]].name.search(/^(spine|pelvis|clavicle)/) >= 0) || (r === 'legs' && v.y < hip * 1.06 && b.bones[b.human.skinIndex[i * 4]].name.search(/^(pelvis|thigh|calf|foot|ball)/) >= 0) || (r === 'feet' && v.y < ankle * 1.5) || (r === 'head' && v.y > neck * 1.03); if (ok) box.expandByPoint(v); } return box; };

/** was this modelled around this character's head? Hair also has to reach the crown and be wide enough, because a wig made for a small head would vanish inside a big one */
export const nearHead = (im: Imported, b: BodyState, role: 'hair' | 'beard' = 'hair') => { const box = new THREE.Box3().setFromArray(im.mesh.position as any), h = region(b, 'head'), k = b.height / 1.75, near = box.getCenter(new THREE.Vector3()).distanceTo(h.getCenter(new THREE.Vector3())) < 0.45 * k; return near && (role === 'beard' || (Math.abs(box.max.y - h.max.y) < 0.08 * k && box.max.x - box.min.x > 0.85 * (h.max.x - h.min.x))); };
/** hair and beards: stay exactly where they were modelled, or are scaled evenly onto the head; either way they are stored in the space of the head bone */
export function makeGrowth(im: Imported, role: 'hair' | 'beard', fit: boolean, b: BodyState): CustomAsset {
  const P = im.mesh.position.slice(), N = im.mesh.normal.slice(), v = new THREE.Vector3(), s = b.bones[b.boneIndex.head_socket], inv = equipMatrix(s.bindPos, s.bindRot, { type: 'asset', socket: 'head_socket' }, 1).invert(), q = new THREE.Quaternion().setFromRotationMatrix(inv);
  if (fit) { const from = new THREE.Box3().setFromArray(P as any), to = region(b, 'head'), t = to.getCenter(new THREE.Vector3()), T = to.getSize(new THREE.Vector3()), H = T.y, size = from.getSize(new THREE.Vector3());
    // long hair spreads over the shoulders, so only the part around the skull counts: about as tall as it is wide
    if (role === 'hair') { const all = from.clone(); for (let n = 0; n < 12; n++) { const low = all.max.y - Math.max(size.x, size.z) * 0.9; from.makeEmpty(); for (let i = 0; i < P.length; i += 3) if (P[i + 1] >= low) from.expandByPoint(v.fromArray(P, i)); from.getSize(size); } }
    const a = from.getCenter(new THREE.Vector3()), k = role === 'hair' ? Math.max(T.x / Math.max(1e-4, size.x), T.z / Math.max(1e-4, size.z)) * 1.1 : (T.x * 0.8) / Math.max(1e-4, size.x);
    // hair: crown on crown; beard: upper edge under the nose, front edge just before the chin
    const y = role === 'hair' ? to.max.y + 0.02 * H - from.max.y * k : to.min.y + 0.42 * H - from.max.y * k, z = role === 'hair' ? t.z - 0.02 * H - a.z * k : to.max.z - 0.02 * H - from.max.z * k; for (let i = 0; i < P.length; i += 3) { P[i] = (P[i] - a.x) * k + t.x; P[i + 1] = P[i + 1] * k + y; P[i + 2] = P[i + 2] * k + z; } }
  for (let i = 0; i < P.length; i += 3) { v.fromArray(P, i).applyMatrix4(inv).toArray(P, i); v.fromArray(N, i).applyQuaternion(q).toArray(N, i); }
  const r = b.recipe; return { name: im.name, mode: 'rigid', role, headSize: headSize(b), position: b64(P), normal: b64(N), uv: b64(im.mesh.uv), index: b64(im.mesh.index), map: im.map, cutout: im.cutout || undefined, color: im.map ? '#ffffff' : role === 'hair' ? r.hair.color : r.beard.color, rough: im.rough, metal: im.metal };
}

/** rigid props keep their own origin (or are centred on the grip); clothing is fitted and glued to the body surface */
export function makeAsset(im: Imported, o: { mode: 'rigid' | 'skinned'; region: Region; centre: boolean; ease: number }, b: BodyState): CustomAsset {
  const P = im.mesh.position.slice(), box = new THREE.Box3().setFromArray(P as any), c = box.getCenter(new THREE.Vector3());
  if (o.mode === 'rigid') { if (o.centre) for (let i = 0; i < P.length; i += 3) { P[i] -= c.x; P[i + 1] -= c.y; P[i + 2] -= c.z; } }
  else if (o.region !== 'asis') { const t = region(b, o.region), s = t.getSize(new THREE.Vector3()), z = box.getSize(new THREE.Vector3()), tc = t.getCenter(new THREE.Vector3()), k = [0, 1, 2].map(i => (s.getComponent(i) / Math.max(1e-4, z.getComponent(i))) * (1 + o.ease * (i === 1 ? 0.3 : 1))); for (let i = 0; i < P.length; i += 3) for (let j = 0; j < 3; j++) P[i + j] = (P[i + j] - c.getComponent(j)) * k[j] + tc.getComponent(j); }
  const mesh = { ...im.mesh, position: P }, a: CustomAsset = { name: im.name, mode: o.mode, position: b64(P), normal: b64(im.mesh.normal), uv: b64(im.mesh.uv), index: b64(im.mesh.index), map: im.map, cutout: im.cutout || undefined, color: im.map ? '#ffffff' : im.color, rough: im.rough, metal: im.metal };
  return o.mode === 'skinned' ? { ...a, ...bindToBody(mesh, b) } : a;
}

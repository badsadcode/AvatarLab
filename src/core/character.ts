/** Recipe -> finished character: body, face, hair, layered clothing and equipment. */
import { Matrix3, Matrix4, Vector3 } from 'three';
import type { AnyHuman } from './base';
import { evaluateBody, type BodyState } from './body';
import { bodyParts } from './anatomy';
import { shadeLow } from './facet';
import { Fit, type WearInfo } from './fit';
import { GARMENT, garmentParams } from './wardrobe';
import { mat, shade } from './materials';
import { buildBeard, buildHair } from './hair';
import { buildFeatures, FEATURES, wholeOf } from './features';
import { buildEquipment } from './equipment';
import { assetPart } from './assets';
import type { GarmentInst, Part, Recipe } from './types';

export interface Built { body: BodyState; parts: Part[]; ms: number }
/** worn over shirts and trousers: low-poly cloth in these places is moved clear of what it covers */
const OVER = ['mid', 'chest', 'outer', 'vest', 'shoulders-cloth'];
/** inside-out dressing order; later layers measure what is already worn */
export const LAYERS = ['under', 'undertop', 'top', 'bottom', 'hands', 'feet', 'mid', 'chest', 'outer', 'vest', 'shoulders-cloth', 'forearms', 'shins', 'thighs', 'knees', 'waist', 'holster', 'apron', 'shoulders', 'neck', 'sash', 'jewel', 'rig', 'badge', 'frame', 'cloak', 'back', 'wraps', 'arm', 'wrist', 'ears', 'eyes', 'face', 'head'];
const PANTS = ['jeans', 'trousers', 'cargo', 'leggings', 'hose', 'breeches', 'shorts', 'loincloth', 'spacesuit', 'baggy', 'overalls', 'hakama', 'briefs', 'trackpants', 'zonesuit', 'hazmat', 'desertsuit', 'worktrousers', 'boilersuit', 'partihose', 'trunkhose', 'braies', 'waders', 'undersuit', 'astrosuit', 'flightsuit', 'nanosuit', 'circuitsuit', 'crewsuit'];

/** every character keeps underwear on unless real clothing already does the job */
export function dressed(r: Recipe): GarmentInst[] {
  const on = r.outfit.filter(g => !g.hidden && GARMENT[g.type]), has = (f: (t: string, slot: string) => boolean) => on.some(g => f(g.type, GARMENT[g.type].slot)), out = [...on];
  if (wholeOf(r)) return out.sort((a, b) => LAYERS.indexOf(GARMENT[a.type].slot) - LAYERS.indexOf(GARMENT[b.type].slot)); // bones, rocks and vegetables have nothing to hide
  const hide = r.skin.type === 'human' ? mat('cotton', '#4c4e52') : mat('leather', shade(r.skin.tone, 0.42)); // monsters do not shop for underwear
  if (!has(t => PANTS.includes(t))) out.push({ uid: 'auto-under', type: 'briefs', mats: [hide] });
  if (r.macro.gender < 0.75 && !has((t, s) => (s === 'top' && t !== 'ragshirt') || t === 'bra')) out.push({ uid: 'auto-bra', type: 'bra', mats: [{ ...hide }] });
  return out.sort((a, b) => LAYERS.indexOf(GARMENT[a.type].slot) - LAYERS.indexOf(GARMENT[b.type].slot));
}
/** leaves out what the given bones move: a hand, and the glove on it, where a tentacle grows instead */
function without(p: Part, gone: Set<number>) { const own = (v: number) => { let w = 0; for (let k = 0; k < 4; k++) if (gone.has(p.skinIndex[v * 4 + k])) w += p.skinWeight[v * 4 + k]; return w > 0.5; }, keep: number[] = []; for (let i = 0; i < p.index.length; i += 3) if (![0, 1, 2].some(k => own(p.index[i + k]))) keep.push(p.index[i], p.index[i + 1], p.index[i + 2]); if (keep.length < p.index.length) pickOut(p, keep); }
/** shirts end up inside such trousers. Hems and creases would come through when a leg bends, so their cloth below `y` goes, except on the arms */
const TUCKED = ['undertop', 'top'];
function tuckIn(b: BodyState, parts: Part[], y: number) {
  const arm = b.bones.map(x => /^(clavicle|upperarm|lowerarm|hand|thumb|index|middle|ring|pinky)/.test(x.name));
  for (const p of parts) { const gone = (v: number) => p.position[v * 3 + 1] < y && !arm[p.skinIndex[v * 4]], keep: number[] = []; for (let i = 0; i < p.index.length; i += 3) if (![0, 1, 2].every(k => gone(p.index[i + k]))) keep.push(p.index[i], p.index[i + 1], p.index[i + 2]); pickOut(p, keep); }
}
/** reduces a part to some of its triangles */
function pickOut(p: Part, keep: number[]) { const at = new Map<number, number>(); for (const v of keep) if (!at.has(v)) at.set(v, at.size);
    const pick = <T extends Float32Array | Uint8Array>(a: T, n: number): T => { const out = new (a.constructor as any)(at.size * n) as T; for (const [v, i] of at) for (let c = 0; c < n; c++) out[i * n + c] = a[v * n + c]; return out; };
    Object.assign(p, { position: pick(p.position, 3), normal: pick(p.normal, 3), uv: pick(p.uv, 2), skinIndex: pick(p.skinIndex, 4), skinWeight: pick(p.skinWeight, 4), index: Uint32Array.from(keep, v => at.get(v)!), ...(p.morphs ? { morphs: p.morphs.map(m => ({ ...m, position: pick(m.position, 3) })) } : {}) });
}
/** a smaller copy of the finished head, neck and all, leaning out over the left shoulder. It hangs on the neck, so the two look around on their own */
function secondHead(b: BodyState, parts: Part[], size: number): Part[] {
  const bone = (n: string) => b.boneIndex[n], head = new Set(b.bones.flatMap((x, i) => (/^(neck|head|jaw|eye|face)/.test(x.name) ? [i] : []))), neck = bone('neck_01'), at = b.bones[neck].bindPos, sh = b.bones[bone('upperarm_l')].bindPos;
  const M = new Matrix4().makeTranslation(sh.x * 0.62, at.y - 0.012 * b.height, at.z - 0.01 * b.height).multiply(new Matrix4().makeRotationZ(-0.42)).multiply(new Matrix4().makeRotationY(0.3)).multiply(new Matrix4().makeScale(0.8 * size, 0.8 * size, 0.8 * size)).multiply(new Matrix4().makeTranslation(-at.x, -at.y, -at.z)), N = new Matrix3().getNormalMatrix(M), v = new Vector3();
  return parts.filter(p => p.kind !== 'equipment').flatMap(p => { const on = (i: number) => { let w = 0; for (let k = 0; k < 4; k++) if (head.has(p.skinIndex[i * 4 + k])) w += p.skinWeight[i * 4 + k]; return w > 0.55; }, keep: number[] = []; for (let i = 0; i < p.index.length; i += 3) if (on(p.index[i]) && on(p.index[i + 1]) && on(p.index[i + 2])) keep.push(p.index[i], p.index[i + 1], p.index[i + 2]); if (!keep.length) return [];
    const q = { ...p, id: p.id + '-2', name: p.name + ' (second head)', kind: 'feature' as const, uid: 'feature-twinhead', morphs: undefined }; pickOut(q, keep); for (let i = 0; i < q.position.length; i += 3) { v.fromArray(q.position, i).applyMatrix4(M).toArray(q.position, i); v.fromArray(q.normal, i).applyMatrix3(N).normalize().toArray(q.normal, i); } for (let i = 0; i < q.skinIndex.length; i += 4) { q.skinIndex.set([neck, 0, 0, 0], i); q.skinWeight.set([1, 0, 0, 0], i); } return [q]; });
}
export function buildCharacter(h: AnyHuman, r: Recipe, o: { morphs?: boolean; noCull?: boolean } = {}): Built {
  const t0 = performance.now(), worn = dressed(r), defs = worn.map(g => GARMENT[g.type]), flat = r.style === 'chunky' || r.style === 'lowpoly';
  const body = evaluateBody(h, r, Math.max(0, ...defs.map(d => (d.sole ?? 0) * (r.macro.height / 175)))), covered = new Uint8Array(h.bodyVerts), parts: Part[] = [];
  const wear: WearInfo = { skirts: [], layers: { worn: [], clear: false, base: false }, parts, bootTop: 9, gloveTop: 9, torsoCap: defs.some(d => d.capTorso) ? 0.011 : 9, torsoMax: h.kind === 'block' ? 0.005 : 0, hipMax: h.kind === 'block' ? 0.005 : 0 };
  worn.forEach((g, i) => { const d = defs[i], p = garmentParams(g); if (d.bootTop !== undefined) wear.bootTop = Math.min(wear.bootTop, p.shaft ?? d.bootTop); if (d.gloveTop !== undefined) wear.gloveTop = Math.min(wear.gloveTop, d.gloveTop); });
  const hide = r.mesh.cullHidden && !o.noCull, slotOf = new Map(worn.map((g, i) => [g.uid, defs[i].slot]));
  const bl = h.kind === 'block' ? 0.0045 : 0; // block cloth floats a little further out
  const putOn = (g: GarmentInst, i: number) => { const d = defs[i], f = new Fit(body, { ...wear }); f.uid = g.uid; Object.assign(wear.layers!, { clear: OVER.includes(d.slot) || d.overTop !== undefined, base: d.slot === 'top' || d.slot === 'bottom' }); d.build(f, garmentParams(g), d.mats.map((m, k) => g.mats[k] ?? m[1])); f.parts.forEach(p => (p.name = p.name || d.label)); if (d.overTop !== undefined && hide) tuckIn(body, parts.filter(p => TUCKED.includes(slotOf.get(p.uid!)!)), f.yOf(d.overTop)); for (let k = parts.length; k--; ) if (!parts[k].index.length) parts.splice(k, 1); parts.push(...f.parts); for (let v = 0; v < covered.length; v++) covered[v] |= f.covered[v];
    const cap = LAYERS.indexOf(d.slot) <= 2 && wear.torsoCap < 1; if (d.torso) wear.torsoMax = Math.max(wear.torsoMax, (cap ? Math.min(d.torso, wear.torsoCap) : d.torso) + bl); if (d.hip) wear.hipMax = Math.max(wear.hipMax, d.hip + bl); };
  worn.forEach((g, i) => { if (!defs[i].overHair) putOn(g, i); });
  const head = defs.map(d => d.hair), all0 = head.includes('all'), extra = (uid: string, fn: (f: Fit) => void) => { const f = new Fit(body, { ...wear }); f.uid = uid; fn(f); parts.push(...f.parts); };
  if (!all0) extra('hair', f => buildHair(f, head.includes('top'))); worn.forEach((g, i) => { if (defs[i].overHair) putOn(g, i); }); if (!defs.some(d => d.hidesBeard)) extra('beard', f => buildBeard(f)); extra('feature', f => buildFeatures(f));
  for (const e of r.equipment) if (!e.hidden && !e.asset) extra(e.uid, f => buildEquipment(f, e));
  const own = wholeOf(r), B = own && !FEATURES[own.type].whole!.keep ? [] : bodyParts(body, hide ? covered : null, !!o.morphs).filter(p => !(hide && p.kind !== 'body' && worn.some((g, i) => { const c = defs[i].hidesFace; return typeof c === 'function' ? c(garmentParams(g)) : c; }))); // behind a closed visor a long nose would only come through
  if (own) { const keep = FEATURES[own.type].whole!.keep; if (keep) { const rest = new Set(body.bones.flatMap((b, i) => (keep.test(b.name) ? [] : [i]))); B.forEach(p => without(p, rest)); B.push(...B.splice(0).filter(p => p.index.length)); } for (const p of parts) if (p.kind === 'garment') p.material = { ...p.material, doubleSided: true }; /* sleeves without an arm that fills them show their inside */ }
  if (body.gone) { B.forEach(p => without(p, body.gone!)); B.push(...B.splice(0).filter(p => p.index.length)); for (let k = parts.length; k--; ) if (!['feature', 'equipment', 'body'].includes(parts[k].kind)) { without(parts[k], body.gone); if (!parts[k].index.length) parts.splice(k, 1); } }
  if (r.features.some(x => x.type === 'twinhead')) parts.push(...secondHead(body, [...B, ...parts], r.features.find(x => x.type === 'twinhead')!.size));
  const all = [...B, ...(flat ? parts.map(p => (p.material.alpha ? p : shadeLow(p, r.mesh.smooth, 16, 55))) : parts)];
  for (const e of r.equipment) if (!e.hidden && e.asset && r.assets[e.asset] && !(r.assets[e.asset].role === 'hair' ? all0 : r.assets[e.asset].role && defs.some(d => d.hidesBeard))) all.push(assetPart(body, e, r.assets[e.asset]));
  return { body, parts: all, ms: performance.now() - t0 };
}

/** Point and find: which sliders shape the spot somebody points at. Pure lookup, so it can be tested without a viewport. */
import type { BodyState } from '../core/body';
import { EQUIP } from '../core/equipment';
import { SLIDER_BY_ID, usable } from '../core/sliders';
import type { MatInst, Part, Recipe } from '../core/types';
import { GARMENT } from '../core/wardrobe';
import type { Tab } from './store';

/** one place in the interface: a section of a panel, or of the item inspector when `uid` is set; `ids` are the sliders to point out */
export interface Spot { label: string; tab?: Tab; uid?: string; section: string; ids?: string[] }
export interface Found { label: string; spots: Spot[] }
/** what the pointer hit: the mesh, the place on it in the bind pose, and the bone that moves that place most */
export interface Hit { part: Part; at: { x: number; y: number; z: number }; bone: string }

const shape = (section: string, label: string, ...ids: string[]): Spot => ({ tab: 'body', section, label, ids });
const face = (section: string, label = 'Shape', ...ids: string[]): Spot => ({ tab: 'face', section, label, ids });
const SKIN: Spot = { tab: 'skin', section: 'Skin', label: 'Skin' }, EYE_COLOUR: Spot = { tab: 'skin', section: 'Eyes', label: 'Colour' }, BROW_HAIR: Spot = { tab: 'hair', section: 'Eyebrows', label: 'Hair' };
const HAIR: Found = { label: 'Hair', spots: [{ tab: 'hair', section: 'Hairstyle', label: 'Style' }, { tab: 'hair', section: 'Colour & shape', label: 'Colour & shape' }] }, BEARD: Found = { label: 'Facial hair', spots: [{ tab: 'hair', section: 'Facial hair', label: 'Style & colour' }] };

const BODY: Record<string, Found> = {
  neck: { label: 'Neck', spots: [shape('Proportions', 'Proportions', 'neckLen', 'neckThick'), shape('Neck', 'Details', 'neckC', 'neckH', 'neckD'), SKIN] },
  shoulder: { label: 'Shoulder', spots: [shape('Proportions', 'Proportions', 'shoulderW'), shape('Torso', 'Span', 'shoulders'), shape('Limbs', 'Muscle', 'deltM'), SKIN] },
  chest: { label: 'Chest', spots: [shape('Proportions', 'Proportions', 'chestW', 'chestD'), shape('Build', 'Chest size', 'mchest'), shape('Torso', 'Muscle', 'pecs'), SKIN] },
  back: { label: 'Back', spots: [shape('Torso', 'Muscle', 'lats', 'vshape'), shape('Proportions', 'Proportions', 'chestW', 'chestD', 'torsoLen'), shape('Posture', 'Posture', 'phunch'), SKIN] },
  waist: { label: 'Waist and belly', spots: [shape('Torso', 'Waist & belly', 'waist', 'belly', 'tone'), shape('Proportions', 'Proportions', 'waistW', 'torsoLen'), SKIN] },
  hips: { label: 'Hips', spots: [shape('Torso', 'Hips & glutes', 'hips', 'glutes'), shape('Proportions', 'Proportions', 'hipW'), SKIN] },
  upperarm: { label: 'Upper arm', spots: [shape('Proportions', 'Proportions', 'armThick', 'armLen'), shape('Limbs', 'Muscle & fat', 'uarmM', 'uarmF'), SKIN] },
  forearm: { label: 'Forearm', spots: [shape('Proportions', 'Proportions', 'foreThick', 'armLen'), shape('Limbs', 'Muscle', 'larmM'), SKIN] },
  hand: { label: 'Hand', spots: [shape('Hands', 'Fingers & wrist', 'fingLen', 'fingDia', 'fingDist', 'wrist'), shape('Proportions', 'Hand size', 'handSize'), SKIN] },
  thigh: { label: 'Thigh', spots: [shape('Proportions', 'Proportions', 'thighThick', 'legLen'), shape('Limbs', 'Muscle & fat', 'ulegM', 'ulegF'), SKIN] },
  calf: { label: 'Lower leg', spots: [shape('Proportions', 'Proportions', 'calfThick', 'legLen'), shape('Limbs', 'Muscle', 'llegM'), SKIN] },
  foot: { label: 'Foot', spots: [shape('Feet', 'Length & width', 'footL', 'footW', 'ankle'), shape('Proportions', 'Foot size', 'footSize'), SKIN] },
};
/** the anatomical head has a section for every feature */
const FACE: Record<string, Found> = {
  eyes: { label: 'Eyes', spots: [face('Eyes'), EYE_COLOUR] }, brows: { label: 'Brow', spots: [face('Brow'), BROW_HAIR, SKIN] }, forehead: { label: 'Forehead', spots: [face('Forehead'), SKIN] }, nose: { label: 'Nose', spots: [face('Nose'), SKIN] },
  mouth: { label: 'Mouth', spots: [face('Mouth'), { tab: 'skin', section: 'Complexion', label: 'Lip colour', ids: ['slips'] }, { tab: 'face', section: 'Expression', label: 'Expression' }] }, jaw: { label: 'Chin and jaw', spots: [face('Chin & jaw'), BEARD.spots[0], SKIN] }, cheeks: { label: 'Cheek', spots: [face('Cheeks'), SKIN] }, ears: { label: 'Ear', spots: [face('Ears'), SKIN] }, skull: { label: 'Head', spots: [face('Head shape'), shape('Proportions', 'Head size', 'headSize'), HAIR.spots[0], SKIN] },
};
/** the chunky head: ready-made features to choose from, plus sliders for where they sit */
const kit = (label: string, section: string, ids: string[], ...more: Spot[]): Found => ({ label, spots: [face(section, 'Choose'), face('Features', 'Size & place', ...ids), ...more] }), block = (label: string, ids: string[], ...more: Spot[]): Found => ({ label, spots: [face('Head', 'Shape', ...ids), ...more, SKIN] });
const BLOCK: Record<string, Found> = {
  eyes: kit('Eyes', 'Eyes', ['b_eyeX', 'b_eyeY', 'b_eyeS'], EYE_COLOUR), nose: kit('Nose', 'Nose', ['b_noseY', 'b_noseS', 'b_noseW']), ears: kit('Ear', 'Ears', ['b_earS', 'b_earY']), brows: kit('Brow', 'Brows', ['b_browY'], BROW_HAIR), mouth: kit('Mouth', 'Mouth', ['b_mouthW'], BEARD.spots[0]),
  forehead: block('Forehead', ['b_slope', 'b_brow', 'b_crown']), jaw: block('Chin and jaw', ['b_jaw', 'b_chin', 'b_under'], BEARD.spots[0]), cheeks: block('Side of the face', ['b_headW', 'b_bevel']), skull: block('Head', ['b_headW', 'b_headH', 'b_headD', 'b_crown'], shape('Proportions', 'Head size', 'headSize'), HAIR.spots[0]),
};

/** face feature at a point of the bind pose, measured in eye distances so it follows every head shape */
export function faceRegion(at: Hit['at'], b: BodyState, chunky: boolean): keyof typeof FACE {
  const e = b.bones[b.boneIndex.eye_l].bindPos, d = e.x * 2, x = Math.abs(at.x) / d, y = (at.y - e.y) / d, z = (at.z - e.z) / d;
  if (chunky) { if (z < -0.35) return x > 0.95 && Math.abs(y) < 0.35 && z < -0.75 && z > -1.5 ? 'ears' : 'skull'; if (y > 0.95) return 'skull'; if (y > 0.4) return 'forehead'; if (y < -0.62) return 'jaw'; if (y < -0.36 && x < 0.45) return 'mouth'; if (Math.abs(y) <= 0.25 && x > 0.25 && x < 0.75) return 'eyes'; return x < 0.25 ? 'nose' : 'cheeks'; }
  if (z < -0.75) { if (x > 1.12 && z > -2.1 && y > -1 && y < 0.75) return 'ears'; return y < -0.75 && z > -1.7 ? 'jaw' : 'skull'; }
  if (y > 1.35) return 'skull'; if (y > 0.62) return 'forehead'; if (y > 0.24) return 'brows'; if (x < 0.32 && y > -0.88) return 'nose'; if (Math.abs(y) <= 0.24 && x < 0.95) return 'eyes'; if (y < -1.38) return 'jaw'; if (y < -0.82) return x < 0.52 ? 'mouth' : 'jaw'; return 'cheeks';
}
function region(h: Hit, r: Recipe, b: BodyState): Found {
  const n = h.bone.replace(/_[lr]$/, ''), chunky = r.style === 'chunky'; if (/^(head|jaw|eye)/.test(n)) return (chunky ? BLOCK : FACE)[faceRegion(h.at, b, chunky)];
  if (/^neck/.test(n)) return BODY.neck; if (/^clavicle/.test(n)) return BODY.shoulder; if (/^lowerarm/.test(n)) return BODY.forearm; if (/^thigh/.test(n)) return BODY.thigh; if (/^calf/.test(n)) return BODY.calf; if (/^(foot|ball)/.test(n)) return BODY.foot; if (/^pelvis/.test(n)) return BODY.hips; if (n === 'spine_01') return BODY.waist;
  if (/^upperarm/.test(n)) { const J = (k: string) => b.bones[b.boneIndex[k + h.bone.slice(-2)]].bindPos, a = J('upperarm'), t = J('lowerarm').clone().sub(a); return t.dot({ x: h.at.x - a.x, y: h.at.y - a.y, z: h.at.z - a.z } as typeof t) / t.lengthSq() < 0.25 ? BODY.shoulder : BODY.upperarm; }
  if (/^spine/.test(n)) { const s = b.bones[b.boneIndex[h.bone]].bindPos; return h.at.z < s.z ? BODY.back : BODY.chest; } return BODY.hand;
}
/** leave out places that have nothing for this art style */
const live = (f: Found, r: Recipe): Found => ({ label: f.label, spots: f.spots.flatMap(s => { if (r.style === 'chunky' && (s.section === 'Complexion' || s.section === 'Expression')) return []; const ids = s.ids?.filter(i => !SLIDER_BY_ID[i] || usable(SLIDER_BY_ID[i], r.style)); return s.ids?.length && !ids!.length ? [] : [{ ...s, ids }]; }) });

export function find(h: Hit, r: Recipe, b: BodyState): Found | null {
  const p = h.part, u = p.uid, chunky = r.style === 'chunky', head = chunky ? BLOCK : FACE;
  const worn = u ? r.outfit.find(x => x.uid === u) : undefined, held = u ? r.equipment.find(x => x.uid === u) : undefined;
  if (worn) { const d = GARMENT[worn.type], k = d.mats.findIndex(([, m]: [string, MatInst], i) => (worn.mats[i] ?? m) === p.material.mat), under = live(region(h, r, b), r); return { label: d.label, spots: [{ uid: u, section: d.mats[k]?.[0] ?? 'Shape', label: d.mats[k]?.[0] ?? 'Settings' }, ...(d.params?.length ? [{ uid: u, section: 'Shape', label: 'Shape' }] : []), { ...under.spots[0], label: under.label + ' underneath' }] }; }
  if (held) { const name = p.name.split(': ')[1], own = EQUIP[held.type]?.mats.some(m => m[0] === name); return { label: (held.asset ? r.assets[held.asset]?.name : EQUIP[held.type]?.label) ?? 'Item', spots: [...(own ? [{ uid: u, section: name, label: name }] : []), { uid: u, section: 'Attachment', label: 'Position & size' }] }; }
  if (u?.startsWith('feature-')) return { label: p.name, spots: [{ tab: 'face', section: 'Creature features', label: 'Creature features' }] };
  if (u === 'hair') return HAIR; if (u === 'beard') return BEARD; if (p.kind === 'eyes' || p.kind === 'lashes') return live(head.eyes, r); if (p.kind === 'mouth') return live(head.mouth, r);
  const made = /^ear/.test(p.id) ? 'ears' : /^nos/.test(p.id) ? 'nose' : /^(lip|tusk|teeth|fang|tongue)/.test(p.id) ? 'mouth' : /^(eyes|brows|mouth)/.exec(p.id)?.[1]; if (made) return live(head[made], r); // the chunky face is put together from separate pieces
  if (p.kind === 'body' || u?.startsWith('auto-')) return live(region(h, r, b), r); return p.kind === 'hair' ? HAIR : null;
}

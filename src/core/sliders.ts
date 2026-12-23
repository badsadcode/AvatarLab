/** Declarative list of every anatomical slider. `t` = [target for negative, target for positive]; "?-" expands to l- and r-. */
import type { StyleId } from './types';
export interface SliderDef { id: string; label: string; group: string; sub: string; t?: [string, string]; k?: number; prop?: boolean; min?: number; max?: number }
const S: SliderDef[] = [];
const add = (group: string, sub: string, rows: [string, string, string, string, number?][]) =>
  rows.forEach(([id, label, a, b, k]) => S.push({ id, label, group, sub, t: [a, b], k }));
const di = (s: string): [string, string] => [s + '-decr', s + '-incr'];
const addDI = (group: string, sub: string, rows: [string, string, string, number?][]) =>
  rows.forEach(([id, label, s, k]) => S.push({ id, label, group, sub, t: di(s), k }));
const prop = (sub: string, rows: [string, string, number?, number?][]) => rows.forEach(([id, label, min = -1, max = 1]) => S.push({ id, label, group: 'body', sub, prop: true, min, max }));

prop('Proportions', [['headSize', 'Head size'], ['neckLen', 'Neck length'], ['neckThick', 'Neck thickness'], ['shoulderW', 'Shoulder width'], ['chestW', 'Ribcage width'], ['chestD', 'Ribcage depth'], ['torsoLen', 'Torso length'], ['waistW', 'Waist size'], ['hipW', 'Hip width'], ['armLen', 'Arm length'], ['armThick', 'Upper arm bulk'], ['foreThick', 'Forearm bulk'], ['handSize', 'Hand size'], ['legLen', 'Leg length'], ['thighThick', 'Thigh bulk'], ['calfThick', 'Calf bulk'], ['footSize', 'Foot size'], ['asymArm', 'Arm asymmetry']]);
addDI('body', 'Torso', [['shoulders', 'Shoulder span', 'measure-shoulder-dist'], ['pecs', 'Pectorals', 'torso-muscle-pectoral'], ['lats', 'Back muscles', 'torso-muscle-dorsi'], ['vshape', 'V-taper', 'torso-vshape'], ['waist', 'Waist', 'measure-waist-circ'], ['belly', 'Belly', 'stomach-pregnant'], ['tone', 'Abdominal tone', 'stomach-tone'], ['hips', 'Hips', 'hip-scale-horiz'], ['glutes', 'Glutes', 'buttocks-volume'], ['torsoDepth', 'Torso depth', 'torso-scale-depth']]);
addDI('body', 'Limbs', [['uarmM', 'Upper arm muscle', '?-upperarm-muscle'], ['deltM', 'Deltoids', '?-upperarm-shoulder-muscle'], ['uarmF', 'Upper arm fat', '?-upperarm-fat'], ['larmM', 'Forearm muscle', '?-lowerarm-muscle'], ['ulegM', 'Thigh muscle', '?-upperleg-muscle'], ['ulegF', 'Thigh fat', '?-upperleg-fat'], ['llegM', 'Calf muscle', '?-lowerleg-muscle'], ['valgus', 'Knee alignment', '?-leg-valgus']]);
addDI('body', 'Neck', [['neckC', 'Neck girth', 'measure-neck-circ'], ['neckH', 'Neck height', 'measure-neck-height'], ['neckD', 'Double chin', 'neck-double']]);
addDI('body', 'Hands', [['fingLen', 'Finger length', '?-hand-fingers-length'], ['fingDia', 'Finger thickness', '?-hand-fingers-diameter'], ['fingDist', 'Finger spread', '?-hand-fingers-distance'], ['wrist', 'Wrist size', 'measure-wrist-circ']]);
addDI('body', 'Feet', [['footL', 'Foot length', '?-foot-scale-depth'], ['footW', 'Foot width', '?-foot-scale-horiz'], ['ankle', 'Ankle size', 'measure-ankle-circ']]);

add('face', 'Head shape', [['hOval', 'Oval', '', 'head-oval'], ['hRound', 'Round', '', 'head-round'], ['hSquare', 'Square', '', 'head-square'], ['hRect', 'Rectangular', '', 'head-rectangular'], ['hTri', 'Triangular', '', 'head-triangular'], ['hInv', 'Heart', '', 'head-invertedtriangular'], ['hDia', 'Diamond', '', 'head-diamond']]);
addDI('face', 'Head shape', [['hW', 'Width', 'head-scale-horiz'], ['hH', 'Height', 'head-scale-vert'], ['hD', 'Depth', 'head-scale-depth'], ['hBack', 'Back of skull', 'head-back-scale-depth'], ['hFat', 'Facial fat', 'head-fat'], ['hAge', 'Facial ageing', 'head-age']]);
add('face', 'Head shape', [['hAngle', 'Face angle', 'head-angle-in', 'head-angle-out']]);
addDI('face', 'Forehead', [['fhH', 'Forehead height', 'forehead-scale-vert'], ['fhT', 'Temples', 'forehead-temple'], ['fhN', 'Forehead bulge', 'forehead-nubian']]);
add('face', 'Forehead', [['fhP', 'Forehead slope', 'forehead-trans-backward', 'forehead-trans-forward']]);
add('face', 'Brow', [['brP', 'Brow ridge', 'eyebrows-trans-backward', 'eyebrows-trans-forward'], ['brY', 'Brow height', 'eyebrows-trans-down', 'eyebrows-trans-up'], ['brA', 'Brow angle', 'eyebrows-angle-down', 'eyebrows-angle-up']]);
addDI('face', 'Eyes', [['eyS', 'Eye size', '?-eye-scale'], ['eyBag', 'Eye bags', '?-eye-bag'], ['eyH1', 'Inner openness', '?-eye-height1'], ['eyH2', 'Openness', '?-eye-height2'], ['eyH3', 'Outer openness', '?-eye-height3']]);
add('face', 'Eyes', [['eyX', 'Eye spacing', '?-eye-trans-in', '?-eye-trans-out'], ['eyY', 'Eye height', '?-eye-trans-down', '?-eye-trans-up'], ['eyC1', 'Inner corner', '?-eye-corner1-down', '?-eye-corner1-up'], ['eyC2', 'Outer corner', '?-eye-corner2-down', '?-eye-corner2-up'], ['eyFold', 'Eyelid fold', '?-eye-eyefold-down', '?-eye-eyefold-up'], ['eyEpi', 'Epicanthus', '?-eye-epicanthus-out', '?-eye-epicanthus-in'], ['eyDeep', 'Eye depth', '?-eye-push1-in', '?-eye-push1-out']]);
addDI('face', 'Nose', [['nV', 'Nose size', 'nose-volume'], ['nL', 'Length', 'nose-scale-vert'], ['nW', 'Width', 'nose-scale-horiz'], ['nD', 'Projection', 'nose-scale-depth'], ['nHump', 'Bridge hump', 'nose-hump'], ['nFlare', 'Nostril flare', 'nose-flaring'], ['nTipW', 'Tip width', 'nose-point-width'], ['nW1', 'Bridge width', 'nose-width1'], ['nNos', 'Nostril width', 'nose-nostrils-width'], ['nGreek', 'Nasion depth', 'nose-greek']]);
add('face', 'Nose', [['nCurve', 'Curve', 'nose-curve-concave', 'nose-curve-convex'], ['nTip', 'Tip height', 'nose-point-down', 'nose-point-up'], ['nBase', 'Base height', 'nose-base-down', 'nose-base-up'], ['nY', 'Position', 'nose-trans-down', 'nose-trans-up'], ['nComp', 'Flatten', 'nose-compression-uncompress', 'nose-compression-compress']]);
addDI('face', 'Mouth', [['mW', 'Mouth width', 'mouth-scale-horiz'], ['mH', 'Mouth height', 'mouth-scale-vert'], ['mUp', 'Upper lip volume', 'mouth-upperlip-volume'], ['mLo', 'Lower lip volume', 'mouth-lowerlip-volume'], ['mUpH', 'Upper lip height', 'mouth-upperlip-height'], ['mLoH', 'Lower lip height', 'mouth-lowerlip-height'], ['mCup', "Cupid's bow", 'mouth-cupidsbow'], ['mPhil', 'Philtrum', 'mouth-philtrum-volume']]);
add('face', 'Mouth', [['mAng', 'Mouth corners', 'mouth-angles-down', 'mouth-angles-up'], ['mY', 'Mouth height pos.', 'mouth-trans-down', 'mouth-trans-up'], ['mZ', 'Mouth projection', 'mouth-trans-backward', 'mouth-trans-forward'], ['mLines', 'Laugh lines', 'mouth-laugh-lines-out', 'mouth-laugh-lines-in']]);
addDI('face', 'Chin & jaw', [['cW', 'Chin width', 'chin-width'], ['cH', 'Chin height', 'chin-height'], ['cP', 'Chin projection', 'chin-prominent'], ['cProg', 'Underbite', 'chin-prognathism'], ['cCleft', 'Chin cleft', 'chin-cleft'], ['cBones', 'Jaw bones', 'chin-bones'], ['cDrop', 'Jaw drop', 'chin-jaw-drop']]);
addDI('face', 'Cheeks', [['ckB', 'Cheekbones', '?-cheek-bones'], ['ckV', 'Cheek volume', '?-cheek-volume'], ['ckI', 'Inner cheek', '?-cheek-inner']]);
addDI('face', 'Ears', [['eaS', 'Ear size', '?-ear-scale'], ['eaV', 'Ear height', '?-ear-scale-vert'], ['eaD', 'Ear depth', '?-ear-scale-depth'], ['eaL', 'Ear lobe', '?-ear-lobe'], ['eaW', 'Protrusion', '?-ear-wing'], ['eaF', 'Ear flap', '?-ear-flap']]);
add('face', 'Ears', [['eaP', 'Pointed', '?-ear-shape-round', '?-ear-shape-pointed'], ['eaR', 'Rotation', '?-ear-rot-backward', '?-ear-rot-forward']]);
S.push({ id: 'earPoint', label: 'Fantasy ear length', group: 'face', sub: 'Ears', prop: true, min: 0, max: 1 }, { id: 'earOut', label: 'Fantasy ear sweep', group: 'face', sub: 'Ears', prop: true, min: 0, max: 1 }, { id: 'snout', label: 'Muzzle', group: 'face', sub: 'Mouth', prop: true, min: 0, max: 1 }, { id: 'eyeBig', label: 'Oversized eyes', group: 'face', sub: 'Eyes', prop: true, min: 0, max: 1 }, { id: 'cranium', label: 'Cranium swell', group: 'face', sub: 'Head shape', prop: true, min: 0, max: 1 });

/** sliders that only shape the chunky block head */
const block = (sub: string, rows: [string, string][]) => rows.forEach(([id, label]) => S.push({ id, label, group: 'block', sub }));
block('Head', [['b_headW', 'Width'], ['b_headH', 'Height'], ['b_headD', 'Depth'], ['b_crown', 'Crown width'], ['b_bevel', 'Edge rounding'], ['b_slope', 'Forehead slope'], ['b_brow', 'Brow ridge'], ['b_jaw', 'Jaw width'], ['b_chin', 'Chin'], ['b_under', 'Underbite']]);
block('Features', [['b_eyeX', 'Eye spacing'], ['b_eyeY', 'Eye height'], ['b_eyeS', 'Eye size'], ['b_noseY', 'Nose height'], ['b_noseS', 'Nose size'], ['b_noseW', 'Nose width'], ['b_earS', 'Ear size'], ['b_earY', 'Ear height'], ['b_browY', 'Brow height'], ['b_mouthW', 'Mouth width']]);

export const SLIDERS = S;
/** sliders that do nothing on the chunky base are left out rather than shown dead */
const NOT_CHUNKY = new Set(['tone', 'torsoDepth', 'valgus', 'neckH', 'neckD', 'fingDist', 'wrist', 'ankle']);
export const usable = (s: SliderDef, st: StyleId) => (st === 'chunky' ? s.group === 'block' || (s.group === 'body' && !NOT_CHUNKY.has(s.id)) : s.group !== 'block');
export const SLIDER_BY_ID: Record<string, SliderDef> = Object.fromEntries(S.map(s => [s.id, s]));

/** Facial expression units, exported as blend shapes. */
export const EXPRESSIONS: { id: string; label: string; parts: [string, number][] }[] = [
  { id: 'blink_L', label: 'Blink left', parts: [['expr-eye-left-closure', 1]] },
  { id: 'blink_R', label: 'Blink right', parts: [['expr-eye-right-closure', 1]] },
  { id: 'eyesWide', label: 'Eyes wide', parts: [['expr-eye-left-opened-up', 1], ['expr-eye-right-opened-up', 1]] },
  { id: 'squint', label: 'Squint', parts: [['expr-eye-left-slit', 1], ['expr-eye-right-slit', 1]] },
  { id: 'browsUp', label: 'Brows up', parts: [['expr-eyebrows-left-up', 1], ['expr-eyebrows-right-up', 1]] },
  { id: 'browsDown', label: 'Brows down', parts: [['expr-eyebrows-left-down', 1], ['expr-eyebrows-right-down', 1]] },
  { id: 'browsSad', label: 'Brows worried', parts: [['expr-eyebrows-left-inner-up', 1], ['expr-eyebrows-right-inner-up', 1]] },
  { id: 'smile', label: 'Smile', parts: [['expr-mouth-corner-puller', 1]] },
  { id: 'frown', label: 'Frown', parts: [['expr-mouth-depression', 1]] },
  { id: 'mouthOpen', label: 'Mouth open', parts: [['expr-mouth-open', 1]] },
  { id: 'pucker', label: 'Pucker', parts: [['expr-mouth-pursing', 1]] },
  { id: 'snarl', label: 'Snarl', parts: [['expr-mouth-elevation', 1], ['expr-nose-left-elevation', 1], ['expr-nose-right-elevation', 1]] },
  { id: 'stretch', label: 'Grimace', parts: [['expr-mouth-retraction', 1]] },
];

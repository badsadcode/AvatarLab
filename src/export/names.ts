/** Bone naming conventions. The internal skeleton uses Unreal mannequin names; the others are renames of the same hierarchy. */
export type BoneNaming = 'unreal' | 'unity' | 'godot' | 'mixamo';
export const NAMINGS: Record<BoneNaming, string> = { unreal: 'Unreal mannequin', unity: 'Unity humanoid', godot: 'Godot humanoid profile', mixamo: 'Mixamo' };
const SPINE: Record<BoneNaming, Record<string, string>> = {
  unreal: {},
  unity: { pelvis: 'Hips', spine_01: 'Spine', spine_02: 'Chest', spine_03: 'UpperChest', neck_01: 'Neck', head: 'Head', jaw: 'Jaw' },
  godot: { root: 'Root', pelvis: 'Hips', spine_01: 'Spine', spine_02: 'Chest', spine_03: 'UpperChest', neck_01: 'Neck', head: 'Head', jaw: 'Jaw' },
  mixamo: { pelvis: 'Hips', spine_01: 'Spine', spine_02: 'Spine1', spine_03: 'Spine2', neck_01: 'Neck', head: 'Head', jaw: 'Jaw' },
};
const LIMB: Record<BoneNaming, Record<string, string>> = {
  unreal: {},
  unity: { eye: 'Eye', clavicle: 'Shoulder', upperarm: 'UpperArm', lowerarm: 'LowerArm', hand: 'Hand', thigh: 'UpperLeg', calf: 'LowerLeg', foot: 'Foot', ball: 'Toes' },
  godot: { eye: 'Eye', clavicle: 'Shoulder', upperarm: 'UpperArm', lowerarm: 'LowerArm', hand: 'Hand', thigh: 'UpperLeg', calf: 'LowerLeg', foot: 'Foot', ball: 'Toes' },
  mixamo: { eye: 'Eye', clavicle: 'Shoulder', upperarm: 'Arm', lowerarm: 'ForeArm', hand: 'Hand', thigh: 'UpLeg', calf: 'Leg', foot: 'Foot', ball: 'ToeBase' },
};
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
export function boneName(n: string, to: BoneNaming): string {
  if (to === 'unreal' || n.endsWith('_socket')) return n;
  const pre = to === 'mixamo' ? 'mixamorig:' : '', mid = SPINE[to][n]; if (mid) return pre + mid;
  const f = /^(index|middle|ring|pinky|thumb)_0([123])_([lr])$/.exec(n);
  if (f) {
    const side = f[3] === 'l' ? 'Left' : 'Right', k = +f[2] - 1;
    if (to === 'mixamo') return `${pre}${side}Hand${cap(f[1])}${k + 1}`;
    const seg = to === 'godot' && f[1] === 'thumb' ? ['Metacarpal', 'Proximal', 'Distal'] : ['Proximal', 'Intermediate', 'Distal'];
    return side + (f[1] === 'pinky' ? 'Little' : cap(f[1])) + seg[k];
  }
  const l = /^(\w+)_([lr])$/.exec(n); if (l && LIMB[to][l[1]]) return pre + (l[2] === 'l' ? 'Left' : 'Right') + LIMB[to][l[1]];
  return n;
}
/** file and node names that survive every engine and file system */
export const safe = (s: string) => s.normalize('NFKD').replace(/[^\w]+/g, '_').replace(/^_+|_+$/g, '') || 'Unnamed';

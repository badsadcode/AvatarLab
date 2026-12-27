/** Everything that defines a character. A Recipe is plain JSON: it is the save format, the undo unit and the preset format. */
export type StyleId = 'chunky' | 'realistic' | 'stylized' | 'lowpoly';

export interface MatInst {
  type: string;            // key into MATERIALS
  color: string;
  color2?: string;
  rough?: number;          // 0..1 override
  metal?: number;          // 0..1 override
  scale?: number;          // pattern scale multiplier
  wear?: number;           // 0..1 dirt / scratches / fading
  bump?: number;           // normal strength multiplier
  emissive?: number;
  map?: string;            // data URL, imported albedo
  normalMap?: string;      // data URL, imported normal map
}
export interface GarmentInst { uid: string; type: string; params?: Record<string, number>; mats: MatInst[]; hidden?: boolean }
export interface EquipInst {
  uid: string; type: string; socket: string; mats: MatInst[]; hidden?: boolean;
  scale?: number; offset?: [number, number, number]; rot?: [number, number, number]; asset?: string; // asset: key into Recipe.assets
}
export interface CustomAsset {
  name: string; mode: 'rigid' | 'skinned';
  position: string; normal: string; uv: string; index: string;      // base64 typed arrays
  map?: string; color: string; rough: number; metal: number;
  /** the texture's transparency cuts the shape out (hair strands) */ cutout?: boolean;
  /** replaces the built-in hair or beard; sits on the head and grows with it */ role?: 'hair' | 'beard'; headSize?: number;
  bindId?: string; bindWeight?: string; bindDelta?: string;          // body binding for skinned clothing
}
export interface FeatureInst { type: string; size: number; color: string }

export interface Recipe {
  version: 1;
  name: string;
  seed: number;
  archetype: string;
  style: StyleId;
  macro: { gender: number; age: number; height: number; weight: number; muscle: number; proportion: number; chest: number; african: number; asian: number; european: number };
  morph: Record<string, number>;
  prop: Record<string, number>;
  expression: Record<string, number>;
  posture: { hunch: number; swagger: number; stance: number; armSpread: number };
  skin: {
    tone: string; accent: string; type: string;    // type: human | green | rotten | scales | smooth | bark
    rough: number; detail: number; freckles: number; wrinkles: number; blush: number; stubble: number;
    dirt: number; blood: number; veins: number; pattern: number; scars: number; paint: string; paintColor: string; lips: number;
  };
  eyes: { color: string; sclera: string; pupil: 'round' | 'slit' | 'none'; glow: number };
  hair: { style: string; color: string; color2: string; length: number; volume: number; density: number };
  beard: { style: string; color: string; length: number };
  brows: { thickness: number; color: string };
  /** designs used by the chunky base */
  face: { eyes: string; nose: string; ears: string; brows: string; mouth: string };
  features: FeatureInst[];
  outfit: GarmentInst[];
  equipment: EquipInst[];
  assets: Record<string, CustomAsset>;
  /** paint, wear and stickers on top of the materials, lowest first; see paint.ts */ paint?: import('./paint').PaintLayer[];
  bindPose: 'A' | 'T';
  mesh: { detail: number; cullHidden: boolean; textureSize: number; /** smooth normals on the chunky and faceted styles */ smooth?: boolean };
}

export type PartKind = 'body' | 'eyes' | 'mouth' | 'lashes' | 'hair' | 'feature' | 'garment' | 'equipment';
/** A renderable, exportable, skinned mesh. */
export interface Part {
  id: string; name: string; kind: PartKind;
  position: Float32Array; normal: Float32Array; uv: Float32Array; index: Uint32Array;
  skinIndex: Uint8Array; skinWeight: Float32Array;
  material: PartMaterial;
  morphs?: { name: string; position: Float32Array }[];
  socket?: string;         // rigid equipment: bone everything is bound to
  uid?: string;            // owning GarmentInst / EquipInst
  flat?: boolean;
}
export interface PartMaterial { kind: 'surface' | 'skin' | 'eye' | 'hair' | 'lash' | 'teeth' | 'glass'; name: string; mat?: MatInst; doubleSided?: boolean; alpha?: boolean }

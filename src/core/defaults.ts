import type { Recipe } from './types';
export function baseRecipe(): Recipe {
  return { version: 1, name: 'New character', seed: 1, archetype: 'civilian', style: 'chunky',
    macro: { gender: 1, age: 30, height: 178, weight: 0.5, muscle: 0.55, proportion: 0.65, chest: 0.5, african: 0.2, asian: 0.2, european: 0.6 },
    morph: {}, prop: {}, expression: {}, posture: { hunch: 0, swagger: 0, stance: 0, armSpread: 0 },
    skin: { tone: '#c48d6d', accent: '#8a4a3a', type: 'human', rough: 0.52, detail: 1, freckles: 0, wrinkles: 0.1, blush: 0.4, stubble: 0, dirt: 0, blood: 0, veins: 0, pattern: 0, scars: 0, paint: 'none', paintColor: '#223a5c', lips: 0.45 },
    eyes: { color: '#5a3d22', sclera: '#e9e4de', pupil: 'round', glow: 0 },
    hair: { style: 'short', color: '#2c1c12', color2: '#4a3020', length: 0.5, volume: 0.5, density: 0.7 },
    beard: { style: 'none', color: '#2c1c12', length: 0.4 }, brows: { thickness: 1, color: '#2a1b12' },
    face: { eyes: 'square', nose: 'box', ears: 'block', brows: 'none', mouth: 'none' }, features: [], outfit: [], equipment: [], assets: {}, bindPose: 'A', mesh: { detail: 1, cullHidden: true, textureSize: 2048, smooth: false } };
}

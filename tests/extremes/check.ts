/** Every garment and item on a very small, heavy body and a very tall, thin one. Split over files, because vitest runs files side by side. */
import { expect, it } from 'vitest';
import { generate } from '../../src/core/archetypes';
import { EQUIPMENT } from '../../src/core/equipment';
import { GARMENTS } from '../../src/core/wardrobe';
import { bad } from '../util';

export const extremes = (label: string, height: number, weight: number, part: 0 | 1) => it(`every garment and item builds on a ${label} body, half ${part + 1}`, () => { GARMENTS.forEach((g, i) => { if (i % 2 !== part) return; const r = generate('civilian', 4, { bare: true }); r.macro.height = height; r.macro.weight = weight; r.outfit = [{ uid: 'x', type: g.id, mats: [] }]; r.equipment = [{ uid: 'e', type: EQUIPMENT[i % EQUIPMENT.length].id, socket: 'hand_r_socket', mats: [] }]; expect(bad(r), g.id).toEqual([]); }); });

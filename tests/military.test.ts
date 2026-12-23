import { expect, it } from 'vitest';
import { ARCHETYPES, cardSeed, generate } from '../src/core/archetypes';
import { GARMENT } from '../src/core/wardrobe';
import { MATERIALS } from '../src/core/materials';
import { EQUIP } from '../src/core/equipment';
const NEW = ['vietcong', 'vietcivilian', 'ww2us', 'ww2uk', 'ww2de', 'ww2su', 'ww2jp', 'swat'];

/** a typo in a recipe string is silently skipped by the generator, so every entry is checked here */
it('recipes only name garments, sliders, materials and items that exist', () => { for (const a of ARCHETYPES) for (const [list, defs] of [[[...a.wear, ...(a.wearF ?? [])], GARMENT], [a.equip ?? [], EQUIP]] as const) for (const opt of list.flatMap(s => s.split('@')[0].split('|'))) {
  const [id, ...rest] = opt.split(':'), d = defs[id]; expect(d, `${a.id}: ${id}`).toBeTruthy();
  for (const q of rest.filter(x => x.includes('=')).flatMap(x => x.split(','))) { const [k, v] = q.split('='), slider = 'params' in d ? d.params?.find(p => p.id === k) : undefined; if (slider) { expect(+v, `${a.id}: ${opt}`).toBeGreaterThanOrEqual(slider.min); expect(+v, `${a.id}: ${opt}`).toBeLessThanOrEqual(slider.max); } else { expect(d.mats.map(m => m[0]), `${a.id}: ${opt}`).toContain(k); expect(MATERIALS[v.split('#')[0]], `${a.id}: ${opt}`).toBeTruthy(); } } } });
it('recipe strings set sliders and two-colour cloth', () => { const seeds = Array.from({ length: 30 }, (_, i) => i), all = (id: string) => seeds.flatMap(s => generate(id, s).outfit); expect(all('ww2de').some(g => g.type === 'steelhelm' && g.params?.flare === 1)).toBe(true); expect(all('vietcong').find(g => g.type === 'scarf')!.mats[0]).toMatchObject({ type: 'plaid', color2: expect.stringMatching(/^#d9/) }); });
it('new types vary between seeds and come as men and women', () => { for (const id of NEW) { const R = Array.from({ length: 40 }, (_, i) => generate(id, i + 1)); expect(new Set(R.map(r => r.macro.gender)).size, id).toBe(2); expect(new Set(R.map(r => r.outfit.map(g => g.type + g.mats[0].color).join())).size, id).toBeGreaterThan(12); expect(new Set(R.map(r => r.equipment[0]?.type)).size, id).toBeGreaterThan(1); } });
it('adding types at the end keeps the older library cards', () => { expect(cardSeed('civilian')).toBe(5); expect(ARCHETYPES.slice(ARCHETYPES.findIndex(a => a.id === NEW[0])).slice(0, NEW.length).map(a => a.id)).toEqual(NEW); expect(ARCHETYPES.findIndex(a => a.id === NEW[0])).toBe(46); });

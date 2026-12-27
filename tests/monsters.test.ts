/** The bestiary on paper and in the app are the same one. */
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { MONSTERS } from '../src/core/archetypes-monsters';

it('every monster is on the list, and the list promises no monster that is missing', () => {
  const doc = readFileSync('docs/monsters.md', 'utf8').replace(/\r/g, ''), built = doc.split('\n## Built\n')[1].split('\n## ')[0], listed = [...built.matchAll(/^- \*\*(.+?)\*\*:/gm)].map(m => m[1]);
  expect(listed).toEqual(MONSTERS.map(m => m.label)); expect(doc).toContain(`${MONSTERS.length} types`);
});

/** Writes docs/village-jobs.md from docs/village-jobs.json. Run after changing the JSON: node scripts/village-jobs.mjs */
import { readFileSync, writeFileSync } from 'node:fs';
const { objects, same, anywhere } = JSON.parse(readFileSync('docs/village-jobs.json', 'utf8'));
const rows = Object.entries(objects).flatMap(([name, o]) => o.jobs.map((j, i) => `| ${i ? '' : `\`${name}\``} | ${i ? '' : o.top ?? ''} | \`${j.clip}\` | ${j.side} | ${j.near ?? ''} | ${j.who.join(', ')} |`));
writeFileSync('docs/village-jobs.md', `# Which animation belongs to which village object

Object names are the ones BadVillages writes into its exports (interiors number them: \`Anvil_1\`, \`Anvil_2\`). The same data for a game to read: [village-jobs.json](village-jobs.json). This page is written from it by \`node scripts/village-jobs.mjs\`.

How to place somebody: the front of BadVillages furniture is +Z, and so is the front of an AvatarLab character. **Stand** says on which side of the object the character stands, facing it; **Distance** is from the point between the feet to the nearest edge of the object, in metres, for a character of 1.75 m. Smaller or larger people stand closer or further in proportion. *on* means at the object's own origin, facing the same way as the object. **Top** is the height of the working surface in BadVillages, in metres.

An exported animation can bring its own furniture along (**Animation props** in the export dialog). Leave that off when the village already has the object, or there will be two anvils; the tools in the hand can be exported with the character instead.

| Object | Top | Animation | Stand | Distance | Who |
|---|---|---|---|---|---|
${rows.join('\n')}

${Object.entries(same).map(([a, b]) => `\`${a}\` works like \`${b}\`.`).join(" ")}

## Needs no object of the village

| Animation | Where it fits | Who |
|---|---|---|
${anywhere.map(j => `| \`${j.clip}\` | ${j.where} | ${j.who.join(', ')} |`).join('\n')}
`);

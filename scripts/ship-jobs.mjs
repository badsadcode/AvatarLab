/** Writes docs/ship-jobs.md from docs/ship-jobs.json. Run after changing the JSON: node scripts/ship-jobs.mjs */
import { readFileSync, writeFileSync } from 'node:fs';
const { stations, same, anywhere } = JSON.parse(readFileSync('docs/ship-jobs.json', 'utf8'));
const rows = Object.entries(stations).flatMap(([name, o]) => o.jobs.map((j, i) => `| ${i ? '' : `\`${name}\``} | ${i ? '' : o.verb} | \`${j.clip}\` | ${j.stand} | ${j.near ?? ''} | ${j.who.join(', ')} | ${j.note ?? ''} |`));
const groups = {}; for (const [a, b] of Object.entries(same)) (groups[b] ??= []).push(`\`${a}\``);
writeFileSync('docs/ship-jobs.md', `# Which animation belongs to which ship station

Station names are the \`use_…\` nodes BadShipyard writes into its ships. The same data for a game to read: [ship-jobs.json](ship-jobs.json). This page is written from it by \`node scripts/ship-jobs.mjs\`.

How to place somebody: a BadShipyard marker stands where the person stands, on the deck, with its +Z towards the thing to use. The front of an AvatarLab character is +Z too, so *at the marker* means: parent the character to the node, no turning. Seats are the exception: rowers look aft, paddlers look towards the bow. **Distance** is from the point between the feet to the nearest edge of the part in AvatarLab's own scene, in metres, for a character of 1.75 m; where the ship's part is closer or further, move the character by the difference. A character of another size needs it in proportion.

**Rhythm.** Rowing, paddling, sculling and pulling the cable last as long as the ship's control of the same job, and the stroke happens at the same moment: start both together and play them at the same speed. Steering does not follow the control by itself: \`helm_turn_l\` and \`helm_turn_r\` turn the wheel half a turn per loop, so drive the ship's wheel at that speed while they play.

**What the ship already has.** An exported animation can bring its scene along (**Animation props** in the export dialog). Leave that off on a ship, or there will be two wheels; the tools in the hand can be exported with the character instead.

These distances are measured against BadShipyard's files, not tried in a game yet.

| Station | Verb | Animation | Stand | Distance | Who | Note |
|---|---|---|---|---|---|---|
${rows.join('\n')}

${Object.entries(groups).map(([b, a]) => `${a.join(', ')}: see \`${b}\`.`).join('\n\n')}

## Needs no station

| Animation | Where it fits | Who |
|---|---|---|
${anywhere.map(j => `| \`${j.clip}\` | ${j.where} | ${j.who.join(', ')} |`).join('\n')}
`);

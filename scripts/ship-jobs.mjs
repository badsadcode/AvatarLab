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

**Shrouds.** \`climb_shrouds\` fits itself to the person: export it for each character, and hands and feet land on steps 0.42 m apart, two steps (0.84 m) up and 0.18 m in per loop of 1.9 s. At the start of the clip the left foot is on a step, 0.45 m above the origin and 0.24 m ahead of it for a person of 1.75 m. BadShipyard's ropes lean between 10 and 18 degrees and the clip leans 12, so tilt the character by the difference. People with legs shorter than 0.68 m get smaller steps, which do not match the ship. Only the nearest level of detail has the steps, and the last ones below the mast are too narrow for two feet: stop before the top. Getting onto the rail needs a move of its own, which does not exist yet.

**Cannons.** The gun has one size, so these clips fit themselves to the person: export them for each character. \`cannon_...\` is made for BadShipyard's deck cannon, which NoorArmory has as *Deck cannon on a slide*: barrel 1 m above the deck, crew 0.62 m to either side of it. Loader and firer go round with the gun: parent them to the nodes \`cannon_1_load\` and \`cannon_1_fire\`, the \`use_\` nodes stay where people walk to. With the names of the ship's controls, \`u\` being the share of the clip that has played:

- \`cannon_load\` and \`cannon_ram\`: \`cannon_1_turn\`, \`cannon_1_raise\` and \`cannon_1_recoil\` as the marker's \`when\` says.
- \`cannon_run_out\`: \`cannon_1_recoil\` = 0.42 × (1 − 0.5 s(0.20, 0.44, u) − 0.5 s(0.52, 0.78, u)), with s(a, b, u) = k²(3 − 2k), k = (u − a) / (b − a) kept between 0 and 1.
- \`cannon_aim\`: \`cannon_1_raise\` = 2.5 × sin(2πu). The hands lie on the breech and follow it.
- \`cannon_fire\`: the match touches \`cannon_1_vent\` from 1.5 to 1.6 s. Then run \`cannon_1_recoil\` from 0 to 0.42 in 0.16 s.

**Guns on wheels.** BadShipyard's guns behind ports have \`"wheels": true\` in their data and other distances, so they have clips of their own, \`portgun_...\`, marked with \`"wheels": true\` in the JSON as well. They fit NoorArmory's *Ship's cannon* too: barrel 0.612 m above the deck, 1 m of recoil. The rules above hold for them, except:

- \`portgun_run_out\` is a walking loop in which the gun goes along at 0.5 m a second. Export it in place and move \`cannon_1_recoil\` from 1 to 0 in 2 s, evenly.
- \`portgun_fire\`: run \`cannon_1_recoil\` from 0 to 1 in 0.3 s after the shot.
- Load and ram with the port open. The hands and the pole reach out through it.
- Nobody goes higher than their own height, so a crew of up to 1.8 m stays clear of beams at 2 m. Giants fit neither under the deck nor between the muzzle and the ship's side. Very stocky people can brush the frame of the port with a shoulder while ramming.

**Other cannons and sizes.** Other cannons fit if their barrel is as high: put the crew at the same distances from it. People below about 1.5 m, dwarfs for example, get as close as they can, but their hands and match stop up to 20 cm short at the deck cannon and up to 11 cm short when ramming the one on wheels: give them something to stand on. Loading the powder, sponging and hauling on tackles have no clips; \`haul_heave\` comes close to the last.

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

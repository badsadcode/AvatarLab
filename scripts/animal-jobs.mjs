/** Writes docs/animal-jobs.md from docs/animal-jobs.json. Run after changing the JSON: node scripts/animal-jobs.mjs */
import { readFileSync, writeFileSync } from 'node:fs';
const { groups } = JSON.parse(readFileSync('docs/animal-jobs.json', 'utf8'));
const where = j => (j.held ? `held: ${j.held}` : j.x === undefined ? '' : `${j.x.toFixed(2)}, ${j.z.toFixed(2)}, ${j.turn}°`), plays = j => (!j.animal ? '' : j.plays ? `\`${j.plays}\`` : '**none yet**');
const table = list => list.map(j => `| \`${j.clip}\` | ${j.animal ?? ''} | ${where(j)} | ${plays(j)} | ${j.who.join(', ')} | ${j.note ?? ''} |`).join('\n');
const all = Object.values(groups).flat(), missing = all.filter(j => j.animal && !j.plays).length;
writeFileSync('docs/animal-jobs.md', `# Where the animal goes

For a game that uses AvatarLab's people and BadWildlife's animals together. The same data to read by machine: [animal-jobs.json](animal-jobs.json). This page is written from it by \`node scripts/animal-jobs.mjs\`.

**Placing.** Put the person at the origin looking along +Z, as exported. **Animal at** is x, z (metres) and the turn about +Y (degrees) of the animal's own origin, at the start of the clip, for a person of 1.75 m. BadWildlife's animals look along +Z too, with the origin on the ground between the feet, so the numbers can be used as they are. For a person of another size multiply x and z by their height divided by 1.75. The animal keeps its own size, so move it along until it touches the hands: another seed or species is thicker or longer than AvatarLab's stand-in. *Held* animals follow a bone of the person instead.

**Whose animal.** AvatarLab draws simple stand-in animals so that the hands have something to hold on to. They were made to the sizes of BadWildlife's seed 1. Leave **Animation props** off in the export dialog when the game brings its own animal, or there will be two. Leads, buckets, saddles and tubs are in the same scenes and go with them.

**What the animal plays.** ${missing} of these ${all.length} animations need something BadWildlife does not have yet, such as sitting, lying, lifting a hoof or being carried: marked **none yet**. Walking clips have their own pace each: move both at one speed and change the playback rate of the animal to match.

**Riding** is not here: mounting, dismounting and sitting in the saddle need a saddle point on the animal first.

These places are measured in AvatarLab's own scenes, not tried in a game yet.
${Object.entries(groups).map(([name, list]) => `
## ${name}

| Animation | Animal | Animal at | It plays | Who | Note |
|---|---|---|---|---|---|
${table(list)}
`).join('')}`);

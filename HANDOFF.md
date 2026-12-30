# Handoff: turning AvatarLab into a Windows EXE

For a Claude Code session running locally on the owner's Windows PC. Written 2026-12-22. `README.md` explains the project itself; this file covers only the EXE job and what the code does not tell you.

## The job

Build AvatarLab on Windows as an installer and a portable EXE, check that they work on real hardware, and fix what turns up.

Everything needed is already configured in `package.json` under `build` (electron-builder, targets `nsis` and `portable`, output in `release/`). This should be a matter of building and testing, not of writing a packaging setup.

## Where things stand

- All work is on the branch `claude/exciting-babbage-5thrug`, which is also the repository's default branch. There is no `main` and there are no pull requests.
- The app is feature-complete for what was asked so far: character generator, 881 animations (12 of them halves of the six for two people, fitted by `src/core/pair.ts`), playground mode, animation props, GLB/FBX export, crowds that share their animations, ragdoll and hit shapes (`src/core/bodyshapes.ts`, `src/export/ragdoll.ts`), material masks (`src/export/kinds.ts`), driving and riding clips fitted to loaded vehicles (`src/core/vehicle.ts`, `src/core/ride.ts`, `src/app/garage.ts`), and own animations made by changing existing ones by hand (`src/core/tweak.ts`, `src/app/tweaking.ts`).
- The medieval pack lives in four files named alike: `garments-medieval.ts`, `equipment-medieval.ts`, `clips-medieval.ts`, `props-medieval.ts` in `src/core`; its character types are at the end of `archetypes.ts`. Long tools reach the ground through the `r.tip`, `r.tl`, `r.tz` channels (header of `anim.ts`), not through hand-tuned pitches. `givesWay` in `props.ts` decides which of the character's own gear steps aside for the props.
- The eldritch pack is built the same way: `garments-eldritch.ts`, `equipment-eldritch.ts`, `features-eldritch.ts`, `clips-eldritch.ts`, `props-eldritch.ts`, with its character types at the end of `archetypes.ts`. `chains.ts` holds the bones of tentacles, tails and stalks: a feature adds them while the body is built, and clips steer all of them through six channels (`tc ta tk tf tr tw`, explained at the top of that file). Because bodies can now own extra bones, compare skeletons by bone name, never by index. `BodyState.gone` lists the bones of limbs a feature replaced. `OPEN_HANDED` in `clips-eldritch.ts` lists the gestures during which the app puts held items away. `sink_away` and `emerge` go through the floor on purpose.
- Village trades: `clips-village.ts`, `props-village.ts`, `equipment-village.ts`, `garments-village.ts`, character types at the end of `archetypes.ts`. Furniture heights follow BadVillages (bar 1.03 m, anvil 0.80, workbench 0.86); `belly()` in the props file finds how close a table may stand without counting the arms that lie on it. `S.reach` measures the body, not the clothes, so leave room for robes. `docs/village-jobs.json` maps BadVillages objects to clips; after editing it run `node scripts/village-jobs.mjs`, and `tests/village.test.ts` fails when a distance or a name in it is no longer true. `OPEN_HANDED` in `clips.ts` joins the lists of both packs.
- Ship crews: `clips-ship.ts`, `props-ship.ts`, `equipment-ship.ts`, `garments-ship.ts`, category 'Ships & boats' (it also holds the older boat clips from `clips-move.ts`). `stroke()` and `hands()` in the clips file carry the timing of BadShipyard's oar, paddle, scull and cable controls: change it only together with the ships. The wheel's middle is found from the arc a holding hand draws, and `steady` keeps hands on the ship while the body sways. `needs` on a clip means that the character must bring a weapon and puts a practice sword in the empty hand: leave it out when the scene hands over the tool. `docs/ship-jobs.json` maps `use_` stations to clips; after editing it run `node scripts/ship-jobs.mjs`. The gun crew is in `clips-guns.ts` and `props-guns.ts`: hands go to places in metres on BadShipyard's deck cannon (`DECKGUN`, the same numbers as its `CannonFeature.cs` and NoorArmory's `pivot` cannon), and `fit()` makes each body lean in as far as it has to. `clips-portguns.ts` does the same for the guns on wheels behind ports (`PORTGUN`, from `BroadsideFeature.cs` and NoorArmory's `naval` cannon). Change the numbers only in all three projects together. Its shrouds have steps 0.42 m apart: `climb_shrouds` is made to measure for each body (`forBody`), so evaluate `CLIP[id].forBody?.(rig) ?? CLIP[id]` wherever a clip is played. Its hands use the channel `lg`, which measures ground targets in leg lengths, so that hands and feet share one set of steps.
- People with animals: `clips-animals.ts`, `props-animals.ts`, `equipment-animals.ts`, `garments-animals.ts`, character types 'Animal keepers' at the end of `archetypes.ts`. `animals.ts` draws the stand-in animals from a table of measurements (`BEASTS`, `FOWLS`) taken from BadWildlife's seed 1: `beast()` returns points such as nose, halter ring and nape, so hands and ropes can be tied to them. `headOf()` and `noseTo()` say where a head ends up for a bend of the neck. Carried animals set `b.cl` to 0, or the solver pushes the arms away from the chest. `docs/animal-jobs.json` tells a game where each animal stands; after editing it run `node scripts/animal-jobs.mjs`, and `tests/animals.test.ts` fails when a place is no longer true. No clip outside cars may be called `drive_…`: `ride.ts` offers all of those to drivers. Riding from the saddle waits for a saddle point in BadWildlife. On the smooth body styles the shared `standCollar()` stands too far out over the shoulders (long coat, jacket, riding jacket); the chunky style is fine.
- Sci-fi pack: `garments-scifi.ts` (cloth, boots, cloaks), `garments-scifi-armour.ts` (hard pieces, one slot each), `garments-scifi-head.ts` (helmets, visors, masks), `equipment-scifi.ts`, character types in `archetypes-scifi.ts`, added after the monsters. `scifi-kit.ts` has the tools they share: `Helm` and `FaceSheet` for heads, `Torso` and `Limb` to find the surface of whatever is already worn there, `limbArmour`, `jointCap`, `pauldron`, `emblem`. `dress()` in the types file paints a whole squad in one scheme. Slots `rig`, `thighs`, `holster` and `cloak` came with this pack; one-piece suits must be listed in `PANTS` (`character.ts`). `hidesFace` on a garment leaves out eyes and nose behind a closed visor. Medics wear a white cross on red: a red cross on white is a protected emblem, keep it out.
- In the cloud container (Linux), on an older version of the code: all 320 tests passed, the desktop smoke test passed, and a Windows **zip** of the app built without errors.
- **Nobody has reported running the current build on Windows yet.** The `nsis` and `portable` targets have never been built at all.

## Build it

Needs Git and Node 22 or newer. In PowerShell:

```powershell
git clone https://github.com/badsadcode/AvatarLab.git
cd AvatarLab
npm ci
npm run typecheck
npm test
npm start
npm run dist
```

`npm start` opens the app without packaging it; check that first. `npm run dist` should leave these in `release/` (electron-builder's default names):

- `AvatarLab Setup 1.0.0.exe`: installer, also registers `.avatarlab` project files
- `AvatarLab 1.0.0.exe`: portable, nothing to install

For one target only: `npm run build`, then `npx electron-builder --win portable`.

## Things to expect

- **SmartScreen warning.** The EXE is not signed, so Windows may show "Windows protected your PC". *More info → Run anyway* gets past it. A code-signing certificate costs money: the owner's decision.
- **A symlink error while electron-builder unpacks `winCodeSign`** is a known problem on some Windows setups. If it appears, turn on Windows Developer Mode or build from an administrator terminal. Not seen here, since this has only been built on Linux.
- **Size.** The zip was about 160 MB, nearly all of it Electron.
- **Port 5199** must be free for `npm run dev`.
- **PowerShell may refuse to run `npm`** because of its script policy. `npm.cmd` or a normal Command Prompt works.
- Not needed for the EXE: Python with Pillow is only for `npm run build:web`. Playwright is not in `package.json`; `tools/smoke.cjs` and `npm run thumbs` need it installed separately.

## Check on the real PC

None of this could be tested in the cloud, where rendering ran on the CPU:

1. The packaged EXE starts, shows a character, and the window icon is right.
2. Frame rate in the editor and in the playground (it was 10 to 14 fps in software, which says nothing about a real GPU).
3. Save a project, close, reopen. Double-click an `.avatarlab` file: the installed version should open it.
4. Export a GLB and an FBX, with and without *Animation props*.
5. Playground (P): run, climb, drive the car, score a goal, get out of the car next to a wall.
6. A real gamepad. The code exists in `src/app/yard.ts` but has never met one.
7. Import into the engine the owner uses. Exports were checked in Blender; prop files only with the Khronos validator (GLB) and Three.js loaders (GLB, FBX). The owner uses Godot; characters, first-person parts and grips have been loaded there. Unity and Unreal are untested.

## Map for this job

| File | Why you would open it |
| --- | --- |
| `package.json` | Version, targets, files that go into the package |
| `electron/main.cjs` | Window, menus, dialogs, file association, autosave location |
| `electron/preload.cjs` | The only bridge between page and system |
| `src/app/platform.ts` | The page's side of that bridge, with browser fallbacks |
| `build/icon.png` | App icon, converted to `.ico` by electron-builder |

The page is served over a custom `app://` protocol from `dist/`, so use relative URLs for assets. Autosave, presets and export settings are JSON files in Electron's `userData` folder (on Windows normally `%APPDATA%\AvatarLab`).

## Rules that must survive

- Characters are adults. Underwear, and a bra top on female bodies, is always enforced, and the base mesh leaves genital geometry out. Do not add a way around that.
- Base body data is MakeHuman community material under CC0 only. Do not bring in MakeHuman code or assets with other licences.
- The animation list was inspired by `BadCharactersStudio`, but nothing was copied from it. Keep it that way.
- Art direction: chunky, faceted low-poly, with geometry that animates well and a sensible polygon count.
- Keep the code understandable to whoever comes next, and keep the README honest about what has not been tested.

## Known rough edges

- Hands can sink a little into props on very bulky bodies.
- Travelling clips from the library stay on the spot in the playground when they are riding clips; only the car really drives.
- Pedals and footrests of AvatarLab's own two-wheelers sit about 4 cm inside the shoe: `sole()` in `src/core/props-wheels.ts` returns the ball joint, not the sole.
- Long dresses pass through the cow while milking, a smock can poke through an overgown at a full run, and big goblin heads touch the cow.
- FBX props are exported standing still. GLB props move.

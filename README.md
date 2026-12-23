# AvatarLab

A desktop application for making game-ready 3D characters: generate, shape, dress, animate, export. By Bad Ideas Works.

> Code shall remain understandable to whichever AI inherits this mess.

## Run it

```bash
npm install
npm start          # build and open the desktop app
```

`npm run dev` opens the same window with hot reload. `npm run dist` makes an installer for the system you are on (NSIS and portable on Windows, DMG on macOS, AppImage on Linux). `npm run build:web` writes `dist-web`, the same app for a browser page: exports arrive as a zip and projects as JSON (needs Python with Pillow). Needs Node 22+ and a GPU driver with WebGL 2.

## What is in it

- **85 character types** across modern, everyday jobs and emergency services, medieval, historical, military, fantasy, sci-fi, undead and the scavengers of an abandoned zone and the people of a desert planet, each a pure function of type + seed + options. Lock body, face, skin, hair, outfit or gear while you randomise the rest.
- **Four styles on one skeleton**: chunky (hand-shaped low-poly, clean quad loops, the default), faceted, stylised, realistic. The two low-poly styles can be shaded flat or smooth.
- **193 garments, 107 weapons, tools and handheld things, 30 hairstyles, 13 beards, 19 creature features**. Every item is its own mesh with its own materials, refitted to whatever body wears it.
- **Clay view and point-and-find.** Clay (C) shows everything in one matte material under neutral light, so you judge shapes and not colours. Point and find (I) names whatever is under the pointer; click it and the sliders that shape it open.
- **541 procedural animations** in 21 groups (moods, climbing, ropes, jetpack, wingsuit and hero flight, web swinging, rage, everyday life, survival chores, driving and riding, bicycle, motorbike, moped, skateboard, kick scooter and inline skates, fists, blades, guns, magic, football, zombies and more), solved with IK per body, so they adapt to proportions. Nothing is retargeted from fixed keyframes.
- **Props for about 200 of them**: the chair under the sitter, doors, windows, a boat with an oar, horses, a car, crates, ladders, a football that gets kicked. Each is measured from the pose on the body at hand, so a goblin gets a goblin's chair. *Show props* sits next to the timeline. Big things turn to glass when they stand in front of the character.
- **Playground** (*Play*, or P): drive the character with WASD or a gamepad through a small yard with stairs, ledges, fences, a pool, a ladder, targets, a car, a chair, a fire and a football goal. Clothes and animations can be changed while playing.
- **Import** GLB, FBX or OBJ as solid items, as clothing that follows the body, or as hair and beards that ride on the head (strand textures stay cut out); PNG, JPEG or WebP textures.
- **Export** GLB and binary FBX with presets for Godot, Unity, Unreal and Blender: whole characters, modular parts, gear, animation props (moving in GLB, standing still in FBX), skeleton, animations (embedded, one library or one file each), LODs, atlas / tiling / swatch textures, sockets, blend shapes, root motion.
- **First person**: export the arms on their own (chunky ones get finer hands), the body without its head for looking down at yourself, and grip poses for weapons the game adds. See below.
- Undo, presets, several characters per project, autosave.

## Weapons and first person in your game

**Grip poses** come with every export that has animations. They are clips that move only the fingers of one hand, worked out per character by closing each finger until it touches the shape it holds. Play them on top of any other animation.

| Clip | For |
| --- | --- |
| `grip_gun`, `grip_gun_fire`, `grip_gun_safe` | Right hand on a pistol grip: finger on the trigger, trigger pulled, finger off it |
| `grip_handguard`, `grip_foregrip` | Left hand under a long gun, or on a vertical foregrip |
| `grip_support` | Left hand around the right one, for handguns |
| `grip_handle_r`, `grip_handle_l` | Swords, axes, tools, bows |

To put a weapon in the hands (leave *Attachment sockets* on):

1. Parent the weapon to `hand_r_socket`, moved by minus the `position` of the right-hand grip in `<name>_Grips.json` (zero for guns; handles sit a little lower in big hands). Its origin has to be the middle of the grip, +Y up, +Z towards the target, as NoorArmory exports it. Give it the `weaponScale` from the same file; chunky hands need it about 12% larger than life.
2. Play the right-hand grip.
3. Bring the left hand to the weapon with two-bone IK. The target for `hand_l_socket` is the weapon's `hand_l_grip` marker plus the `position` and `rotation` listed for that grip in `<name>_Grips.json`. A mounted foregrip has a marker of its own.
4. Play the left-hand grip.

**First-person arms** (`<name>_FP_Arms`) and **first-person body** (`<name>_FP_Body`) keep the whole skeleton, so they play every clip of the full character. In the body file the arms are separate meshes named `Arms_…`: hide them when you show the finer arms instead. Chunky arms are short, so move the arms model forward if the left hand does not reach, and move the camera a little in front of the neck to see the feet past a broad chest. For shadows, use the full character set to cast shadows only.

`src/core/grips.ts` holds the grip shapes, `src/export/firstperson.ts` does the cutting.

## How it is put together

| Folder | Job |
| --- | --- |
| `src/core` | Pure character logic, no DOM or GPU. `archetypes.ts` makes a `Recipe` (plain JSON, see `types.ts`), `character.ts` turns it into meshes, `anim.ts` + `clips*.ts` turn a clip into bone rotations. |
| `src/play` | The playground without its looks: level, collision, the character controller with inertial blending, ball, car. Runs in tests without a browser. |
| `src/view` | Three.js viewport and the shaders that bake every texture on the GPU. |
| `src/export` | Recipe → neutral scene (`model.ts`) → `glb.ts` or `fbx.ts`. `validate.ts` is the pre-export check. |
| `src/app` | React interface. `store.ts` holds state and undo, `engine.ts` links state to viewport, `actions.ts` is what buttons do. |
| `electron` | Window, menus, files. The page has no Node access. |
| `tools` | Data build, thumbnails, desktop smoke test. |

Adding content: a garment is one `def({...})` in `garments.ts`, an item one `E({...})` in `equipment.ts`, a clip one `loop(...)`, `act(...)` or `trans(...)` in the `clips-*.ts` file it belongs to (helpers and base poses are in `clipkit.ts`, channels are listed at the top of `anim.ts`), a character type one row in `archetypes.ts`, a prop one `on('clip_id', S => ...)` in `props.ts` (`S` measures the pose and builds pieces, see `props-kit.ts`), a place to use something in the playground one row in `src/app/toys.ts`. Then `npm run dev:web` in one terminal and `npm run thumbs -- garment my-id` in another; the thumbnail script and `tools/smoke.cjs` need Playwright.

Units are metres, Y up, facing +Z. FBX is written in centimetres.

## Checks

```bash
npm run typecheck
npm test
```

The tests build every type in every style, put every garment on extreme bodies, run all clips on four body shapes check the playground controller and every prop on four body shapes, and pass GLB output through the Khronos validator. `node tools/smoke.cjs` drives the real desktop app through save, export and restart.

## Known limits

- FBX and GLB were verified in Blender. In Godot 4.7.2, GLB exports of all 85 chunky types (grips, first-person arms and body, one random outfit each) were loaded from a script and looked at with a NoorArmory carbine, and a few with a pistol and a longsword; two FBX files were only loaded. The Unity and Unreal presets follow each engine's documentation but have not been opened there.
- Grip poses are fitted to typical grip sizes, not to each weapon. Very thick or thin grips leave a gap or sink in a little.
- Imported clothing copies body weights from the nearest surface. Stiff or very loose pieces may need their weights polished elsewhere.
- Rope and web swings carry their arc in the root motion. Jetpack, wingsuit and hero flight loops travel at a fixed speed like walks do, or stay in place if exported that way; steering, wind and gravity are up to the game, and the playground has no flight controls. Ropes, webs and wingsuit cloth are stiff props that do not bend or flutter.
- Bicycles, motorbikes, mopeds, boards and scooters are built to the size of the rider, so two characters get two slightly different bikes. A game with its own vehicle model has to match it to the clips or fix hands and feet with IK. Steering and leaning are up to the game: the lean clips are steady poses to blend by steering angle. The passenger clip shares its root with the driver. None of this has been tried in a game yet, and the playground has nothing to ride.
- Props follow the clip, not physics. In the playground only the ball, the car and the dummies react. FBX props are exported standing still.
- Gamepad support is written but has not been tried with a real gamepad.
- Cloth is skinned, not simulated.
- Layered armour can clip in extreme poses.

## Licences

The anatomical base mesh, shape targets and default weights come from the MakeHuman community assets, released as CC0 (`public/data/LICENSE-CC0.md`). Everything else was made for this project. Characters you export are yours.

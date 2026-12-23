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
- **406 procedural animations** in 18 groups (moods, climbing, everyday life, survival chores, driving and riding, fists, blades, guns, magic, football, zombies and more), solved with IK per body, so they adapt to proportions. Nothing is retargeted from fixed keyframes.
- **Props for about 200 of them**: the chair under the sitter, doors, windows, a boat with an oar, horses, a car, crates, ladders, a football that gets kicked. Each is measured from the pose on the body at hand, so a goblin gets a goblin's chair. *Show props* sits next to the timeline. Big things turn to glass when they stand in front of the character.
- **Playground** (*Play*, or P): drive the character with WASD or a gamepad through a small yard with stairs, ledges, fences, a pool, a ladder, targets, a car, a chair, a fire and a football goal. Clothes and animations can be changed while playing.
- **Import** GLB, FBX or OBJ as solid items, as clothing that follows the body, or as hair and beards that ride on the head (strand textures stay cut out); PNG, JPEG or WebP textures.
- **Export** GLB and binary FBX with presets for Godot, Unity, Unreal and Blender: whole characters, modular parts, gear, animation props (moving in GLB, standing still in FBX), skeleton, animations (embedded, one library or one file each), LODs, atlas / tiling / swatch textures, sockets, blend shapes, root motion.
- Undo, presets, several characters per project, autosave.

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

- FBX and GLB were verified in Blender. The engine presets follow each engine's documentation but have not been opened in Unity, Unreal or Godot yet.
- Imported clothing copies body weights from the nearest surface. Stiff or very loose pieces may need their weights polished elsewhere.
- Props follow the clip, not physics. In the playground only the ball, the car and the dummies react. FBX props are exported standing still.
- Gamepad support is written but has not been tried with a real gamepad.
- Cloth is skinned, not simulated.
- Layered armour can clip in extreme poses.

## Licences

The anatomical base mesh, shape targets and default weights come from the MakeHuman community assets, released as CC0 (`public/data/LICENSE-CC0.md`). Everything else was made for this project. Characters you export are yours.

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

- **354 character types** across modern, everyday jobs and emergency services, medieval, village trades from the Alps to rice paddies, ship crews from dhows to lifeboats, people who work with animals, historical, military, fantasy, sci-fi, undead, cultists and the creatures they pray to, the scavengers of an abandoned zone, the people of a desert planet and 146 monsters (21 of them with bodies of their own: hounds on four feet, a flying bat, a spider on eight legs, a worm that bursts out of the ground), each a pure function of type + seed + options. Lock body, face, skin, hair, outfit or gear while you randomise the rest.
- **Four styles on one skeleton**: chunky (hand-shaped low-poly, clean quad loops, the default), faceted, stylised, realistic. The two low-poly styles can be shaded flat or smooth.
- **Monsters**: skeletons, draugr, giants and spirits of the north, trolls, goblins, golems, beastfolk, Slavic folklore and twenty vegetables with a grudge. [docs/monsters.md](docs/monsters.md) lists them all, with ideas for more and what would need a new skeleton (anything on four legs, for one).
- **402 garments, 212 weapons, tools and handheld things, 30 hairstyles, 13 beards, 60 creature features and 31 bodies of bone, stone and vegetable**. Every item is its own mesh with its own materials, refitted to whatever body wears it. Sci-fi armour comes in separate pieces (helmet, visor or mask, chest, rig, shoulders, upper and lower arms, belt, hip plates, thighs, holster, knees, shins, boots, gloves, backpack, cloak), so any helmet goes with any plates; one piece per place.
- **Clay view and point-and-find.** Clay (C) shows everything in one matte material under neutral light, so you judge shapes and not colours. Point and find (I) names whatever is under the pointer; click it and the sliders that shape it open.
- **988 procedural animations** in 32 groups (two people together, moods, climbing, ropes, jetpack, wingsuit and hero flight, web swinging, rage, everyday life, survival chores, driving and riding, bicycle, motorbike, moped, skateboard, kick scooter and inline skates, fists, blades, guns, bows, instruments, tavern and court, farm work, village trades, ships and boats, horses, dogs, sheep, falcons and other animals, magic, rituals, football, zombies, tentacled things, hounds, bats, spiders, worms, giant toads and more), solved with IK per body, so they adapt to proportions. Nothing is retargeted from fixed keyframes.
- **A table for villages**: [docs/village-jobs.md](docs/village-jobs.md) and its [JSON](docs/village-jobs.json) say which animation, which character type and which distance belong to each object that BadVillages exports. The distances are measured on AvatarLab's own scenes; the pair has not been put together in a game yet.
- **A table for ships**: [docs/ship-jobs.md](docs/ship-jobs.md) and its [JSON](docs/ship-jobs.json) do the same for the `use_` stations of BadShipyard: helm, tiller, oars, sails, windlass, mooring, chart table. Rowing, paddling, sculling and cable hauling keep the length and the timing of the ship's own controls. Measured against its files, not tried in a game yet.
- **A table for animals**: [docs/animal-jobs.md](docs/animal-jobs.md) and its [JSON](docs/animal-jobs.json) say where an animal of BadWildlife stands beside each of the 69 animal animations, which way it looks and which of its own clips fits. AvatarLab brings simple stand-in animals, so everything can be seen without BadWildlife. Some scenes need an animal that sits, lies or lifts a hoof, which BadWildlife cannot do yet; the table marks them. Mounting and riding from the saddle are not in this set. Not tried in a game yet.
- **Tentacles, tails and eye stalks have bones of their own.** They wave, curl, spread and grab in every animation, and the bones go into the export like any other. Creatures can also lose a limb for a tentacle or a claw. Checked in Godot 4.7 with a crowd: the bones arrive and move. Unity and Unreal have not been tried; importers that retarget to a humanoid skeleton are likely to leave them still. In a crowd not everybody of a type has every tentacle, so the shared animations hold a few tracks that some of them have no bone for.
- **Props for about 570 of them**: the chair under the sitter, thrones, altars, candles and glowing circles, a cow to milk, a well, forges, market stalls, looms and beehives, instruments, bow strings that bend and arrows that fly, doors, windows, a boat with an oar, horses, a car, crates, ladders, a football that gets kicked. Each is measured from the pose on the body at hand, so a goblin gets a goblin's chair. *Show props* sits next to the timeline. Big things turn to glass when they stand in front of the character.
- **Your own versions**: *Tweak* moves hands, feet, elbows, knees, hips, chest, shoulders and head of any animation and saves the result as a new one. See below.
- **Playground** (*Play*, or P): drive the character with WASD or a gamepad through a small yard with stairs, ledges, fences, a pool, a ladder, targets, a car, a chair, a fire and a football goal. Clothes and animations can be changed while playing.
- **Two people**: handshake, hug, handing something over, helping someone up, dragging a wounded person, arrest with handcuffs. Both halves are fitted to the two characters who play them. See below.
- **Your vehicles**: load a car, motorbike or bicycle as GLB and the driving and riding animations are fitted to it, for every seat and every body. See below.
- **Paint**: brush and eraser on the model itself, signs, words and pictures as stickers, and rules such as worn edges, grime in the corners, mud from the ground up, snow, moss, rust and blood. Everything stays editable, and is baked into the exported texture. See below.
- **Import** GLB, FBX or OBJ as solid items, as clothing that follows the body, or as hair and beards that ride on the head (strand textures stay cut out); PNG, JPEG or WebP textures.
- **Export** GLB and binary FBX with presets for Godot, Unity, Unreal and Blender: whole characters, modular parts, gear, animation props (moving in GLB, standing still in FBX), skeleton, animations (embedded, one library or one file each), LODs, atlas / tiling / swatch textures, sockets, blend shapes, root motion.
- **First person**: export the arms on their own (chunky ones get finer hands), the body without its head for looking down at yourself, and grip poses for weapons the game adds. See below.
- **Crowds**: "30 civilians, 6 police officers, 4 firefighters" as one export. Everybody is different, and they share their animations and one small texture. See below.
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

**In Godot**, the grips come as two more files, `<name>_Grips_R.glb` and `<name>_Grips_L.glb`. Godot gives every clip in a file a rest-pose track for each bone that any other clip of that file moves, so grips stored next to a walk would force the whole body into a T-pose. Give each hand an `AnimationPlayer` of its own, added after the one that moves the body, and let the grip loop: a clip that has ended lets go.

```gdscript
var hands = {}
for side in ["R", "L"]:
	var source = load("res://Bram_Grips_%s.glb" % side).instantiate()
	hands[side] = AnimationPlayer.new()
	person.add_child(hands[side])
	hands[side].add_animation_library("", source.find_children("*", "AnimationPlayer")[0].get_animation_library(""))
	source.free()
	for clip in hands[side].get_animation_list():
		hands[side].get_animation(clip).loop_mode = Animation.LOOP_LINEAR
hands["R"].play("grip_gun")
hands["L"].play("grip_handguard")
```

`person` is the instantiated character. Files exported before this change have the grips inside the character: export again. A crowd has `Grips_<frame>_R.glb` and `Grips_<frame>_L.glb` instead.

**First-person arms** (`<name>_FP_Arms`) and **first-person body** (`<name>_FP_Body`) keep the whole skeleton, so they play every clip of the full character. In the body file the arms are separate meshes named `Arms_…`: hide them when you show the finer arms instead. Chunky arms are short, so move the arms model forward if the left hand does not reach, and move the camera a little in front of the neck to see the feet past a broad chest. For shadows, use the full character set to cast shadows only.

`src/core/grips.ts` holds the grip shapes, `src/export/firstperson.ts` does the cutting.

## Your own animations

*Tweak* changes any animation by hand and saves it under your own name. The original stays as it is.

- **On the body**: drag the dots on head, chest, hips, shoulders, hands and feet; the diamonds steer elbows and knees. A chosen dot also has arrows to move it and rings to turn it, both at once; M shows only the arrows, T only the rings, the same key again brings both back. Shoulders only move. The panel has the same as numbers.
- **When**: a change holds for the whole animation, or for a moment and fades out around it. Any number of moments can be added; they are marked on the timeline.
- **Fingers**: open or close the three outer fingers, the index finger and the thumb of each hand, and spread them.
- **Timing**: make all of it faster or slower, hold a pose, or change the speed around one moment. Props, sounds, footsteps and the distance walked keep in step. The marks on the timeline, diamonds for changes and dots for timing, can be dragged.
- **Compare**: the original stands behind as a ghost; hold B to see it alone.
- Copy an arm or leg to the other side, reset one part or everything, and undo as usual.

Saved ones appear under *Animate → My animations*, in every project on this computer, and play, export and work in crowds and the playground like the others. A project carries copies of those marked for export. All changes are stored relative to the body, so they fit other characters.

Good to know: with a two-handed tool the left hand follows the right one, and can be moved along the handle by itself. A pulled chest leans the spine, a pulled head bends the neck, and a pulled shoulder takes its arm along; bones keep their length, so each goes only as far as they allow. Arms go along with the chest, but hands that rest on something, such as a steering wheel, stay there, and so do feet on the ground. The ghost and B show the original at the same moment of the movement, not at the same second. Where a pulled chest brings a shoulder almost onto a resting hand, the folded arm can flick round for a moment (13 of 8,690 pulls tried, for example in *cannon_fire* and *scoot_hop*); a smaller pull, or a moment there, helps. Not possible yet: animations for two people.

`src/core/tweak.ts` describes the changes, `amend` in `src/core/limb.ts` lays them over a finished pose, `src/app/tweaking.ts` and `src/view/handles.ts` are the tool.

## Two people

*Animate → Two people* puts a second person on stage: somebody else from the project, or a double of the character. Each of the six is a pair of clips, one per person, fitted to these two bodies: how far apart they stand, how far the taller one bends down, and where each hand goes. *Swap roles* shows the other half.

An export of the chosen clips writes:

- the character's own halves, named after the partner (`pair_hug_a_Silas`),
- `<Partner>_with_<Name>_Animations`, the partner's halves on the partner's skeleton, without a mesh (with a double, both halves are in the character's own file),
- `<Name>_Pairs.json`: who plays which clip, where B stands seen from A, how long it takes, the pace of the drag, the moment the item changes hands or the cuffs close, and where the item sits in the taker's hand.

In the game: put A anywhere, put B where `b_stands` says, start both clips in the same frame. For the drag, move both at the given speed. The bottle and the handcuffs are exported with *Animation props* and are only stand-ins; hang your own item on the right hand socket.

In a crowd the pairs are fitted for two people of the same frame, with the numbers in the crowd file. Two people from different frames will not meet exactly.

**Limits.** A pair fits the two characters it was made for; other partners need their own export or IK in the game. Clothes are not simulated, so wide shoulders, beards and backpacks can cut into the other person. Heads touch or overlap a little when dwarfs or goblins hug or drag somebody. Very short arms do not close behind a broad back, and a goblin cannot reach the wrists of an ogre: the panel says how many centimetres are missing. There is no walking in handcuffs and no being carried over the shoulder yet, and the drag has no start or end of its own. In playground mode a pair is played alone. Not tried in Godot, Unity or Unreal.

`src/core/clips-pair.ts` holds the six, `src/core/pair.ts` fits them, `src/app/partner.ts` picks the partner and writes the sheet.

## Your vehicles

*Animate → Your vehicles* loads GLB models. For each seat AvatarLab offers the clips that suit it (driving, steering, reversing, changing gear, being thrown forward, sitting as a passenger, getting in and out; riding, leaning, mounting and so on for two wheels) and works them out for the body at hand: hands on the wheel or the bars, hips on the cushion, feet at the pedals, head under the roof. Mark them for export and they arrive as `drive_car_<Vehicle>`, `car_passenger_<Vehicle>_back_left` and so on. In a crowd export every shared skeleton gets its own; the crowd window has its own list of animations, with a button that adds those for your vehicles.

In the game, put the character on the vehicle's origin, facing the same way, and play the clip. That is all. Getting in and out moves the root bone, also in in-place exports, because the way to the seat is the point of it. `<name>_Vehicles.json` lists which clip belongs to which seat, and where the seat, the wheel and the pedals were found.

**What a model needs.** +Z forward, +Y up, metres; *Model size and direction* corrects the first and the last. Cars: nodes with `Seat` in their names and one called `SteeringWheel`. Two wheels: `Handlebar`, `Crank` or `Footpeg`, and best a `Saddle`. Marking a node with `extras.noor.part` = `seat` or `steering` works too. The panel says what it had to guess, and what a body cannot reach; *Adjust by hand* moves the points.

**Limits.** The clips do not react to the physics: the game turns the steering wheel and mixes steering left and right. Low cars make tall people stoop, and an ogre does not fit into a small saloon at all. Doors do not open by themselves. People of different heights in a crowd are scaled, which takes their hands a few centimetres off the wheel: set the scale of `Figure` to 1 while they sit in a vehicle, or switch *Different heights* off. Checked with nine cars from one game, two of them also in Godot; two-wheelers only with models that AvatarLab made itself.

`src/core/vehicle.ts` finds the points on a model, `src/core/ride.ts` fits the clips to them.

## Crowds

**Crowd** in the top bar asks how many of which types you want, draws them all, and lets you swap the ones you don't like. The export holds:

- one file per person, with the things in their hands as separate meshes called `Held_…`, so the game can hide them;
- one `Animations_<frame>` file per shared skeleton ("frame"), not per person;
- `Textures`, with one small texture for everybody (GLB; FBX carries a copy inside each file as well), unless you chose a texture each;
- `<name>.crowd.json`: who is in which file, which frame and size they have, which clips loop (GLB cannot say so itself), and the setup. Open it in the crowd window to get the same people again.

**Your own characters** can join: *Add the characters of this project* in the crowd window, or open a project file or a list of characters there. They come along as they look at that moment, with their clothes, colours, paint and shading. Only the joints move to the shared skeleton of their type, so unusually long arms or legs become ordinary ones. In code it is `list` in the setup, an array of recipes, and `rows` may then be empty.

**Levels of detail** (here and in the export window) keep the texture in one piece where they can. A low-poly body is mostly texture seams, above all with smooth shading, so a level of 14% would stop at 39% and lose bits of the face on the way. *Simplest shapes far away* (on by default) gets down to the share you asked for wherever the usual way does not: it leaves out layers nobody can see, simplifies the shape, and borrows the texture from the nearest old triangle (`src/export/far.ts`). Patterns look patchy from close by, so show those levels from about ten metres on.

Clips are solved for one body, so sharing them needs bodies whose joints are in the same places. Everyday men use one skeleton and everyday women another; types with odd proportions (dwarf, goblin, elf, orc and so on) or with tentacles, tails and the like bring one per sex. Weight, face, hair, skin and clothes stay individual. Height is a scale on the node `Figure` above the skeleton, which also lifts people with thick soles a little. Leave that node alone and move its parent instead.

In Godot, load the person, add an `AnimationPlayer` next to `Figure`, and give it the animation library from the matching file:

```gdscript
var person = load("res://crowd/01_Civilian_01.glb").instantiate()
var source = load("res://crowd/Animations_people_m.glb").instantiate().find_children("*", "AnimationPlayer")[0]
var player = AnimationPlayer.new()
person.add_child(player)
player.add_animation_library("", source.get_animation_library(""))
player.get_animation("walk").loop_mode = Animation.LOOP_LINEAR
player.play("walk")
```

`src/core/crowd.ts` picks the people and explains the frames, `src/export/crowd.ts` writes the files.

## Ragdolls and hit shapes

**Ragdoll and hit shapes** in the export window writes `<name>_Shapes.json`; a crowd puts the same data under `shapes` for every person in its `.crowd.json`. It holds 16 simple solids measured on that body: boxes for head, trunk, hands and feet, capsules for arms and legs. Each has its bone, zone (`head`, `torso`, `arm`, `leg`), weight and joint limits, and the file also lists the pairs that must not collide and a cylinder around the standing person for a quick first test. Clothes add at most 2.5 cm; hats, hoods, hair, capes and bags are left out, so a bullet through a hood is not a headshot. The `about` text in the file explains the axes.

The Godot preset adds `avatar_ragdoll.gd`, a small example that uses the file:

```gdscript
const Ragdoll = preload("res://people/avatar_ragdoll.gd")

func _ready():
    var sheet = JSON.parse_string(FileAccess.get_file_as_string("res://people/Kael_Shapes.json"))
    ragdoll = Ragdoll.attach(skeleton, sheet)

# a shot from one point to another: {} or { bone, zone, point }
var hit = Ragdoll.ray_hit(skeleton, sheet, from, to)
# let go, with a velocity in m/s and a push at the point that was hit; ragdoll.recover() goes back to the animation
ragdoll.fall(velocity, push, hit.point)
```

If you build the bodies yourself, mind two things about Godot: a joint takes the pose at the moment it is created as its middle, so put the bones into the bind pose (cones: `centre`) first, and physics bodies ignore the scale of the nodes above them.

## Materials, draw calls and paint

**One material per character.** On the stage every garment has its own tiling materials, because that is what you edit. An export with *One atlas* (the default) or *Colours only* bakes them all into one shared texture set and one material. Hair cards and glass need a second or third, since engines draw cut-out and see-through surfaces differently. Cloth that shows its inside gets it as triangles instead of a two-sided material of its own.

**Merge into one mesh** (under Mesh & rig, on by default) joins the body and the clothes. A dressed character with a spear is then three draw calls instead of eleven: the person, the face with its expressions, the spear. Turn it off when the game hides or swaps single garments, or use *Modular parts*. The number under *Mesh* on the right is what the game will draw. *Split body into regions* leaves the meshes apart.

**Paint** is a stack of layers on top of the materials, in the *Paint* tab:

- *Brush*: drag on the model. *Both sides* mirrors, *Stay on the item* keeps the arm clean while you paint the shirt, `[` `]` change the size, `E` erases, Alt-drag turns the view. The character stands still while the tab is open.
- *Stickers*: a sign, a word or your own picture. Click where it goes, drag to move it.
- *Rules*: edges, creases, from the ground up, from above, spots, clouds. They follow the shape, so they still fit after you change the clothes. *Finishes* are ready-made sets of them.
- Each layer has its colour and strength, can be kept to skin, cloth, leather, metal or hair, and can change roughness, metalness and glow as well.

Strokes are stored as points on bones, not as pixels: they stay in place when the body changes, and any texture size can be baked from them. Paint needs a place of its own in the texture for every spot, so a painted character has less sharp cloth patterns at the same size; use 4096 px for close-ups. *Colours only* cannot carry paint, the export window says so. Eyes, lashes, hair cards and glass do not take paint, and the partner in an animation for two is shown without it. If a weapon has been moved or put on another socket, its paint may sit wrongly in *Gear on its own*.

**Materials** can be copied from one item to another, or given to every surface of the same kind, at the bottom of each material on the right.

## Material masks

For your own skin, cloth or hair shaders, switch on **Material mask** (under Textures, or in the crowd window). Every atlas or colours-only texture then gets a grey twin, `Masks/<name>_Mask.png`, with the same layout:

| Grey | What |
| --- | --- |
| 0 | empty space |
| 50 | skin |
| 100 | fabric |
| 150 | leather and suede |
| 200 | hair and fur |
| 250 | everything else: metal, plastic, rubber, glass, eyes, horn |

It is a separate file because model formats have no slot for it. Import it without mipmaps, lossy compression or sRGB conversion and sample it with nearest filtering, otherwise a blend of skin and leather reads as fabric. In a Godot shader: `int kind = int(round(texture(mask, UV).r * 5.1)); // 1 skin … 5 the rest`. "Per material" textures have no mask, as every material is already separate there.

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

Adding content: a garment is one `def({...})` in `garments.ts`, an item one `E({...})` in `equipment.ts`, a clip one `loop(...)`, `act(...)` or `trans(...)` in the `clips-*.ts` file it belongs to (helpers and base poses are in `clipkit.ts`, channels are listed at the top of `anim.ts`), a character type one row in `archetypes.ts` (monsters: `archetypes-monsters.ts`, their heads in `features-monsters.ts`, whole bodies in `shapes.ts`), a paint finish one entry in `paint.ts`, a prop one `on('clip_id', S => ...)` in `props.ts` (`S` measures the pose and builds pieces, see `props-kit.ts`), a place to use something in the playground one row in `src/app/toys.ts`. Then `npm run dev:web` in one terminal and `npm run thumbs -- garment my-id` in another; the thumbnail script and `tools/smoke.cjs` need Playwright.

Units are metres, Y up, facing +Z. FBX is written in centimetres.

## Checks

```bash
npm run typecheck
npm test
```

The tests build every type in every style, put every garment on extreme bodies, run all clips on four body shapes check the playground controller and every prop on four body shapes, and pass GLB output through the Khronos validator. `node tools/smoke.cjs` drives the real desktop app through save, export and restart.

## Known limits

- FBX and GLB were verified in Blender. In Godot 4.7.2, GLB exports of all 85 chunky types (grips, first-person arms and body, one random outfit each) were loaded from a script and looked at with a NoorArmory carbine, and a few with a pistol and a longsword; two FBX files were only loaded. The Unity and Unreal presets follow each engine's documentation but have not been opened there.
- A crowd of 40 chunky people was loaded in Godot 4.7.2 as GLB and as FBX (Unity preset) and played eight shared clips; nobody has walked one around a real game yet. Shared clips keep soles within 13 mm of the floor in the tests, against 10 mm for clips made for one person. Hands are less exact: on wide bodies they can sink into the belly or hover, and animation props such as chairs, phones and bikes are not part of a crowd export.
- Ragdolls were tried in Godot 4.7.2 with Jolt at 120 ticks: 40 ordinary people and 16 odd ones (dwarfs, brutes, goblins, robes) thrown down stairs. Knees and elbows stayed within 3° of their limits and nearly everybody lay still after seven seconds. Godot's own physics engine, other tick rates, the realistic style and other game engines were not tried. Hands and toes do not move by themselves, robes and skirts follow the legs and can go through the floor, and boxes have corners: above the shoulders of a brute some air counts as torso.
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

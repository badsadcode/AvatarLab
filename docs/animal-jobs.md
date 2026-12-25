# Where the animal goes

For a game that uses AvatarLab's people and BadWildlife's animals together. The same data to read by machine: [animal-jobs.json](animal-jobs.json). This page is written from it by `node scripts/animal-jobs.mjs`.

**Placing.** Put the person at the origin looking along +Z, as exported. **Animal at** is x, z (metres) and the turn about +Y (degrees) of the animal's own origin, at the start of the clip, for a person of 1.75 m. BadWildlife's animals look along +Z too, with the origin on the ground between the feet, so the numbers can be used as they are. For a person of another size multiply x and z by their height divided by 1.75. The animal keeps its own size, so move it along until it touches the hands: another seed or species is thicker or longer than AvatarLab's stand-in. *Held* animals follow a bone of the person instead.

**Whose animal.** AvatarLab draws simple stand-in animals so that the hands have something to hold on to. They were made to the sizes of BadWildlife's seed 1. Leave **Animation props** off in the export dialog when the game brings its own animal, or there will be two. Leads, buckets, saddles and tubs are in the same scenes and go with them.

**What the animal plays.** 16 of these 69 animations need something BadWildlife does not have yet, such as sitting, lying, lifting a hoof or being carried: marked **none yet**. Walking clips have their own pace each: move both at one speed and change the playback rate of the animal to match.

**Riding** is not here: mounting, dismounting and sitting in the saddle need a saddle point on the animal first.

These places are measured in AvatarLab's own scenes, not tried in a game yet.

## Horses and donkeys

| Animation | Animal | Animal at | It plays | Who | Note |
|---|---|---|---|---|---|
| `groom_horse` | horse | -0.02, 0.85, 90° | `Idle-loop` | stablehand, horserider |  |
| `pet_horse` | horse | -0.98, 0.63, 90° | `Idle-loop` | stablehand, horserider, farrier | at the neck |
| `nose_horse` | horse | -0.03, 2.20, 180° | `Idle-loop` | stablehand, horserider | the head should come down to about 1.3 m |
| `feed_hand` | horse | -0.09, 2.38, 180° | `Eat-loop` | stablehand, horserider, villager | also goat, sheep, deer: put the mouth over the hand |
| `bucket_feed` | horse | 0.00, 2.20, 180° | `Eat-loop` | stablehand, cowhand |  |
| `bridle_on` | horse | -0.02, 2.11, 180° | `Idle-loop` | stablehand, horserider | the halter is part of the scene |
| `saddle_on` | horse | 0.07, 0.85, 90° | `Idle-loop` | stablehand, horserider, cowhand | ends with the saddle on the back: hang your own saddle there |
| `girth_pull` | horse | 0.00, 0.83, 90° | `Idle-loop` | horserider, cowhand |  |
| `hoof_pick` | horse | 0.47, 0.26, 180° | **none yet** | farrier, stablehand | a front leg has to be lifted |
| `shoe_horse` | horse | 0.47, 0.26, 180° | **none yet** | farrier, blacksmith | a front leg has to be lifted |
| `lead_idle` | horse | -0.80, -0.90, 0° | `Idle-loop` | stablehand, horserider, cowhand |  |
| `lead_walk` | horse | -0.78, -0.87, 0° | `Walk-loop` | stablehand, horserider, cowhand | also donkey, llama, camel |
| `lead_trot` | horse | -0.77, -0.84, 0° | `Trot-loop` | stablehand, horserider | the person runs |
| `pull_stubborn` | donkey | 0.01, 2.14, 180° | `Idle-loop` | farmer, drover |  |
| `calm_horse` | horse | -0.10, 1.51, 180° | **none yet** | horserider, stablehand | the horse rears: tilt it in the game, or let it stand |

## Cattle and the field

| Animation | Animal | Animal at | It plays | Who | Note |
|---|---|---|---|---|---|
| `push_rump` | cow | 0.00, 1.54, 0° | `Idle-loop` | farmer, cowhand, drover |  |
| `herd_cattle` | cow | 0.62, 2.35, 3° | `Walk-loop` | drover, cowhand | any herd ahead of the person |
| `plough_walk` | bull | 0.00, 3.31, 0° | `Walk-loop` | farmer | also cow, buffalo, horse; the plough and the yoke are part of the scene |
| `lasso_spin` |  |  |  | cowhand |  |
| `lasso_throw` | cow | 0.05, 3.40, 180° | `Idle-loop` | cowhand | the stand-in is a young one: 0.72 of full size |
| `vet_listen` | cow | 0.12, 0.93, 90° | `Idle-loop` | veterinarian | also horse |
| `vet_inject` | cow | -0.42, 0.84, 90° | `Idle-loop` | veterinarian | also horse |
| `muck_out` |  |  |  | stablehand, zookeeper |  |

## Sheep, pigs and poultry

| Animation | Animal | Animal at | It plays | Who | Note |
|---|---|---|---|---|---|
| `pour_trough` | pig | 0.53, 1.70, -166° | `Eat-loop` | farmer, milkmaid | two pigs behind the trough |
| `herd_arms` | sheep | 0.50, 1.75, 9° | `Walk-loop` | shepherd, farmer | any flock ahead of the person |
| `shear_sheep` | sheep | 0.06, 0.73, 0° | **none yet** | shearer, shepherd | the sheep sits on its rump, back against the shearer |
| `bottle_lamb` | sheep | 0.00, 0.88, 180° | `Eat-loop` | shepherd, milkmaid | with Youth up, for a lamb |
| `lamb_idle` | sheep | held: chest | **none yet** | shepherd, shearer | with Youth up; the legs should hang or fold |
| `lamb_walk` | sheep | held: chest | **none yet** | shepherd, shearer | with Youth up; the legs should hang or fold |
| `lamb_shoulders_idle` | sheep | held: shoulders | **none yet** | shepherd | with Youth up; the legs hang down in front |
| `lamb_shoulders_walk` | sheep | held: shoulders | **none yet** | shepherd | with Youth up; the legs hang down in front |
| `shoo_away` | goose | 0.42, 1.35, 20° | `Run-loop` | farmer, milkmaid | also chickens, crows |
| `catch_chicken` | chicken | 0.00, 0.82, 34° | `Run-loop` | farmer, milkmaid | it gets away at about 0.7 s |
| `goose_idle` | goose | held: under the left arm | `Look-loop` | farmer, milkmaid |  |
| `goose_walk` | goose | held: under the left arm | `Look-loop` | farmer, milkmaid |  |
| `collect_eggs` | chicken | 0.45, 0.54, 163° | `Idle-loop` | milkmaid, farmer | on a nest box, 0.84 m up |

## Dogs

| Animation | Animal | Animal at | It plays | Who | Note |
|---|---|---|---|---|---|
| `pet_dog` | dog | 0.00, 0.69, 180° | `Idle-loop` | dogwalker, dogtrainer, houndmaster | sitting in the stand-in |
| `belly_rub` | dog | -0.03, 0.36, 104° | **none yet** | dogwalker, dogtrainer | the dog lies on its back |
| `dog_sit` | dog | -0.08, 1.01, 180° | **none yet** | dogtrainer, houndmaster | sits down at about 0.9 s |
| `dog_paw` | dog | -0.02, 0.93, 180° | **none yet** | dogtrainer, dogwalker | sitting, one paw in the hand |
| `dog_call` | dog | 0.00, 4.20, 180° | `Run-loop` | dogwalker, dogtrainer | runs from 1.15 s to 2.4 s |
| `dog_fetch` | dog | 0.50, 1.05, 169° | `Run-loop` | dogwalker, dogtrainer | turns and runs after the stick at about 1.2 s |
| `dog_tug` | dog | -0.03, 1.20, 180° | `Idle-loop` | dogwalker, dogtrainer |  |
| `leash_idle` | dog | -0.45, 0.35, 0° | `Look-loop` | dogwalker, houndmaster |  |
| `leash_walk` | dog | -0.38, 0.62, 0° | `Walk-loop` | dogwalker, houndmaster |  |
| `leash_pulled` | dog | -0.01, 1.72, 0° | `Trot-loop` | dogwalker |  |
| `dog_scoop` | dog | 0.62, 0.50, 29° | `Look-loop` | dogwalker |  |
| `dog_wash` | dog | -0.02, 0.76, 90° | `Idle-loop` | dogwalker, veterinarian | in a tub |
| `dog_bite` | wolf | 0.00, 0.85, 180° | `Attack` | dogtrainer, police | the jaws belong round the left forearm, up on its hind legs |
| `whistle_fingers` |  |  |  | shepherd, houndmaster, dogwalker |  |

## Cats

| Animation | Animal | Animal at | It plays | Who | Note |
|---|---|---|---|---|---|
| `cat_hold` | cat | held: chest | **none yet** | dogwalker, veterinarian | the legs should hang or fold |
| `cat_carry` | cat | held: chest | **none yet** | dogwalker, veterinarian | the legs should hang or fold |
| `cat_lap` | cat | held: lap | **none yet** | dogwalker, civilian | the cat lies down |
| `cat_tease` | cat | 0.01, 1.02, 180° | `Attack` | dogwalker, civilian |  |

## Birds

| Animation | Animal | Animal at | It plays | Who | Note |
|---|---|---|---|---|---|
| `falcon_idle` | eagle | held: on the left fist | `Look-loop` | falconer | scaled down: there is no falcon there yet |
| `falcon_walk` | eagle | held: on the left fist | `Idle-loop` | falconer |  |
| `falcon_cast` | eagle | held: on the left fist | `TakeOff` | falconer | leaves the fist at 0.9 s |
| `falcon_catch` | eagle | 1.64, 4.56, -163° | `Land` | falconer | 2 m up at the start; on the fist from 1.7 s |
| `pigeon_feed` | pigeon | -0.45, 0.95, 138° | `Eat-loop` | villager, civilian | sitting on a bench, birds all around |
| `pigeon_release` | pigeon | held: between the hands | `TakeOff` | villager, priest | leaves the hands at 1.1 s |
| `parrot_idle` | crow | held: on the left shoulder | `Look-loop` | pirate, zookeeper | there is no parrot there yet |

## Snakes, spiders and wild animals

| Animation | Animal | Animal at | It plays | Who | Note |
|---|---|---|---|---|---|
| `snake_charm` | cobra |  | **none yet** | snakecharmer | out of the basket; its own Idle or Look clip may do on open ground |
| `snake_hold` | python | held: over both hands | **none yet** | zookeeper, snakecharmer | has to follow the hands |
| `tame_reach` | deer | -0.08, 1.56, 180° | `Look-loop` | huntsman, druid | also horse, wolf |
| `wild_back_off` | wolf | 0.10, 2.70, 180° | `Walk-loop` | huntsman, villager | the person walks backwards at the pace of the animal |
| `scare_beast` | bear | 0.05, 3.30, 173° | `Look-loop` | huntsman, zookeeper |  |
| `read_tracks` |  |  |  | huntsman |  |
| `set_snare` |  |  |  | huntsman |  |
| `spider_scare` | tarantula |  | `Walk-loop` | civilian | on the ground in front of the feet |

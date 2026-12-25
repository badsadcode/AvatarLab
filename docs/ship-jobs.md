# Which animation belongs to which ship station

Station names are the `use_…` nodes BadShipyard writes into its ships. The same data for a game to read: [ship-jobs.json](ship-jobs.json). This page is written from it by `node scripts/ship-jobs.mjs`.

How to place somebody: a BadShipyard marker stands where the person stands, on the deck, with its +Z towards the thing to use. The front of an AvatarLab character is +Z too, so *at the marker* means: parent the character to the node, no turning. Seats are the exception: rowers look aft, paddlers look towards the bow. **Distance** is from the point between the feet to the nearest edge of the part in AvatarLab's own scene, in metres, for a character of 1.75 m; where the ship's part is closer or further, move the character by the difference. A character of another size needs it in proportion.

**Rhythm.** Rowing, paddling, sculling and pulling the cable last as long as the ship's control of the same job, and the stroke happens at the same moment: start both together and play them at the same speed. Steering does not follow the control by itself: `helm_turn_l` and `helm_turn_r` turn the wheel half a turn per loop, so drive the ship's wheel at that speed while they play.

**What the ship already has.** An exported animation can bring its scene along (**Animation props** in the export dialog). Leave that off on a ship, or there will be two wheels; the tools in the hand can be exported with the character instead.

**Shrouds.** `climb_shrouds` fits itself to the person: export it for each character, and hands and feet land on steps 0.42 m apart, two steps (0.84 m) up and 0.18 m in per loop of 1.9 s. At the start of the clip the left foot is on a step, 0.45 m above the origin and 0.24 m ahead of it for a person of 1.75 m. BadShipyard's ropes lean between 10 and 18 degrees and the clip leans 12, so tilt the character by the difference. People with legs shorter than 0.68 m get smaller steps, which do not match the ship. Only the nearest level of detail has the steps, and the last ones below the mast are too narrow for two feet: stop before the top. Getting onto the rail needs a move of its own, which does not exist yet.

**Cannons.** The gun has one size, so these clips fit themselves to the person: export them for each character. `cannon_...` is made for BadShipyard's deck cannon, which NoorArmory has as *Deck cannon on a slide*: barrel 1 m above the deck, crew 0.62 m to either side of it. Loader and firer go round with the gun: parent them to the nodes `cannon_1_load` and `cannon_1_fire`, the `use_` nodes stay where people walk to. With the names of the ship's controls, `u` being the share of the clip that has played:

- `cannon_load` and `cannon_ram`: `cannon_1_turn`, `cannon_1_raise` and `cannon_1_recoil` as the marker's `when` says.
- `cannon_run_out`: `cannon_1_recoil` = 0.42 × (1 − 0.5 s(0.20, 0.44, u) − 0.5 s(0.52, 0.78, u)), with s(a, b, u) = k²(3 − 2k), k = (u − a) / (b − a) kept between 0 and 1.
- `cannon_aim`: `cannon_1_raise` = 2.5 × sin(2πu). The hands lie on the breech and follow it.
- `cannon_fire`: the match touches `cannon_1_vent` from 1.5 to 1.6 s. Then run `cannon_1_recoil` from 0 to 0.42 in 0.16 s.

**Guns on wheels.** BadShipyard's guns behind ports have `"wheels": true` in their data and other distances, so they have clips of their own, `portgun_...`, marked with `"wheels": true` in the JSON as well. They fit NoorArmory's *Ship's cannon* too: barrel 0.612 m above the deck, 1 m of recoil. The rules above hold for them, except:

- `portgun_run_out` is a walking loop in which the gun goes along at 0.5 m a second. Export it in place and move `cannon_1_recoil` from 1 to 0 in 2 s, evenly.
- `portgun_fire`: run `cannon_1_recoil` from 0 to 1 in 0.3 s after the shot.
- Load and ram with the port open. The hands and the pole reach out through it.
- Nobody goes higher than their own height, so a crew of up to 1.8 m stays clear of beams at 2 m. Giants fit neither under the deck nor between the muzzle and the ship's side. Very stocky people can brush the frame of the port with a shoulder while ramming.

**Other cannons and sizes.** Other cannons fit if their barrel is as high: put the crew at the same distances from it. People below about 1.5 m, dwarfs for example, get as close as they can, but their hands and match stop up to 20 cm short at the deck cannon and up to 11 cm short when ramming the one on wheels: give them something to stand on. Loading the powder, sponging and hauling on tackles have no clips; `haul_heave` comes close to the last.

These distances are measured against BadShipyard's files, not tried in a game yet.

| Station | Verb | Animation | Stand | Distance | Who | Note |
|---|---|---|---|---|---|---|
| `use_helm` | Steer | `helm_steer` | at the marker | 0.46 | shipcaptain, navalofficer, pirate |  |
|  |  | `helm_turn_l` | at the marker | 0.43 | shipcaptain, navalofficer, pirate | the wheel makes half a turn per loop |
|  |  | `helm_turn_r` | at the marker | 0.43 | shipcaptain, navalofficer, pirate | the wheel makes half a turn per loop |
|  |  | `helm_storm` | at the marker | 0.47 | shipcaptain, navalofficer, pirate |  |
| `use_tiller` | Steer | `tiller_steer` | at the marker, turned round to face the bow |  | dhowsailor, junksailor, deckhand | tiller boats: the marker looks aft, the helmsman looks ahead with the tiller behind the right hand |
|  |  | `tiller_sit` | on the nearest seat, facing the bow |  | deckhand, dhowsailor |  |
|  |  | `steering_oar` | at the marker | 0.71 | viking, raider | longship, karve, snekkja, knarr, faering: the bar of the steering oar |
| `use_sweep` | Steer | `scull` | at the marker | 0.97 | gondolier, ferryman, junksailor | 1.8 s, the rhythm of the scull control |
| `use_oar` | Row | `row_pair` | on the seat, facing aft | 0.25 | deckhand, ferryman, lifeboatcrew | 2 s, one person with both oars |
|  |  | `row_long` | on the seat, facing aft, oar on the right hand | 0.31 | viking, raider | 2.6 s, port side of a longship |
|  |  | `row_long_l` | on the seat, facing aft, oar on the left hand | 0.31 | viking, raider | 2.6 s, starboard side of a longship |
|  |  | `row_rest` | on the seat, facing aft |  | deckhand, ferryman |  |
|  |  | `paddle_boat` | on the seat, facing the bow, blade to the right |  | villager, ferryman | 2 s, canoes: starboard side |
|  |  | `paddle_boat_l` | on the seat, facing the bow, blade to the left |  | villager, ferryman | 2 s, canoes: port side |
| `use_paddle` | Paddle | `kayak_paddle` | on the seat, facing the bow |  | kayaker | 2.2 s, the rhythm of the paddle control |
| `use_pole` | Push | `raft_pole` | at the marker |  | ferryman, gondolier | 2.8 s; play it at 0.82 speed to match the pole control of 3.4 s |
| `use_cable` | Pull | `cable_haul` | at the marker | 0.45 | ferryman | 1.6 s, the rhythm of the haul control |
| `use_seat` | Sit | `sit_chair` | on the seat |  | ferryman, villager |  |
|  |  | `seasick` | at the rail | 0.17 | villager |  |
| `use_boom` | Haul | `haul_heave` | at the marker | 1.63 | deckhand, dhowsailor |  |
|  |  | `furl_sail` | at the boom | 0.43 | deckhand, navysailor |  |
|  |  | `make_fast` | at a pin rail or cleat | 0.33 | deckhand, bosun |  |
| `use_yard` | Haul | `haul_halyard` | at the marker | 0.51 | deckhand, dhowsailor, junksailor |  |
|  |  | `pay_out` | at the marker | 0.51 | deckhand, dhowsailor, junksailor |  |
| `use_sail_jib` | Haul | `haul_heave` | at the marker | 1.63 | deckhand |  |
| `use_capstan_bar_1` | Push | `capstan_push` | tied to the node capstan_bar_1, which goes round with the capstan |  | navysailor, deckhand, bosun | the same for bars 2 to 6; one loop is about 33 degrees of the round |
| `use_cannon_1_load` | Load | `cannon_load` | 0.95 m ahead of the marker, that is 0.55 m in front of the muzzle | 0.55 | gunner | gun run in; the ball is in the barrel after 1.8 s |
|  |  | `cannon_ram` | at the marker | 1.5 | gunner | gun run in; one push per loop of 2.4 s, the pole runs exactly along the barrel |
|  |  | `portgun_load` | gun on wheels: at the marker |  | gunner | gun run in; the ball is in the barrel after 1.9 s |
|  |  | `portgun_ram` | gun on wheels: at the marker |  | gunner | gun run in, port open: the back of the pole sticks out through it. One push per loop of 2.2 s |
| `use_cannon_1` | Aim | `cannon_aim` | at the marker |  | gunner | gun run out; the muzzle goes up and down by 2.5 degrees, see below |
|  |  | `portgun_aim` | gun on wheels: at the marker |  | gunner | gun run out; the same movement of the muzzle |
| `use_cannon_1_run` | Run out | `portgun_run_out` | gun on wheels: at the marker, tied to the node cannon_1_run, which rolls along | 0.37 | gunner, deckhand | a walk of 0.5 m a second: move the recoil control from 1 to 0 in 2 s, which is two loops |
|  |  | `cannon_run_out` | at the marker | 0.34 | gunner, deckhand | moves the recoil control from 0.42 to 0, see below |
| `use_cannon_1_fire` | Fire | `cannon_fire` | at the marker |  | gunner | gun run out; the shot goes off 1.6 s after the start |
|  |  | `portgun_fire` | gun on wheels: at the marker |  | gunner | gun run out; the shot goes off 1.6 s after the start |
| `use_windlass` | Drop anchor | `windlass_heave` | at the marker | 0.32 | bosun, deckhand |  |
|  |  | `pay_out` | at the marker |  | bosun, deckhand | letting the anchor go |
| `use_anchor` | Drop anchor | `anchor_drop` | at the marker |  | deckhand, ferryman |  |
|  |  | `anchor_raise` | at the marker |  | deckhand, ferryman |  |
| `use_mooring` | Tie up | `mooring_throw` | at the marker |  | deckhand, ferryman |  |
|  |  | `mooring_tie` | at the marker | 0.19 | deckhand, ferryman, navysailor |  |
|  |  | `coil_rope` | at the marker |  | deckhand, bosun |  |
| `use_ramp` | Lower ramp | `pay_out` | at the marker |  | ferryman, deckhand |  |
|  |  | `haul_halyard` | at the marker |  | ferryman, deckhand | raising it again |
| `use_stern_lantern` | Light | `light_lantern` | at the marker | 0.35 | navysailor, deckhand |  |
| `use_cabin_lantern` | Light | `light_lantern` | at the marker | 0.35 | navysailor, deckhand |  |
| `use_table` | Read charts | `chart_read` | at the marker | 0.23 | navigator, shipcaptain, navalofficer |  |
| `use_galley` | Cook | `stir_pot` | at the marker | 0.39 | shipcook |  |
| `use_berth` | Sleep | `sleep_back` | on the berth |  | deckhand, shipcaptain |  |
| `use_chest_lid` | Open | `trunk_open` | at the marker |  | shipcaptain, deckhand |  |
| `use_cabin_door` | Open | `open_door` | at the marker |  | shipcaptain, deckhand |  |
| `use_cabin_hatch` | Slide | `open_door` | at the marker |  | shipcaptain, deckhand |  |
| `use_boarding` | Board | `climb_out_water` | from the water |  | deckhand, villager |  |
|  |  | `climb_over` | from outside, facing the side |  | deckhand, villager | over a high side from a quay or another boat |

`use_boom_fore`, `use_boom_mizzen`: see `use_boom`.

`use_yard_mizzen`: see `use_yard`.

`use_oar_port`, `use_oar_starboard`: see `use_oar`.

`use_seat_port`, `use_seat_starboard`: see `use_seat`.

`use_mooring_bow_port`, `use_mooring_middle_port`, `use_mooring_stern_port`, `use_mooring_bow_starboard`, `use_mooring_middle_starboard`, `use_mooring_stern_starboard`: see `use_mooring`.

`use_ramp_bow`, `use_ramp_stern`: see `use_ramp`.

`use_berth_port`, `use_berth_starboard`: see `use_berth`.

`use_boarding_port`, `use_boarding_starboard`: see `use_boarding`.

## Needs no station

| Animation | Where it fits | Who |
|---|---|---|
| `climb_shrouds` | up the shrouds beside a mast, from outside, facing the ship: 0.42 m steps on ropes that lean in by 12 degrees, two steps per loop of 1.9 s, see below | deckhand, navysailor |
| `climb_shrouds_down` | back down the shrouds | deckhand, navysailor |
| `lookout` | bow, mast top | deckhand, navysailor |
| `land_ho` | bow, mast top | deckhand, navysailor |
| `spyglass_look` | beside the helm | shipcaptain, navalofficer, navigator |
| `spyglass_raise` | beside the helm | shipcaptain, navalofficer, navigator |
| `sextant_shoot` | beside the helm, at noon | navigator, navalofficer |
| `ship_orders` | beside the helm | shipcaptain, navalofficer, bosun |
| `bosun_pipe` | amidships | bosun |
| `swab_deck` | any open deck | navysailor, deckhand |
| `scrub_deck` | any open deck | navysailor, deckhand |
| `bail_water` | open boats | deckhand, ferryman |
| `deck_idle` | any deck in a swell | deckhand, navysailor, ferrycaptain |
| `deck_walk` | any deck in a swell | deckhand, navysailor, ferrycaptain |
| `deck_stagger` | any deck when a wave hits | deckhand, navysailor |
| `rail_lean` | any rail, about 1.1 m high | ferrycaptain, villager |
| `hammock_sleep` | below deck, between two posts | deckhand, navysailor |
| `cast_net` | fishing boats | ferryman, junksailor |
| `haul_net` | fishing boats | ferryman, junksailor |

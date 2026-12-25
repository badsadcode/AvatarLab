# Which animation belongs to which ship station

Station names are the `use_…` nodes BadShipyard writes into its ships. The same data for a game to read: [ship-jobs.json](ship-jobs.json). This page is written from it by `node scripts/ship-jobs.mjs`.

How to place somebody: a BadShipyard marker stands where the person stands, on the deck, with its +Z towards the thing to use. The front of an AvatarLab character is +Z too, so *at the marker* means: parent the character to the node, no turning. Seats are the exception: rowers look aft, paddlers look towards the bow. **Distance** is from the point between the feet to the nearest edge of the part in AvatarLab's own scene, in metres, for a character of 1.75 m; where the ship's part is closer or further, move the character by the difference. A character of another size needs it in proportion.

**Rhythm.** Rowing, paddling, sculling and pulling the cable last as long as the ship's control of the same job, and the stroke happens at the same moment: start both together and play them at the same speed. Steering does not follow the control by itself: `helm_turn_l` and `helm_turn_r` turn the wheel half a turn per loop, so drive the ship's wheel at that speed while they play.

**What the ship already has.** An exported animation can bring its scene along (**Animation props** in the export dialog). Leave that off on a ship, or there will be two wheels; the tools in the hand can be exported with the character instead.

**Shrouds.** `climb_shrouds` fits itself to the person: export it for each character, and hands and feet land on steps 0.42 m apart, two steps (0.84 m) up and 0.18 m in per loop of 1.9 s. At the start of the clip the left foot is on a step, 0.45 m above the origin and 0.24 m ahead of it for a person of 1.75 m. BadShipyard's ropes lean between 10 and 18 degrees and the clip leans 12, so tilt the character by the difference. People with legs shorter than 0.68 m get smaller steps, which do not match the ship. Only the nearest level of detail has the steps, and the last ones below the mast are too narrow for two feet: stop before the top. Getting onto the rail needs a move of its own, which does not exist yet.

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
| `capstan_push` | a capstan: tie the character to it, 1.05 m from its middle, and turn both (BadShipyard has none yet) | navysailor, deckhand, bosun |
| `cannon_ram` | in front of the muzzle, facing it, with the gun run in (BadShipyard has none yet) | gunner |
| `cannon_fire` | behind the breech of a cannon, 0.7 m from it; the shot goes off 1.6 s after the start (BadShipyard has none yet) | gunner |
| `cast_net` | fishing boats | ferryman, junksailor |
| `haul_net` | fishing boats | ferryman, junksailor |

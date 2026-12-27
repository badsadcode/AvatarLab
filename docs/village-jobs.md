# Which animation belongs to which village object

Object names are the ones BadVillages writes into its exports (interiors number them: `Anvil_1`, `Anvil_2`). The same data for a game to read: [village-jobs.json](village-jobs.json). This page is written from it by `node scripts/village-jobs.mjs`.

How to place somebody: the front of BadVillages furniture is +Z, and so is the front of an AvatarLab character. **Stand** says on which side of the object the character stands, facing it; **Distance** is from the point between the feet to the nearest edge of the object, in metres, for a character of 1.75 m. Smaller or larger people stand closer or further in proportion. *on* means at the object's own origin, facing the same way as the object. **Top** is the height of the working surface in BadVillages, in metres.

An exported animation can bring its own furniture along (**Animation props** in the export dialog). Leave that off when the village already has the object, or there will be two anvils; the tools in the hand can be exported with the character instead.

| Object | Top | Animation | Stand | Distance | Who |
|---|---|---|---|---|---|
| `Anvil` | 0.8 | `hammer` | front | 0.42 | blacksmith |
|  |  | `hammer_heavy` | front | 0.57 | blacksmith |
| `Bellows` | 0.85 | `bellows_pump` | front | 0.47 | blacksmith |
| `WallFire` |  | `forge_heat` | front | 0.21 | blacksmith |
|  |  | `stir_pot` | front | 0.39 | innkeeper, peasant |
|  |  | `warm_hands` | front | 0.36 | villager, beggar |
| `Trough` | 0.56 | `quench` | front | 0.56 | blacksmith |
| `Grindstone` | 0.9 | `grind_blade` | front | 0.12 | blacksmith, butcher |
| `SmithRack` |  | `idle_lookaround` | front |  | blacksmith |
| `Bar` | 1.03 | `bar_idle` | back | 0.25 | innkeeper, saloonkeeper |
|  |  | `bar_polish` | back | 0.18 | innkeeper, saloonkeeper |
|  |  | `serve_mug` | back | 0.28 | innkeeper, saloonkeeper |
|  |  | `pour_keg` | back, facing the kegs | 0.53 | innkeeper, saloonkeeper |
|  |  | `lean_counter` | front | 0.21 | villager, merchant |
| `Barrel` |  | `barrel_roll` | front | 0.36 | porter, innkeeper |
| `Table` | 0.76 | `knead_dough` | front | 0.39 | baker |
|  |  | `roll_dough` | front | 0.31 | baker |
|  |  | `gut_fish` | front | 0.31 | fishmonger |
|  |  | `butcher_chop` | front | 0.31 | butcher |
|  |  | `wipe_table` | front | 0.28 | innkeeper |
|  |  | `serve_table` | front | 0.34 | innkeeper |
|  |  | `weigh_goods` | front | 0.19 | merchant, oasismerchant, alchemist |
|  |  | `write_quill` | front, on a seat | 0.3 | merchant, monk |
| `TableSet` | 0.76 | `sit_eat` | front, on a seat | 0.37 | villager |
| `LongTable` | 0.76 | `toast` | front |  | viking, noble |
|  |  | `sit_drink` | front, on a seat |  | viking |
| `HighSeat` |  | `throne_sit` | on |  | monarch, noble |
|  |  | `throne_decree` | on |  | monarch, noble |
| `Workbench` | 0.86 | `plane_wood` | front | 0.16 | carpenter |
|  |  | `craft` | front | 0.34 | carpenter, potter |
| `Bench` | 0.45 | `sit_chair` | on |  | villager |
|  |  | `whittle` | on |  | carpenter, shepherd |
|  |  | `mend_net` | on |  | fishmonger |
|  |  | `lute_sit` | on |  | bard |
| `Stool` | 0.45 | `sew` | on |  | weaver |
|  |  | `mend_shoe` | on |  | weaver, peasant |
|  |  | `throw_pot` | on |  | potter |
|  |  | `spin_wool` | front |  | weaver, peasant |
| `SpinningWheel` |  | `spin_wool` | front |  | weaver, peasant |
| `Bed` |  | `sleep_back` | on |  | villager |
| `Millworks` | 1.22 | `fill_sack` | front, the sack under the spout | 0.14 | miller |
| `GrainBin` | 0.88 | `fill_sack` | front, the bin at the right hand | -0.08 | miller, baker |
| `Sacks` |  | `sack_idle` | front |  | porter, miller |
|  |  | `sack_walk` | away from it |  | porter, miller |
| `Crate` |  | `carry_idle` | front |  | porter |
|  |  | `carry` | away from it |  | porter |
| `HayPile` |  | `pitch_hay` | front | 1.02 | farmer, peasant |
| `Haystack` |  | `pitch_hay` | front | 1.02 | farmer, peasant |
|  |  | `rake_hay` | front |  | farmer, peasant |
| `Ladder` |  | `climb_ladder` | front | 0.35 | villager |
| `Pew` | 0.45 | `sit_chair` | on |  | villager |
|  |  | `pray` | front |  | pilgrim, nun |
| `Altar` | 0.9 | `bless` | back, facing the pews |  | priest, bishop |
|  |  | `sermon` | back, facing the pews |  | priest, bishop |
|  |  | `pray` | front |  | priest, monk, nun |
| `CandleStand` |  | `light_candles` | front | 0.61 | monk, nun |
| `Font` |  | `bless` | front |  | priest |
| `Shrine` |  | `pray` | front |  | pilgrim, villager |
| `Well` |  | `draw_well` | front | 0.28 | villager, peasant |
| `Cart` |  | `cart_push` | back | 0.33 | porter, peasant |
| `Crops` |  | `hoe_field` | in the field |  | farmer, peasant |
|  |  | `scythe_mow` | in the field |  | farmer, peasant |
|  |  | `sow_seeds` | in the field |  | farmer, peasant |
|  |  | `plant_rice` | in the paddy |  | ricefarmer |
| `StallA` | 0.84 | `hawk_wares` | back |  | merchant, fishmonger, oasismerchant |
|  |  | `stall_arrange` | back |  | merchant, oasismerchant |
|  |  | `haggle` | front or back |  | merchant, villager |
| `NetRack` |  | `mend_net` | front, on a stool |  | fishmonger |
| `FishRack` | 1.7 | `hang_fish` | front | 0.09 | fishmonger |
| `DryingRack` |  | `hang_laundry` | front | 0.33 | villager, peasant |
|  |  | `beat_rug` | front | 0.77 | villager, innkeeper |
| `Beehives` |  | `tend_hive` | front | 0.45 | beekeeper |
|  |  | `hive_comb` | front | 0.45 | beekeeper |
| `Woodpile` |  | `chop_wood` | beside it | 0.88 | lumberjack, peasant |
|  |  | `firewood_walk` | away from it |  | peasant |
| `TrainingDummy` |  | `dummy_train` | front | 0.82 | squire, watchman, knight |
| `ArcheryTarget` |  | `bow_shoot` | front, 10 to 30 m away |  | longbowman, ranger |
| `WeaponRack` |  | `idle_guard` | beside it |  | watchman |

`StallB` works like `StallA`. `StallC` works like `StallA`.

## Needs no object of the village

| Animation | Where it fits | Who |
|---|---|---|
| `headload_walk` | between the well and the houses | savannavillager |
| `headload_idle` | at the well | savannavillager |
| `shoulderpole_walk` | streets and markets of Asian villages | ricefarmer, porter |
| `shoulderpole_idle` | markets | ricefarmer, porter |
| `yoke_walk` | between the well and the houses | peasant |
| `count_coins` | behind a stall, in a tavern | merchant, oasismerchant |
| `cast_net` | shore, pier or boat | fishmonger |
| `haul_net` | shore, pier or boat | fishmonger |
| `fell_tree` | brings its own tree | lumberjack |
| `pick_fruit` | brings its own tree | farmer, peasant |
| `pound_grain` | yard, brings its own mortar | savannavillager |
| `winnow` | yard | savannavillager, ricefarmer |
| `weave_loom` | indoors, brings its own loom | weaver |
| `pump_water` | yard, brings its own pump | farmer, saloonkeeper |
| `bell_rope` | under a church tower, brings rope and bell | monk, priest |
| `guard_halt` | gates of castles and garrisons | watchman, knight |
| `guard_doze` | the same gates, at night | watchman |

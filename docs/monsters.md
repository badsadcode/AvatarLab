# Monsters

The bestiary for the game: what is built, what could be built next with what is here, and what needs a skeleton AvatarLab does not have yet.

- [Built](#built): 146 types, in the Library now. Each of them makes endless variations, wears the wardrobe, carries the gear and plays every animation.
- [Older types that make good enemies](#older-types-that-make-good-enemies)
- [Ideas that fit today's body](#ideas-that-fit-todays-body): a row of data each, sometimes a new head or feature
- [Ideas that need another skeleton](#ideas-that-need-another-skeleton): not possible yet, and why

How to add one: a row in `src/core/archetypes-monsters.ts`. New heads and horns go in `src/core/features-monsters.ts`, whole bodies (bones, stone, vegetables) in `src/core/shapes.ts`. Bodies that stretch the skeleton or bring legs, wings and tentacles of their own are in `src/core/nightmares.ts` and `src/core/aliens.ts`, built from the shared parts in `flesh.ts`, with their proportions in `frames.ts` and their animations in `clips-nightmares.ts` and `clips-aliens.ts`. A test checks that every built monster is on this page.

## Built

### Skeletons (15)

- **Skeleton**: Every game needs one. This one clatters.
- **Skeleton warrior**: Lost everything but the will to fight. And the shield.
- **Skeleton archer**: No eyes, perfect aim. Do not think about it.
- **Skeleton knight**: The armour is empty, technically.
- **Skeleton mage**: Read the book until there was nothing left of the reader.
- **Bone king**: Long live the king. Longer, in fact, than planned.
- **Skeleton miner**: Went down for one more seam in 1640.
- **Skeleton pirate**: Still looking for his nose.
- **Skeleton raider**: Missed the boat to Valhalla by about a thousand years.
- **Skeleton rogue**: Silent, apart from the clicking.
- **Skeleton farmhand**: The harvest will be brought in. Whoever is in it.
- **Skeleton jester**: The joke killed. Him, mostly.
- **Burning skeleton**: Runs hot. Please do not hug.
- **Frozen skeleton**: Cold to the bone, and then a bit further.
- **Giant skeleton**: Somebody has to be the boss of the crypt.

### Draugr & undead (16)

- **Draugr**: Buried with his treasure. Would like to keep it that way.
- **Draugr warrior**: Dead for centuries, shield arm fine.
- **Draugr archer**: Remembers the wind of 912.
- **Draugr housecarl**: Swore an oath. Took it literally.
- **Draugr jarl**: Rules a hill, three rats and an oath of silence.
- **Draugr seeress**: Saw her own end coming. Came back to complain.
- **Sea draugr**: Rows half a boat and brings its own weather.
- **Haugbui, mound dweller**: Never leaves the barrow. The barrow is the size of a village.
- **Again-walker**: Bricked up feet first, walked out head first.
- **Mummy**: Wrapped up in work.
- **Barrow-wight**: Cold hands, colder welcome.
- **Lich**: Cheated death, kept the receipt.
- **Vampire**: Never drinks... wine. Or water. It is a whole thing.
- **Banshee**: Bad news, delivered at full volume.
- **Wraith**: What is left when the grudge outlives the person.
- **Death knight**: Fell from grace. Landed in full plate.

### Nordic myth (18)

- **Jötunn**: Older than the gods and not over it.
- **Frost giant**: Invented winter. Asks for no royalties.
- **Fire giant**: Son of Muspell. Warm personality.
- **Surtling**: A spark with opinions.
- **Úlfhéðinn**: Wolf-coat warrior. Bites the shield, then you.
- **Berserkr**: Bear shirt. No other shirt.
- **Svartálf smith**: Forged half the myths. Never got paid.
- **Huldra**: Charming, until she turns around.
- **Nøkk**: Handsome horse by the lake. Do not get on.
- **Fossegrim**: Plays the fiddle under a waterfall. Payment in mutton.
- **Mare**: Sits on your chest at three in the morning. That is the whole job.
- **Fallen valkyrie**: Chose the slain once too often.
- **Vengeful nisse**: You forgot the butter in the porridge. You forgot.
- **Servant of Hel**: Half alive, half not, fully on duty.
- **Dark völva**: Knows how it ends. Charges for the details.
- **Einherjar**: Dies every day, back in time for dinner.
- **Kin of Fenrir**: The leash was a suggestion.
- **Raven priest**: Thought and Memory were taken, so: Grudge.

### Trolls & giants (14)

- **Forest troll**: Stood still for a century. Things grew.
- **Mountain troll**: The avalanche has a name.
- **Cave troll**: Has never seen the sun. Would like to keep it that way.
- **Bridge troll**: Exact change only.
- **Ice troll**: Sweats in January.
- **Sea troll**: Collects anchors. And the ships on them.
- **Swamp troll**: Smells like Tuesday.
- **Two-headed troll**: Has never won an argument with himself.
- **Troll hag**: Family recipe. You are the family recipe.
- **Young troll**: Only two metres tall. Adorable.
- **Troll king**: Under the mountain, above the law.
- **Ogre**: Hungry. Reasonable about nothing else.
- **Cyclops**: No depth perception, plenty of depth.
- **Ettin**: Two heads, one brain cell, shared custody.

### Goblins & small folk (12)

- **Goblin scout**: Reports everything he sees, plus some things he did not.
- **Goblin archer**: Aims at the knee. Yours.
- **Goblin shaman**: The spirits say: give me your lunch.
- **Goblin chief**: Elected by loudness.
- **Goblin sapper**: Has all his fingers. Some are even his.
- **Goblin cook**: It is always stew. Never ask about the stew.
- **Hobgoblin soldier**: A goblin who did his homework.
- **Bugbear**: The noise under the bed, promoted.
- **Gremlin**: Loves machines. In pieces.
- **Redcap**: You do not want to know what the hat is dyed with.
- **Kobold**: Small dragon, says he.
- **Imp**: Fine print, with wings.

### Golems & constructs (11)

- **Stone golem**: Follows orders to the letter. Mind the letter.
- **Ancient moss golem**: Forgot the order, remembers the grudge.
- **Clay golem**: One word brings him to life. The other does not.
- **Iron golem**: Rust never sleeps, and neither does he.
- **Ice golem**: Melts for no one.
- **Lava golem**: Floor is him.
- **Crystal golem**: Worth a fortune, if you can carry it.
- **Log golem**: Do not mention the carpenter.
- **Wicked snowman**: The children stopped laughing first.
- **Scarecrow**: Outstanding in his field.
- **Gargoyle**: Four hundred years of pigeons. It is personal.

### Beastfolk (11)

- **Werewolf**: Fine twenty-seven nights out of twenty-eight.
- **Minotaur**: Knows the way out. Is not telling.
- **Satyr**: Party animal, literally.
- **Ratfolk**: What dropped? Mine now.
- **Boar warrior**: Charges first, charges you later.
- **Bear chieftain**: Do not wake before March.
- **Fox trickster**: Definitely has your purse.
- **Raven thief**: Shiny? Shiny.
- **Winter goat demon**: Has the other list.
- **Yeti**: Hates photographers.
- **Gnoll**: Laughs at everything. Especially you.

### Folklore (8)

- **Leshy**: The forest moves the path. He moves the forest.
- **Baba Yaga**: Come in, sit down, mind the chicken legs.
- **Strzyga**: Two souls, two rows of teeth, one bad temper.
- **Utopiec, the drowned**: Pulls you in for a chat. Down, specifically.
- **Kikimora**: Spins at night. If the thread tangles, so do you.
- **Lady Midday**: Noon. Field. One riddle. Good luck.
- **Bies**: Ancient, antlered and out of patience.
- **Harpy**: Steals food, dignity, and small sheep.

### Grumpy veggies (20)

- **Carrot**: Good for the eyes. Going for the eyes.
- **Onion**: Makes you cry. On purpose.
- **Potato**: Mashed? You first.
- **Tomato**: Technically a fruit. Do not say it.
- **Pumpkin**: Carved once. Never again.
- **Turnip**: Was a lantern before pumpkins made it cool.
- **Beetroot**: Leaves stains you will never explain.
- **Radish**: Small, red, furious.
- **Aubergine**: Yes, he has seen the emoji.
- **Broccoli**: Remembers every child who said no.
- **Cauliflower**: Tired of pretending to be pizza.
- **Chili pepper**: Two million on the angry scale.
- **Bell pepper**: Sweet. Until now.
- **Garlic**: Personally responsible for the vampire shortage.
- **Corn cob**: Heard about the popcorn. All ears.
- **Cabbage**: His brother was in that sauerkraut.
- **Leek**: Informs on everybody.
- **Toadstool**: Not a vegetable, and tired of the meetings.
- **Artichoke**: Has a heart. Good luck reaching it.
- **Cucumber**: Cool. Dangerously cool.

### Nightmares (9)

- **Screaming ghoul**: Has been screaming since Tuesday. Nobody dares ask.
- **Boulder brute**: Carries his own hill, in case there is none where he is going.
- **Giant spider**: Lives in the corner. The corner had no say in it.
- **Bat fiend**: Hangs around. Then does not.
- **Moss shambler**: Went into the swamp to think. That was in spring. Which spring is unclear.
- **Tentacle maw**: All mouth, no trousers.
- **Spined hound**: Good boy is a matter of opinion.
- **Fungus walker**: A fun guy, says the fungus. The guy has not been asked.
- **Wendigo**: Has your grandfather's voice and nobody's manners.

### The hive (12)

- **Bunker beetle**: A house that comes to visit you.
- **Crest stalker**: Has a very long head and very short patience.
- **Acid reaper**: Brings its own lunch, and dissolves yours.
- **Star floater**: Follows you. Slowly. Always.
- **Stalk-eyed toad**: Seven eyes, and none of them on the diet.
- **Needle wing**: The beak arrives first. The rest is a formality.
- **Ember behemoth**: Runs on coal and spite.
- **Cap strider**: Lovely shade under there. Nobody has come back to say so.
- **Gullet worm**: You are standing on it.
- **Rift hound**: Goes for walks. Not necessarily in this dimension.
- **Pod nest**: Do not knock.
- **Blade warden**: Hugs are off the table.

## Older types that make good enemies

In the Library before the monsters came:

- **Fantasy**: orc, goblin, dark elf, elf, dwarf, barbarian, rogue, wizard, demonkin, lizardfolk, barkskin, hedge witch, druid.
- **Undead & mutants**: zombie, infected, mutant brute, ghoul.
- **Eldritch**: cultist, high priest of the deep, fanatic, blind oracle, cult enforcer, skull-mask shaman, deep one, star spawn, mind eater, flesh horror, faceless watcher, possessed host, herald of the void, drowned hulk, drifting cephalopod.
- **People with bad intentions**: every soldier, pirate, bandit, knight and viking of the other groups.

## Ideas that fit today's body

Two arms, two legs, upright. In brackets: what is missing beyond a row of data.

### Bones and graves

- **Plague doctor, deceased**: finally sure about the diagnosis.
- **Skeleton bride and groom**: until death do us start.
- **Skeleton bard**: plays his own ribs. (rib xylophone)
- **Skeleton cook**: thinnest chef you will ever trust.
- **Skeleton diver**: brass helmet, no air needed.
- **Skeleton of an ogre, a dwarf, a goblin**: the same bones in other sizes.
- **Bone golem**: made from everybody. (new whole body)
- **Crypt keeper**: keys, lantern, no sense of humour.
- **Headless horseman, on foot**: lost the horse as well. (no head, pumpkin in the hand)
- **Grave digger**: works both directions.
- **Bog body**: leathery, peaceful, awake.
- **Hanged man**: pain in the neck. (rope)
- **Plague zombie with bells**: at least you hear him.
- **Drowned bride**: seaweed veil. (veil)
- **Ghost monk**: chants, off key.

### The north

- **Hrungnir, stone-hearted giant**: a head of stone, a shield under his feet.
- **Thrym**: stole a hammer to get a wife. Got the hammer.
- **Surtr**: ends the world. Has an appointment. (flaming greatsword)
- **Ægir's daughter**: nine sisters, nine kinds of wave.
- **Rán**: collects sailors with a net. (net)
- **Skadi's hunter**: skis, bow, frostbite. (skis)
- **Dökkálf assassin**: from the dark side of the hill.
- **Norn**: cuts the thread. Yours. (shears, spindle)
- **Gullveig, burned three times**: came back three times.
- **Myling**: a lost child's ghost that asks to be carried, and gets heavier.
- **Pesta**: the plague as an old woman. With a rake, some live. With a broom, nobody. (rake exists, broom exists)
- **Vættir of the farm**: small, grey, easily offended.
- **Tomte gone feral**: one porridge too few.
- **Draugr skald**: verses that last nine nights.
- **Draugr smith**: the hammer never stopped.
- **Draugr thrall**: carries, forever.
- **Loki's jailer**: holds the bowl. (snake)
- **Marmennill**: merman who laughs right before the bad news. (fish tail over the legs)
- **Askafroa, ash tree wife**: water her or else.
- **Skogsrå**: the forest's own landlady. Hollow back.
- **Trollkarl**: learned magic from trolls, and manners.

### Trolls, giants and small folk

- **Lava troll**, **snow troll**, **desert troll**, **sewer troll**: other places, other growth.
- **Armoured war troll**: somebody gave him a helmet. (huge armour exists by scaling)
- **Troll with a village on his back**: rent is low. (houses as a feature)
- **Three-headed troll**: committee. (third head)
- **Troll bride**: comes with a hill.
- **Fomorian**: one eye, one arm, all grudge.
- **Hill giant**, **cloud giant**, **swamp giant**.
- **Goblin with a bomb**, **goblin cavalry on foot**, **goblin tax collector**, **goblin in a stolen knight's helmet**, **goblin king's food taster**.
- **Deep dwarf**, **mad dwarf with a drill**, **iron-bearded dwarf king**.
- **Orc warlord**, **orc shaman**, **orc berserker**, **orc drummer**.
- **Spriggan**: guards ruins, grows when annoyed.
- **Boggart**: your socks. It was always him.
- **Tooth fairy, collections department**.

### Elves and people

- **Dark elf assassin, spider priestess, beastmaster**.
- **High elf who is simply very disappointed in you**.
- **Winter elf**, **blood elf**, **elf ghost**.
- **Bandit chief, poacher, highwayman, grave robber**.
- **Fallen paladin**, **inquisitor**, **blackguard**, **executioner**.
- **Necromancer**, **blood mage**, **hexer**, **alchemist with side effects**.
- **Cannibal chef**, **mad king**, **rat catcher with a flute**.

### Made things

- **Gold golem**: soft, vain, expensive.
- **Bone china golem**: do not drop. (new surface)
- **Snow globe golem**, **book golem**, **bread golem**, **candle golem** (drips), **scrap golem**, **rune stone golem**. (new whole bodies)
- **Flesh golem**: stitched, sad, strong.
- **Living armour**: nobody home. (body left out)
- **Clockwork knight**: wind him up at your own risk.
- **Tailor's dummy**: pins included.
- **Terracotta warrior**: one of eight thousand.
- **Gingerbread man**: run, run, as fast as you can. From him.

### Beasts on two legs

- **Bearded goat king**, **ram knight**, **badger bruiser**, **mole miner**, **hedgehog spearman**, **otter pirate**, **beaver engineer**, **walrus captain**, **moose jarl**. (new heads)
- **Frogfolk**, **toad witch**, **newt apprentice**, **turtle monk** (shell), **crocodile guard**, **snake priest**, **crab warrior** (claws).
- **Owl sage**, **vulture undertaker**, **rooster duellist**, **goose**. Just the goose. (new heads)
- **Jackal guard**, **cat burglar**, **lion champion**, **hyena matron**, **ape brawler**.
- **Mothman**, **mantis monk**, **beetle knight**, **fly prophet**. (insect heads and shells)
- **Wererat**, **werebear**, **wereboar**, **were-goose**.

### Folklore from elsewhere

- **Slavic**: Koschei the Deathless, domovoi, rusalka, vodyanoy, licho (one eye, bad luck), topielica, mamuna, płanetnik who herds clouds, wąpierz, bannik of the bathhouse, polevik, zmora.
- **Celtic**: dullahan, púca, leprechaun debt collector, selkie, sluagh, cailleach, bodach, far darrig.
- **Greek**: Medusa (snake hair), Charon, a fury, a siren, Talos, a colossus.
- **Egyptian**: Anubis guard, Sobek priest, ushabti, a pharaoh who overslept.
- **Japanese**: oni, tengu, kappa, yuki-onna, noppera-bō without a face, kasa-obake, Namahage.
- **Others**: chullachaki, golem of Prague, djinn, ifrit, rakshasa, jiangshi (hops), la Llorona, bunyip, tokoloshe, Krampus' apprentices.

### More vegetables with a grudge

- **Celery**: nobody's favourite. Knows it.
- **Asparagus** guard with spear (he is the spear), **courgette**, **parsnip**, **swede**, **kale** (thinks he is better than you), **spinach** strongman, **Brussels sprouts** (come in gangs), **peas** in a pod, **red onion** noble, **sweet potato** who is not sweet, **ginger** with too many arms, **horseradish**, **fennel**, **kohlrabi** from space, **lettuce** going bad, **pickle** back from the jar, **rotten tomato**, **jack-o'-lantern**, **avocado** with a heart of stone.
- **Fruit mercenaries**: pineapple in armour, banana duellist, lemon who got lemons, watermelon tank, grape swarm, coconut.
- **Mushroom clan**: chanterelle archer, morel mage, truffle king, puffball sapper, glowing cave cap.
- **Bosses**: the Compost King, the Great Pumpkin, Mother Potato (many eyes), the Salad (all of them at once).

## Ideas that need another skeleton

All animations are made for one skeleton with two arms and two legs. The spined hound, the giant spider and the bat fiend show how far it goes: the hound walks on its hands, the bat flies with its arms, and the spider's eight legs are extra bones that find the floor by themselves. Relatives of those three are now a new body on known movement. The rest would need new bones and new movement, a project of its own.

- **Four legs**: Fenrir, Garm, Sleipnir (eight), the nøkk as a horse, warg, dire wolf, hellhound, giant boar, cave bear, sabre-toothed cat, war goat, Tanngrisnir and Tanngnjóstr, giant rat, chimera, manticore, griffin, basilisk, kelpie, stag of the wild hunt, Cerberus, giant toad.
- **Two legs and a horse behind**: centaur, dullahan with his horse, goblin riding a boar.
- **No legs**: Jörmungandr, lindworm, giant snake, naga, lamia, Medusa as in the paintings, ghost trail with a tail that moves, giant leech, sandworm.
- **Wings that carry**: Níðhöggr, dragon, wyvern, Hræsvelgr, Huginn and Muninn, giant raven, phoenix, harpy that really flies, gargoyle in flight.
- **Many legs**: arachne, scorpion, centipede, giant crab, beetle, ant swarm, driders.
- **Many arms**: kraken, hekatoncheir, four-armed demon, living tree with branches for arms.
- **No shape at all**: slime, gelatinous cube, will-o'-the-wisp, living flame, swarm of rats or bats, mimic (a chest with teeth), floating eye, possessed cauldron, man-eating plant.

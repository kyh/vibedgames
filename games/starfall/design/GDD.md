# Starfall: game design document

## How to read this document

> For an agent building this game. Read Decided, Pitch, Terms, Technical, Scope and
> the milestone you are on, then the sections that milestone names.
>
> - **Skills:** names Vibedgames skills. Open the milestone's before you start it and
>   a section's when you reach that section: from your installed skills, the `skills`
>   tool, or `npx -y vibedgames@latest skills <name>`.
> - This document says what the game is. The skills say how to do it well. Where
>   they disagree, this document wins.
> - Decided is what the person chose: ask before changing it. Everything else is a
>   default: change it when play says so.
> - Change this file in the same change as the game.

The game is live, and this is what it does today. Every row in every table ships now, so the
tables have no milestone column. A line marked _(change)_ is proposed and not built.

## Decided

- The touch stick behaves like the one in Brawl Stars: it appears where the thumb lands, its
  base stays put until the thumb lifts, and nothing is drawn while no thumb is down. It is the
  one shared stick from `@vibedgames/gamepad`.

Nothing else is on record as the owner's choice. The rest of this document describes the build
as it is, and the parts that cost most to change are under Open questions. Move a line here
when the owner confirms it.

## Pitch

- **Hook**: dig for ore among 32 ships, turn it into a build of your own, and remember that everybody
  can hear you digging.
- **Feeling**: the player feels rich and nervous, because what they carry falls out when they die,
  because digging makes noise.
- **References**: _diep.io_ for levelling in an open arena, _Deep Rock Galactic_ for digging through
  rock, _Vampire Survivors_ for a build that grows wild. Different here: getting rich is loud, and
  living off those who dig is a path of its own.
- **Player and place**: anyone, on a laptop or a phone, for one round of ten minutes, or a part of it.
- **Pillars**: one stick and one trigger. Every gain can be taken. A build changes how you fly and
  not only how hard you hit.
- **Riskiest assumption**: that a newcomer finds the first shop within a minute and understands why to
  go back.
- Title: Starfall. Slug: `starfall.vibedgames.com`.

## Terms

| Term         | Meaning                                            |
| ------------ | -------------------------------------------------- |
| Ore          | Iron, lumen or core: money, and points             |
| Hold         | The ore you carry; it spills when you die          |
| Noise        | What digging makes; at the full mark a swarm comes |
| Swarm        | The enemies sent to whoever was too loud           |
| Shop         | A dock that sells skills                           |
| Path         | Gunner, Miner or Raider: the tree a ship goes down |
| Limb         | One half of a path, with a crown at the end        |
| Shield       | Your health; it comes back when left alone         |
| Beacon       | A place that pays those who hold it                |
| Salvaged gun | A gun picked up, for 20 s                          |
| Rival        | Another ship, a person or a bot                    |

## The loop

**Thirty seconds from the middle of a round.** 38 iron and 21 lumen: four lumen short of the next
skill. The noise is at two thirds. There is a vein of lumen in this rock, and one more minute of
digging would pay for two skills, but the map shows two ships turning toward you. You cut, you have
it, the rings round your ship go loud and a swarm is on its way. Shop or fight? You fly for the shop, the swarm
behind, and one of the two ships in front of you. You let the swarm meet it.

**How a round ends.** After ten minutes the most points win. The last minute is called out. Death costs
2.5 s and your hold, and never your skills. The next round follows the recap after 6 s.

**Skills:** `game-balance` → "Core loop construction", `onboarding` → "Failure & retry",
"Session shape"

## Controls and feel

| Action     | Keys                 | Touch | Gamepad     | What it does, with numbers                   | The feel it is after   |
| ---------- | -------------------- | ----- | ----------- | -------------------------------------------- | ---------------------- |
| Fly        | Mouse                | Drag  | Left stick  | 300 px/s, with some slide                    | Light, never on rails  |
| Shoot, dig | Click or Space, held | Hold  | RT, A       | Four shots a second; the same shot cuts rock | Rock gives way         |
| Buy        | Arrows and Enter     | Tap   | D-pad and X | At a shop, safe for 2 s                      | A click and a new ship |

The camera looks straight down and is centred on the ship.

The moment that has to feel best is the first shot after a skill: it must look and sound like another
ship. Aim pays too: OVERCHARGE is four times a normal shot for whoever waits a second.

**Skills:** `game-feel`, `gamepad`

## Rules and systems

### Ore

Iron is worth 1 point, lumen 3, core 8. Deeper and further out is better ore. Dead enemies drop some.

### Noise

Digging makes you loud: a bare ship is at full noise after 34 s, a strong one after 13. Past half, others
see you on their maps. At full a swarm comes. It fades within 11 s, from a second and a half after you
stop. Digging in one place for ever is the lazy way, and this is the answer to it.

### Death

All ore spills for others to take; SMUGGLER keeps half. Skills stay.

### Shield

100, back to full in 1.5 s once 2.5 s have passed without a hit. 2 s of safety after coming back.

### Beacons

From 90 s, and at least 180 s apart, a beacon charges for 8 s and then pays 3 points a second for 40 s
to whoever holds its 420 px alone, with 40 more at the end.

### The Dreadnought

It comes at 6 minutes 45 when the arena is busy and at least four people are there.

### Rivals

Bots dig, shop, carry grudges, come and go. They fill the arena when people are few.

**Skills:** `game-balance` → "Cost & power curves", `references/fair-fights.md`

## Content

### Skills

A path has two skills in its trunk, then a limb of three, then one of two crowns. Each step has one
price: 25 iron; 35 iron; 40 iron and 10 lumen; 40 iron and 25 lumen; 45 lumen and 10 core; 55 lumen
and 30 core. Selling the ship pays half back.

| Path   | Trunk                                                                   | Limb                       | Its three skills                                                                                             | Crowns (one)                                                                         |
| ------ | ----------------------------------------------------------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| Gunner | TWIN GUNS: two shots. FRONT PLATE: half damage ahead                    | Marksman: few, big         | PIERCER: shots go through. OVERCHARGE: wait 1 s for 4×. LONGSHOT: 1.6× from afar                             | LOCK-ON: shots home. WARHEAD: charged shots explode, after 0.7 s                     |
|        |                                                                         | Storm: shots everywhere    | TAIL GUNS: also fires back. RICOCHET: shots bounce. DRONE: fights and digs with you                          | SHRAPNEL: kills burst, a third gun. HAILSTORM: up to 1.7× the rate in 2 s            |
| Miner  | TRACTOR: pulls ore, digs twice as fast. PATCHWORK: ore mends the shield | Excavator: deep            | BORER: shots drill. REFINERY: every third iron turns to lumen. WIDE BIT: cuts half as much again             | MOTHERLODE: two for one. DEMOLITION: a charge every 3 s of fire                      |
|        |                                                                         | Juggernaut: through it all | RAM: hits at speed. HEAVY SHIELD: 140. BREACH: flies through rock                                            | SHOCKWAVE: shield 200, rams blast. REFLECTOR: shield 200, throws shots back          |
| Raider | AFTERBURNER: 25% faster. SMUGGLER: half the hold is safe                | Ghost: unseen              | CLOAK: gone 2 s after the last shot. PHASE: slips one big hit every 8 s. AMBUSH: first shot from cloak 3×    | PHANTOM: a kill cloaks again. LAST GASP: low shield cloaks for 3 s, every 20 s       |
|        |                                                                         | Pirate: rob the rich       | HUNTER: arrows to full holds and core. PLUNDER: hits knock ore out. LEECH: 18 shield a kill, 40 from a pilot | FRENZY: faster for 5 s after a kill. CLEAN SWEEP: pulls all ore for 4 s after a kill |

### Enemies

Health is at the start of a round. Lancers, splitters, wardens and hives toughen as it goes on, up to
2.6 times at the end.

| Enemy       | What it asks of the player         | Health                   | Damage               | Tell              | Points | Drops           |
| ----------- | ---------------------------------- | ------------------------ | -------------------- | ----------------- | ------ | --------------- |
| Drone       | Aim                                | 20                       | 30 a shot            | 0.4 s             | 5      | 1 iron          |
| Wasp        | Lead it; it circles                | 25                       | 25, three at a time  | Its orbit         | 12     | Iron            |
| Lancer      | Step aside                         | 160                      | 80 in the charge     | 0.6 s, then 0.7 s | 20     | 2 lumen         |
| Splitter    | Keep room for its three children   | 240                      | 35 on touch          | Slow              | 16     | Lumen           |
| Sniper      | Break its line                     | 35                       | 55                   | 0.9 s of aim      | 14     | Iron            |
| Warden      | Hit it while it vents, for 1.4 s   | 520, a fifth counts else | 40, lobbed           | 0.7 s             | 28     | Lumen           |
| Hive        | Go in and end it                   | 500                      | Two more every 4.2 s | 0.65 s            | 24     | Lumen           |
| Dreadnought | All who are near, through 3 phases | 14,000 and 3,500 a pilot | 70 lance, 60 touch   | 0.6 to 1.1 s      | 600    | Core, 8 times 4 |

A pilot is worth 45 points and their hold.

### Pick-ups

26 salvaged guns last 20 s and are stronger for a Gunner. Kinds: straight (Tiny Beam, Blaster, Laser,
Railgun, Drill, Phase Lance, Mirror), spread (Scatter, Flak, Plasma Cone, Plasma Storm), seeking
(Homing, Cluster, Seeker Swarm), lightning (Arc, Tesla Aura, Chain Reactor), blasts (Explosion Beam,
Nova, Supernova, Mines), and odd ones (Glaive, Ricochet, Sentry, Singularity, Graviton Well). Their
numbers are `WEAPONS_SPECIAL` in `src/shared/constants.ts`.

| Booster   | Effect                   | Lasts |
| --------- | ------------------------ | ----- |
| Overdrive | Fires half as fast again | 15 s  |
| Nitro     | 40% faster               | 15 s  |
| Repair    | Full shield              | Once  |
| Twin      | A second ship at 60%     | 20 s  |
| Magnet    | Pulls drops from 260 px  | 25 s  |
| Salvage   | Double ore               | 20 s  |

| Shield module, 20 s | Effect                               |
| ------------------- | ------------------------------------ |
| Overshield          | 75 more                              |
| Reflect             | Throws shots back, 12 shield each    |
| Ram                 | 60 damage by flying into things      |
| Phase               | Slips a hit of 40 or more, 25 shield |
| Siphon              | Kills fill it, to 130                |
| Aegis               | Comes back after 1.4 s, and faster   |
| Bulwark             | 35% of damage from the front         |
| Leech field         | Drains enemies within 240 px         |

| Arena     | What it tests             | Contents                                                  | Landmark          | Length |
| --------- | ------------------------- | --------------------------------------------------------- | ----------------- | ------ |
| The field | How deep, and how far out | Rock with three ores, shops, a calm middle and wild edges | The shops' lights | 10 min |

**Skills:** `level-design` → "Waves & arenas", `game-balance` → "Reward scheduling & loot"

## Progression

| Part of a round | What is new                                                        |
| --------------- | ------------------------------------------------------------------ |
| 0 to 1 min      | Three rocks beside you, drones and wasps, 25 iron, the first skill |
| 1 to 4 min      | Lancers and snipers, a path, the first beacon                      |
| 4 to 7 min      | Wardens and hives, a limb, core; the Dreadnought at 6:45           |
| 7 to 10 min     | Crowns, full holds, and the last minute                            |

- Two rounds differ by path and limb (twelve ends), by the rock, and by the others.
- A first-time player has met every enemy in one round, and every path in three.
- Skills and ore end with the round.

**Skills:** `game-balance` → "Feedback loops & prestige", "Reasons to come back"; `onboarding` →
"Difficulty curve"

## The first minute

1. One button, and you are in the arena. Three small rocks drift beside you.
2. Shooting a rock drops iron, and flying near takes it. Early enemies are drones, which die to one shot.
3. An arrow with a distance shows the nearest shop all the time. The first skill costs 25 iron.
4. The shop shows three first skills in two or three words each. The ship changes at once.
5. Digging sends rings out from the ship, which turn colour when others can hear it.

**Skills:** `onboarding`

## Look

- **Style**: Neon, on black.
- **Place and hour**: an asteroid field in deep space.
- **View**: straight down.
- **Palette**: copper, teal and violet for the three ores, a colour for each path, warm colours for
  enemies. White is you.
- **Readable at a glance**: your ship, shots aimed at you, ore, the rings of noise.
- **Never**: a glow that covers a shot.

**Skills:** `art-style`, `vector-art`, `vfx`

## Assets

None to make: ships, rock, effects and sounds are code, over one background picture.

## Sound

- **Music**: changes its mode with the danger, on a beat that fights drive.

| Event                    | Sound                    | Priority |
| ------------------------ | ------------------------ | -------- |
| Your shot, by gun        | One for each kind of gun | 1        |
| You are hit; shield low  | A crack; a warning       | 1        |
| Full noise, swarm coming | An alarm                 | 1        |
| Ore taken                | A note that climbs       | 2        |
| Skill bought             | A rise                   | 2        |
| Beacon, Dreadnought      | Calls                    | 2        |

**Skills:** `audio`

## Screens and HUD

Title → arena → recap → arena, with the shop as a panel over play. In play: shield and hold near the
ship, noise as rings round it, the clock and the best five at the top, the minimap (140 px) and arrows at the edge
of the screen.

The game starts muted, with a speaker on the title and in the pause menu and no mute key. Escape
pauses, and there is no pause button on screen during play
([library rules](../../README.md#conventions)).

**Skills:** `game-ui`

## Playing together

Up to 32 in one arena, everyone for themselves; anyone can come and go at any time. Bots fill it when
it is thin. A ship further than 2400 px away is not sent at all. Without a server it is you and the
bots after 4 s. More in the [README](../README.md#netcode).

**Skills:** `multiplayer` → "Quick match, lobbies, private rooms", "Bots that fill a lobby"

## Technical

- **Engine**: Phaser 4. Port 5185.
- **Devices**: a laptop and a mid-range phone (default).
- **Test states**: `active-play`, `?seed=`, `?offline=1`.
- **Unusual**: 32 ships, 80 enemies and rock that can be cut anywhere, all shared.

**Skills:** `phaser`, `playtest` → "The diagnostics contract", `ship-ready`

## Scope

- **First release**: as above, live.
- **Later**: teams of four _(change)_; fewer salvaged guns that differ more _(change)_.
- **Not in this game**: upgrades that last beyond a round, a hangar, a story, private rooms.

**Skills:** `finish-it` → "The cut list"

## Milestones

### M0: live today

- **Proof:** `pnpm --filter @repo/starfall test`, and `test:online` with a party server running.

### M1: a stranger buys a skill in the first minute

- **Build:** nothing new. Test the live build, then repair what the newcomer stumbles on.
- **Skills:** `game-review`, `onboarding`, `game-ui`.
- **Proof:** a fresh agent buys its first skill within 90 seconds of its first flight, and after one
  round can say what noise does and what it loses on dying.
- **If it fails:** the first rocks hold exactly 25 iron and a shop stands in sight of the start.

### M2: every path is worth it

- **Build:** bot rounds with each of the twelve ends in equal numbers, kept in `tools/`.
- **Skills:** `game-balance`.
- **Proof:** the average score of each end is within 25% of the mean, and a bot that digs only near the
  middle ends in the lower half.

## Open questions

| Question                                          | Default today | Gets expensive after |
| ------------------------------------------------- | ------------- | -------------------- |
| Should skills end with the round?                 | Yes           | M2                   |
| 26 salvaged guns, or a dozen?                     | 26            | M2                   |
| A flat round of ten minutes, or an endless arena? | Ten minutes   | M2                   |
| Friends in one arena by link?                     | No            | M2                   |

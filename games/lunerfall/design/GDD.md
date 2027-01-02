# Lunerfall: game design document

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

The choices of the old one-page SPEC are carried into the sections below. They were written as a
compass, so they are defaults.

## Pitch

- **Hook**: a fast platform fight on one wide shrine-land, where the moon is the clock: stay alive until
  it sets, then do it again, worse.
- **Feeling**: the player feels light and deadly, because a stomp gives back the jump, because enemies
  die in one or two hits, and so does a careless hero.
- **References**: _TowerFall Ascension_ for movement, the dash and the stomp; _Vampire Survivors_ and
  _Risk of Rain_ for pressure that climbs with the clock; _Hades_ and _Dead Cells_ for relics and
  unlocks. Different here: one map without doors, which turns into the next world in place.
- **Player and place**: someone who likes a hard arcade game, at a laptop or a controller, for 5 to 15
  minutes, alone or with a friend.
- **Pillars**: one life. The moon is the clock. Movement is the best weapon.
- **Riskiest assumption**: that a newcomer survives the first two nights and uses the dive.
- Title: Lunerfall. Slug: `lunerfall.vibedgames.com`.

## Terms

| Term     | Meaning                                                                   |
| -------- | ------------------------------------------------------------------------- |
| Night    | The fight, until the moon sets                                            |
| Dawn     | The end of a night: what is left burns, and the run's earnings are banked |
| Calm     | The pause at the shrine                                                   |
| Shrine   | The middle of the map, with the spring and three relics                   |
| Rift     | Where enemies step out                                                    |
| Omen     | What makes this night different                                           |
| Relic    | A power for this run, lost on death                                       |
| Shards   | Money in a run                                                            |
| Moondust | Money that stays, for heroes and the forge                                |
| Forge    | Upgrades that stay                                                        |
| Chain    | Kills close together, which multiply the score                            |
| Elite    | A coloured enemy that is stronger                                         |
| Biome    | The world for five nights                                                 |

## The loop

**Thirty seconds from the middle of a run.** Night 6, two hearts. A piece of the moon has landed on the
left ledge, and it burns out soon. Between you and it stand a warden with its shield and two archers.
Leave it, or dash through? You double jump over the shield, dive on it, and the stomp gives the jump
back. An arrow comes, you cut it out of the air, and reach the piece: a heart. Behind you a bomber has
lit its fuse. You hit it into the archers.

**How a run ends.** Hearts reach 0. Nobody wins: the score is kills times the chain, and the nights
survived. The results screen shows the relics, the nights and the moondust earned.

**Skills:** `game-balance` → "Core loop construction", `onboarding` → "Failure & retry",
"Session shape"

## Controls and feel

| Action  | Keys    | Touch     | Gamepad    | What it does, with numbers                                | The feel it is after |
| ------- | ------- | --------- | ---------- | --------------------------------------------------------- | -------------------- |
| Move    | A, D    | Stick     | Left stick | 236 px/s                                                  | Immediate            |
| Jump    | Space   | JUMP      | A          | Twice in the air; 0.1 s late and 0.11 s early still count | Springy              |
| Dash    | Shift   | DASH      | B          | 500 px/s for 0.15 s, safe for 0.18 s, again after 0.45 s  | Through, not around  |
| Attack  | J, X    | ATK       | X          | A combo of three, by hero                                 | Snap                 |
| Drop    | S       | Down      | Down       | Falls through a platform                                  | None                 |
| Dive    | S and J | Down, ATK | Down, X    | Straight down; wider the further you fall                 | A meteor             |
| Special | K       | SP        | Y          | One for each hero                                         | The hero's signature |
| Buy     | Hold S  | Hold down | Hold down  | At a relic; anywhere else it calls the night              | On purpose           |

Jumping off a wall, landing and stomping all give the double jump back. Running past a relic never buys
it. The camera leads the run and leans toward the crowd.

The moment that has to feel best is the stomp: a stop, a flash, and up again. One enemy gives one
stomp; four in a row without landing is mastery.

**Skills:** `game-feel` with `references/movement-recipes.md` for the jump and the dash, `gamepad`

## Rules and systems

### Hearts

Four. Blows take one. From night 6 an elite takes two, from night 11 a boss too, and in every world after
that all blows take one more. The game says so when the world turns.

### Nights

A night lasts 34 s and 4 more for each, at most 62. It comes in surges of 14 s and thins at the end. At
most 26 enemies live at once, a few attack at a time, and nothing attacks from off screen. Every blow
glints first.

### Calm

28 s, with one drink and up to three relics. The first calm is 10 s and sells nothing. Hoarding shards is
the lazy way, and prices rise each night and with each relic owned, by 17%.

### Falling moon

Pieces fall during the night with a relic, a heart or shards, and burn out if nobody comes. They pull a
hiding player out of their corner.

### Bosses

Every fifth night a boss holds the moon up until it dies. Then the map turns into the next world.

### Bank

Each dawn banks the run's moondust, so a closed tab costs only the night in progress.

**Skills:** `game-balance` → "Cost & power curves", `references/fair-fights.md`

## Content

| Hero       | For the player who   | Blows of the combo | Special                          | Again after | Moondust |
| ---------- | -------------------- | ------------------ | -------------------------------- | ----------- | -------- |
| Axion      | Starts here          | 1, 1, 2            | Smash round him, 3 damage        | 4 s         | Free     |
| Reaper     | Likes reach          | 2, 2, 3, slow      | A leap and spin, 3 damage        | 5 s         | Free     |
| Riven      | Wants speed          | 1, 1, 2, very fast | A blink of 78 px, safe for 0.3 s | 2.6 s       | 20       |
| Mooni      | Wants to last        | 2, 2, 3            | Heals one heart                  | 9 s         | 35       |
| Salamander | Wants fire from afar | Fists, short       | A wave of flame, 2 damage        | 2.2 s       | 45       |

| Enemy       | What it asks of the player             | First night    | Health | Speed             | Tell                             |
| ----------- | -------------------------------------- | -------------- | ------ | ----------------- | -------------------------------- |
| Warrior     | Hit first                              | 1              | 2      | 78                | 0.42 s                           |
| Spearman    | Step past its charge, don't hang above | 2              | 2      | 66, 235 charging  | 0.42 s, and turns its point up   |
| Moth        | Jump on it when it sinks               | 3              | 1      | 74, 270 swooping  | 0.55 s                           |
| Archer      | Cut its arrows, climb to it            | 4              | 1      | 62                | 0.46 s                           |
| Bomber      | Hit it into the crowd                  | 4              | 1      | 104               | A fuse of 0.62 s                 |
| Warden      | Get behind it, or dive on it           | 6              | 4      | 48                | 0.6 s, and a shield              |
| Stormcaller | Keep moving                            | 6              | 2      | 54                | 0.95 s, and a mark on the ground |
| The Fallen  | A duel, for its relic                  | 4, in the Hunt | 26     | 118, 430 charging | 0.5 s                            |

Each says its line once, on the first night it steps out. Elites come from night 4, 5% more likely each
night, up to 32%: Armored (pale blue, half as much health again, takes 45%), Swift (yellow, 1.7 times as
fast, a little weaker), Brutal (red, more health and half as hard again).

| Night | World       | Boss           | What it asks      | Its words                        |
| ----- | ----------- | -------------- | ----------------- | -------------------------------- |
| 5     | Moonwood    | Pyrelord       | Jump the flames   | JUMP THE FLAMES IT THROWS        |
| 10    | Emberdeep   | Ember Colossus | Don't stand still | EMBERS FALL WHERE YOU STAND      |
| 15    | Frostvault  | Rimewarden     | Move with the ice | THE ICE MARCHES                  |
| 20    | Venomhollow | Rotcaller      | Watch the ground  | IT ROTS AWAY AND RISES UNDER YOU |
| 25    | Voidsanctum | Void Sovereign | Watch its hands   | MIND ITS HANDS                   |

A boss's health grows with the world and with the build it meets. At half health it is faster.

Every night but the first and the boss nights has one. They come in shuffled order, the Hunt and Thunder
Night from night 4.

| Omen          | What it changes                             | Crowd |
| ------------- | ------------------------------------------- | ----- |
| Blood Moon    | More of them, and richer                    | ×1.7  |
| The Hunt      | The Fallen comes for you after 7 s          | ×0.7  |
| Moon Shower   | Craters hold shards                         | ×0.95 |
| Thunder Night | Lightning hits everyone: lure them under it | ×0.9  |
| The Vigil     | Light the far beacon or the night runs long | ×0.85 |

| Relic             | Does                                                     | Shards | Kind      |
| ----------------- | -------------------------------------------------------- | ------ | --------- |
| Fury Brand        | 30% more damage                                          | 22     | Common    |
| Vigor Charm       | One heart more                                           | 24     | Common    |
| Ward Stone        | Shrugs off 22% of hits                                   | 26     | Common    |
| Leech Sigil       | One kill in ten heals a heart                            | 30     | Common    |
| Mending Moss      | One heart at dawn                                        | 28     | Common    |
| Lodestone         | Loot flies to you, 10% more shards                       | 18     | Common    |
| Comet Heel        | Dives shock, 60% stronger                                | 28     | Common    |
| Quake Heel        | Stomps shake the ground                                  | 26     | Common    |
| Mirror Moon       | Swings send arrows back                                  | 24     | Common    |
| Chain Spark       | Blows arc to another                                     | 44     | Rare      |
| Moon Edge         | 60% more damage                                          | 40     | Rare      |
| Assassin's Mark   | 20% more crits, half as strong again                     | 46     | Rare      |
| Fortune Coin      | Half as many shards again                                | 34     | Rare      |
| Blood Pact        | 12% more damage for each heart missing                   | 42     | Rare      |
| Moonwell          | One heart more, and one at dawn                          | 44     | Rare      |
| Phantom Step      | The dash cuts                                            | 44     | Rare      |
| Crescent Edge     | The last blow throws a wave                              | 46     | Rare      |
| Crow Feather      | A third jump                                             | 38     | Rare      |
| Twin Moons        | Two blades circle you                                    | 48     | Rare      |
| Glass Moon        | 120% more damage, one heart less                         | 58     | Legendary |
| Executioner       | 25% more crits, twice as strong                          | 62     | Legendary |
| Berserker's Heart | 80% more damage, one kill in eight heals, one heart less | 66     | Legendary |
| Phoenix Ember     | One heart more, two at dawn                              | 60     | Legendary |
| Tempest Crown     | Double arcs, dives twice as strong                       | 64     | Legendary |
| Full Orbit        | Three more moons                                         | 66     | Legendary |
| Thunderfall       | A dive calls four bolts                                  | 62     | Legendary |
| Tenfold Star      | Every tenth kill of a chain bursts                       | 60     | Legendary |
| Last Ember        | Once a night, survive at one heart                       | 64     | Legendary |

| Map         | What it tests                     | Contents                                                                                                                                                                                                                          | Landmark   |
| ----------- | --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| Shrine-land | Where to stand, and when to leave | 174 × 48 tiles without doors: the shrine, and four of nine districts (bridges, canopy, chasm, cliffs, hollow, pagoda, shaft, undercroft, ziggurat), shuffled and mirrored by seed; springs, and spikes that kill what you lure in | The shrine |

Every ledge can be reached and left.

**Skills:** `level-design` → "Waves & arenas", `game-balance` → "Cost & power curves"

## Progression

| Nights   | What is new                                                      |
| -------- | ---------------------------------------------------------------- |
| 1 to 5   | A new enemy nearly every night, elites, the first omens and boss |
| 6 to 10  | Warden and stormcaller, elites take two hearts, Emberdeep        |
| 11 to 15 | Bosses take two hearts, a full build                             |
| 16 on    | Everything is dearer, until you fall                             |

- Runs differ by districts, omens, relics, and hero.
- A first-time player has met every common enemy by night 6, and the worlds only over many runs.

| Forge      | Each step          | Steps | Moondust              |
| ---------- | ------------------ | ----- | --------------------- |
| Vitality   | One heart more     | 3     | 30, then 26 more each |
| Honed Edge | 10% more damage    | 4     | 22, then 20 more each |
| Warding    | Shrugs off 8% more | 3     | 26, then 24 more each |
| Fortune    | 15% more moondust  | 3     | 20, then 22 more each |

Moondust, heroes, forge and best score are kept in the browser.

**Skills:** `game-balance` → "Feedback loops & prestige", "Reasons to come back"; `onboarding` →
"Difficulty curve"

## The first minute

1. The title shows your warrior, Solo, Co-op and Versus, and Play.
2. Ten seconds of calm. Cards ask for one thing at a time and go when it is done: MOVE, JUMP, JUMP
   AGAIN, ATTACK, DASH, DROP, SPECIAL, DIVE.
3. The first warrior steps out where the player can see it, and two hits end it.
4. The first night is 38 s with warriors only.
5. The first dawn burns what is left, and shards lie about for the first shopping.

**Skills:** `onboarding`

## Look

- **Style**: Pixel art. Small neon warriors against near-black stone with teal and magenta edges,
  torii gates, shrines and lanterns.
- **Place and hour**: night, and a moon that crosses the sky and is the clock.
- **View**: from the side.
- **Palette**: one accent for each world. A figure reads because the night behind it is lighter than it is,
  and never by an outline.
- **Readable at a glance**: your hero, whose turn it is to attack (a glint), a piece of the moon.
- **Never**: a boss that is a bigger hero, or that is drawn by a script.

**Skills:** `art-style`, `pixel-art-direction`, `vfx`

## Assets

None to make. Heroes are the Luneblade pack, and new minions are cut from it (`tools/foe-sheets.py`).
Bosses are from Penusbmic's DARK Series, in the game's greys and one accent (`tools/boss-sheets.py`).
That pack's licence doesn't let it into the repository. The five skylines are painted in code.

## Sound

- **Music**: drums and synth, by night and by calm.

| Event             | Sound                        | Priority |
| ----------------- | ---------------------------- | -------- |
| Blow, kill, stomp | A slice, a crack, a bounce   | 1        |
| You are hit       | A low hit, and all goes dull | 1        |
| An enemy winds up | A tick with the glint        | 1        |
| Piece of the moon | A fall, then a hum           | 2        |
| Dawn, boss, world | One motif each               | 2        |
| Bought            | A bell                       | 2        |

**Skills:** `audio`

## Screens and HUD

Title (heroes, forge, controls) → run → results → run. In play: hearts and special top left; the moon and
the night on top; shards; score and chain; arrows to the partner and the beacon.

The game starts muted, with a speaker on the title and in the pause menu and no mute key. Escape
pauses, and there is no pause button on screen during play
([library rules](../../README.md#conventions)).

**Skills:** `game-ui`

## Playing together

Two players, by code or link. Co-op shares the map, night, hearts and boss; a fallen partner can be
revived. Versus is a duel to three in an arena of its own. Both see, hear and read the same moments. Your
own hero wears an arrow. A third person reads "Room full". If someone leaves, what they earned is
already banked.

**Skills:** `multiplayer` → "Quick match, lobbies, private rooms", "Bots that fill a lobby"

## Technical

- **Engine**: Phaser, with a platformer controller of its own at a fixed step. Port 5192.
- **Devices**: a laptop, a controller, a mid-range phone in landscape (default).
- **Test states**: `active-play`, `?demo=1`, `?hero=`, `?night=N`.
- **Unusual**: enemies plan their climb over the same ledges as the player.

**Skills:** `phaser`, `playtest` → "The diagnostics contract", `ship-ready`

## Scope

- **First release**: as above, live.
- **Later**: one seed a day for everyone _(change)_; a stronger story of what the shrine is _(change)_.
- **Not in this game**: rooms with doors, a win, inventory, more than two players.

**Skills:** `finish-it` → "The cut list"

## Milestones

### M0: live today

- **Proof:** `pnpm --filter @repo/lunerfall test`, and `test:online` with a party server running.

### M1: a stranger reaches the third night

- **Build:** nothing new. Test the live build, then repair what the newcomer stumbles on.
- **Skills:** `game-review`, `onboarding`, `game-feel`.
- **Proof:** a fresh agent sees night 3 within three runs, stomps and dives on purpose, and can say what
  killed it. A scripted hero who stands at the shrine and swings falls before night 4.
- **If it fails:** the dive gets its own lesson on a practice dummy in the first calm.

### M2: the same night for everyone _(change)_

- **Build:** a daily run: one seed, one hero, one try, and the score as a line to copy.
- **Skills:** `game-balance`, `game-ui`.
- **Proof:** two browsers get the same districts, omens and relics on one day, and others the next.

## Open questions

| Question                                    | Default today | Gets expensive after |
| ------------------------------------------- | ------------- | -------------------- |
| No win, or an ending after night 25?        | No win        | M2                   |
| Should the forge make runs easier for ever? | Yes, 13 steps | M2                   |
| Does co-op share its hearts?                | Yes           | M2                   |
| One life for a whole run?                   | Yes           | M1                   |

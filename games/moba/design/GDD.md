# Ancients of Eldermoor: game design document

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

The files `heroes.json`, `map.json`, `tech.json` and `assets.json` in this folder are older planning
data (levels, mana, other unit counts). Where they differ from this document, this document is right.

## Decided

- The touch stick behaves like the one in Brawl Stars: it appears where the thumb lands, its
  base stays put until the thumb lifts, and nothing is drawn while no thumb is down. It is the
  one shared stick from `@vibedgames/gamepad`.

Nothing else is on record as the owner's choice. The rest of this document describes the build
as it is, and the parts that cost most to change are under Open questions. Move a line here
when the owner confirms it.

## Pitch

- **Hook**: a MOBA without the homework: aim your own shots, buy strength for the whole match at one
  counter, and bring down the giant that guards their castle.
- **Feeling**: the player feels their team getting stronger, because every crystal and boss pays
  everybody, because there are no levels or items to fall behind on.
- **References**: _Dota 2_ for lanes, towers and an ancient; _Battlerite_ for aimed shots on WASD;
  _Brawl Stars_ for reading it at a glance. Different here: a boss in the middle and one at each
  castle, and team gold in place of farming.
- **Player and place**: someone curious about MOBAs, at a laptop or on a phone, for one match of
  about 13 minutes.
- **Pillars**: nobody falls behind alone. Every boss attack is drawn on the ground first. No menu
  needs reading during a fight.
- **Riskiest assumption**: that a newcomer knows where to go next at every moment of a 13-minute
  match.
- Title: Ancients of Eldermoor. Slug: `moba.vibedgames.com`.

## Terms

| Term          | Meaning                                                    |
| ------------- | ---------------------------------------------------------- |
| Radiant, Dire | The two teams, left and right                              |
| Wave          | Three melee creeps and one ranged, sent down each lane     |
| Siege creep   | The heavy creep in every fourth wave                       |
| Crystal       | A rock that pays team gold when shot down: amber or storm  |
| Armory        | The counter at your base that sells tiers                  |
| Team gold     | An amount that every hero on the team gets in full         |
| Tier          | One step of an Armory line; five each, and three of Arcana |
| Grimhorn      | The neutral boss in the centre                             |
| Might         | Extra damage for the whole team                            |
| Guardian      | The giant knight at each castle gate; killing theirs wins  |

## The loop

**Thirty seconds from the middle of a match.** You have 380 gold, and the next Firepower costs 400. A storm crystal stands between the two river crossings, and two of theirs are walking toward
it. You could fight for its 150, or push the top lane with the siege creep that has just arrived,
because their tower is at a third. You hit the crystal with a long shot, they come out, and your
lane pushes by itself. The tower falls. Grimhorn is back in twenty seconds, and now they have to
choose.

**How a match ends.** Kill the enemy Guardian. Towers fall in order: the outer tower of a lane, then
its inner one, then either base tower, and only then can the Guardian be hurt. Bot matches take 12 to 16 minutes, 13 on average. Death costs 7 s at first and up to
30 later.

**Skills:** `game-balance` → "Core loop construction", `onboarding` → "Failure & retry",
"Session shape"

## Controls and feel

| Action        | Keys               | Touch                   | Gamepad         | What it does, with numbers              | The feel it is after   |
| ------------- | ------------------ | ----------------------- | --------------- | --------------------------------------- | ---------------------- |
| Move          | WASD, arrows       | Left thumb              | Stick, d-pad    | 290 to 320 px/s by hero                 | Light on the feet      |
| Aim, fire     | Mouse, left click  | ✛: drag aims, tap picks | Right stick, RT | The hero's basic attack, held to repeat | Mine to hit or miss    |
| Abilities     | Q E F R            | Buttons, drag to aim    | X Y B RB        | Cast at the cursor                      | Each one a clear shape |
| Dash          | Space, right click | Dash button, drag       | A, LB           | A short burst out of a marked area      | Out just in time       |
| Armory        | V, at base         | ARMORY                  | Select          | Buys a tier for yourself                | A quick stop           |
| Walk home     | B                  | None                    | None            | Walks back to base                      | None                   |
| Scores, guide | Tab, G             | SCORES                  | Start           | The table, and what the abilities do    | None                   |

The camera looks down at an angle and follows the hero.

The moment that has to feel best is stepping out of a Guardian's strike as it lands and answering.
An ability that catches two enemies is worth two; a basic attack only ever hits what it is aimed at.

**Skills:** `game-feel`, `gamepad`

## Rules and systems

### Gold

Everyone starts with none and earns 1.5 a second. Crystals, Grimhorn and towers pay the whole team. A
creep pays 28 to 75 to the hero who finishes it, and a hero kill 150, with half shared out among
those who helped. Standing at base is the lazy way, and it pays 1.5 a second.

### The Armory

Five lines. Each tier costs more, so spreading out is cheaper and going deep is stronger.

### Lanes

A wave leaves every 30 s from the 15th second, and every fourth has a siege creep.

### Bosses

Grimhorn first stands up at 150 s and returns 210 s after a death. It pays 300 team gold and 15%
Might for 90 s. The Guardian has 6500 health, 9 armour and strikes for 120. Each boss attack is
marked on the ground before it lands.

### Ultimates

Their cooldowns run at 60% of the numbers below, and a hero kill takes another 10 s off,
an assist 5.

**Skills:** `game-balance` → "Cost & power curves", `references/fair-fights.md`

## Content

Cooldowns are at ranks 1 to 4, and 1 to 3 for the ultimate. Every
ability starts at rank 1, and only Arcana raises it.

| Hero                           | Role               | Health | Damage | Range | Speed | Armour |
| ------------------------------ | ------------------ | ------ | ------ | ----- | ----- | ------ |
| Sir Garran the Ironvow         | Tank, opens fights | 660    | 48     | 90    | 290   | 4      |
| Vesper the Duskblade           | Assassin           | 520    | 52     | 95    | 320   | 2      |
| Aelwyn Stormcaller             | Ranged             | 480    | 46     | 520   | 300   | 1      |
| Grix the Emberhex              | Mage               | 500    | 40     | 320   | 300   | 1      |
| Fizzle Boomtinker              | Breaks buildings   | 560    | 44     | 120   | 305   | 2      |
| Old Bramblecask the Brewkeeper | Healer             | 600    | 38     | 95    | 295   | 3      |

| Hero        | Q                                                    | E                                                            | F                                                              | R (ultimate)                                                                  |
| ----------- | ---------------------------------------------------- | ------------------------------------------------------------ | -------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Garran      | Shield Bash: a charge that stuns, 11–8 s             | Oathguard: shield and armour, hurts melee attackers, 16–13 s | Banner of Resolve: allies near move and heal faster, always on | Unbreaking Vow: makes all near attack you and takes little from them, 90–70 s |
| Vesper      | Shadowstep: blink, next attack hits harder, 9–6 s    | Fanned Daggers: a cone that slows, 8–6.5 s                   | Bloodthirst: attacks heal and speed up, always on              | Death Waltz: strikes one hero many times, untouchable, 75–55 s                |
| Aelwyn      | Piercing Shot: goes through a whole line, 7–5.5 s    | Hunter's Mark: one hero takes more damage, 14–11 s           | Windfoot: faster feet and bow, hits slow, 16–10 s              | Storm Volley: a held rain of arrows, 100–80 s                                 |
| Grix        | Fireball: bursts in an area, 6–4.5 s                 | Cinder Trail: burning ground that slows, 12–9 s              | Flashfire: burns those near, stronger spells, 18–12 s          | Conflagration: a late, huge firestorm, 90–70 s                                |
| Fizzle      | Lob Dynamite: more against buildings, 7–5.5 s        | Proximity Mines: hidden, slow on burst, 9–6 s                | Powder Keg: next attacks splash, 15–12 s                       | Demolition Run: a sprint that ends in a stun, 100–80 s                        |
| Bramblecask | Restoring Brew: heals at once and over time, 8–6.5 s | Hex Bottle: silences and slows, 16–13 s                      | Warding Keg: shields and armour for allies near, 18–15 s       | Last Call: a zone that heals fast, 110–90 s                                   |

| Armory line | Each tier gives                 | Costs                   | Competes with              |
| ----------- | ------------------------------- | ----------------------- | -------------------------- |
| Firepower   | +10% damage                     | 150, 250, 400, 600, 900 | Arcana                     |
| Vitality    | +90 health                      | 120, 220, 360, 540, 800 | Bulwark                    |
| Swift Boots | +5% speed                       | 100, 180, 300, 460, 680 | Everything: it never kills |
| Arcana      | +1 rank on every ability        | 450, 800, 1200          | Two tiers of anything else |
| Bulwark     | +3 armour, +4% magic resistance | 140, 240, 380, 560, 820 | Vitality                   |

| Objective     | What it asks of the player   | Health                 | Pays                              | Returns after | How many |
| ------------- | ---------------------------- | ---------------------- | --------------------------------- | ------------- | -------- |
| Amber crystal | A detour                     | 520                    | 60 team gold                      | 40 s          | 6        |
| Storm crystal | A fight                      | 1100                   | 150 team gold                     | 70 s          | 2        |
| Grimhorn      | The whole team, for a minute | 5200, and 180 a minute | 300 team gold, 15% Might for 90 s | 210 s         | 1        |
| Guardian      | Read and step out            | 6500                   | The match                         | Never         | 1 a team |

| Creature         | What it asks of the player | Health | Damage | Range | Gold     | Comes          |
| ---------------- | -------------------------- | ------ | ------ | ----- | -------- | -------------- |
| Melee creep      | Finish it for the gold     | 280    | 19     | 70    | 28 to 40 | 3 a wave       |
| Ranged creep     | Reach past the front       | 170    | 24     | 380   | 34 to 46 | 1 a wave       |
| Siege creep      | Stop it before the tower   | 420    | 40     | 200   | 60 to 75 | Every 4th wave |
| Small camp beast | A snack between waves      | 240    | 20     | 80    | 20 to 28 | See below      |
| Large camp beast | Only when healthy          | 720    | 36     | 95    | 55 to 72 | See below      |

Camps open at 60 s: two small (two small beasts, back after 70 s), two medium (a large and a small,
80 s) and two large (a large and two small, 90 s). Beasts gain 12 health a minute.

| Tower          | Health | Pays the one who fells it | Pays everyone on that team |
| -------------- | ------ | ------------------------- | -------------------------- |
| Outer, in lane | 1050   | 150                       | 100                        |
| Inner, in lane | 1500   | 190                       | 140                        |
| Base (two)     | 1000   | 60                        | 40                         |

| Map       | What it tests                 | Contents                                        | Landmark                     | Length       |
| --------- | ----------------------------- | ----------------------------------------------- | ---------------------------- | ------------ |
| Eldermoor | Push, or fight for the middle | Two islands, two lanes, towers, crystals, camps | Grimhorn's ring, the castles | 12 to 16 min |

**Skills:** `level-design` → "Genre contracts", `game-balance` → "Reward scheduling & loot"

## Progression

| Part of a match | What is new                                                   |
| --------------- | ------------------------------------------------------------- |
| 0 to 2.5 min    | Lanes, amber crystals, the first tiers                        |
| 2.5 to 6 min    | Grimhorn, storm crystals, siege creeps, the first towers fall |
| 6 to 10 min     | Third and fourth tiers; Arcana                                |
| 10 min on       | Base towers and the Guardian; deaths cost up to 30 s          |

- Two matches differ by the heroes on both sides and who wins Grimhorn first.
- A first-time player has met everything but the other heroes in one match.
- Nothing is unlocked or kept but the settings.

**Skills:** `game-balance` → "Feedback loops & prestige", "Reasons to come back"; `onboarding` →
"Difficulty curve"

## The first minute

1. The menu shows one hero at a time with its four abilities. PLAY VS BOTS is one press.
2. The match starts on your own lane, with the wave leaving at 15 s to follow.
3. An amber crystal stands by the lane: the first gold anyone shoots for.
4. The first 100 to 150 gold comes after about a minute, and the Armory's button lights up.
5. Every boss attack is drawn first. Grimhorn's, at 150 s, teach the Guardian's.

**Skills:** `onboarding`

## Story and characters

Two castles claim the same pair of islands, and each has an old knight at its gate. That is all the
story there is, and nothing in the match stops to tell it. Heroes speak through their looks only.

## Look

- **Style**: Pixel, with real depth: jointed 3D bodies drawn on one coarse grid with an ink outline.
- **Place and hour**: green islands, teal water, clear day.
- **View**: 3D from above at an angle.
- **Palette**: blue for your side, red for theirs, amber and violet for the two crystals. Marked
  ground is a boss about to strike.
- **Readable at a glance**: your hero, marked ground, towers' reach.
- **Never**: a sprite at another pixel size than the rest. Effects alone are drawn at full size.

**Skills:** `art-style`, `pixel-art-direction`, `vfx`

## Assets

All made and in `public/assets`: units, buildings, terrain, effects, spell sheets, portraits,
showcase pictures. Nothing new to make for M1. Ask before spending.

## Sound

- **Music**: 84 beats a minute, in four moods that follow the match; a win has its own ending.

| Event                      | Sound                  | Priority |
| -------------------------- | ---------------------- | -------- |
| Your hit, your ability     | By weapon and spell    | 1        |
| You are hurt               | A dull blow            | 1        |
| Boss warning               | Warn                   | 1        |
| Tower or hero falls        | A collapse; a bell     | 2        |
| Gold, tier bought, refused | Coins, a rise, a knock | 3        |
| Steps, dash                | Soft                   | 4        |

**Skills:** `audio`

## Screens and HUD

Menu → match → result → menu. In play: health and the four abilities at the bottom, gold and the
Armory button, both teams' score and the clock at the top, the minimap in a corner, and the notice
ribbon. On a phone the ability buttons circle the ✛.

The game starts muted, with a speaker on the title and in the pause menu and no mute key. Escape
pauses, and there is no pause button on screen during play
([library rules](../../README.md#conventions)).

**Skills:** `game-ui`

## Playing together

Four against four. Online players go into the same room until it has eight; a ninth starts the next
one. `?room=` makes a private one. Bots fill the rest and take over a leaver. A dropped player's seat
is kept while they reconnect. Without a server the match is against bots after 8 s.

**Skills:** `multiplayer` → "Quick match, lobbies, private rooms", "Bots that fill a lobby"

## Technical

- **Engine**: three.js for the battlefield, Phaser 4 for the HUD and input. Port 5182.
- **Devices**: a laptop and a mid-range phone in landscape (default).
- **Test state**: `active-play`, with `?hero=`.
- **Unusual**: two engines on one picture. Pointer, overlays and minimap share
  `src/three/projection.ts`.

**Skills:** `threejs`, `phaser`, `playtest` → "The diagnostics contract", `ship-ready`

## Scope

- **First release**: as above, live.
- **Later**: a marker that names the next goal _(change)_; matches of 8 minutes _(change)_.
- **Not in this game**: levels, mana, items, item recipes, ranked play.

**Skills:** `finish-it` → "The cut list"

## Milestones

### M0: live today

- **Proof:** `pnpm --filter @repo/moba test`. `node tools/siege-smoke.mts 4` ends every match between
  11.6 and 15.8 minutes.

### M1: a stranger always knows where to go next _(change)_

- **Build:** one line and one marker on the map for the next goal: the crystal by the lane, the
  Armory when a tier can be paid, Grimhorn when he stands, the weaker tower, the Guardian.
- **Skills:** `onboarding`, `game-ui`, `game-review`.
- **Proof:** asked every two minutes, a fresh agent can name what it is going for and why, in a whole
  match. It buys a tier before minute three.
- **If it fails:** the map loses a lane and the match goes to 8 minutes.

### M2: both sides win as often

- **Build:** nothing new; 40 bot matches with mixed teams.
- **Skills:** `game-balance`.
- **Proof:** each side wins 40% to 60%, and no hero is on the winning side more than 60% of the time.

## Open questions

| Question                                              | Default today                           | Gets expensive after            |
| ----------------------------------------------------- | --------------------------------------- | ------------------------------- |
| Is 13 minutes right for a browser visitor?            | Yes                                     | M1                              |
| Boss Siege as the only way to play?                   | Yes                                     | M1                              |
| Can the old JSON planning files in this folder go?    | Kept                                    | Any time                        |
| How does this differ from Battle Arena for a visitor? | Two teams and castles against six alone | Before either gets more content |

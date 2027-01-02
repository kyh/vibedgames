# Paper Rush: game design document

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

- **Hook**: steal a flag in a world folded from paper, as one of ten heroes who each move their own
  way, three against three.
- **Feeling**: the player feels like the one who made it, because the flag ends up in their hands,
  because whoever holds it is hunted by three.
- **References**: _Team Fortress 2_ for capture the flag with heroes, _Overwatch_ for two powers and a
  gun each, _Paper Mario_ for the paper. Different here: small courts where the flags stand 48 m
  apart, so a run is ten seconds.
- **Player and place**: one person with two bots beside them, at a laptop or on a phone, for one
  match of up to four minutes.
- **Pillars**: the flag is always worth more than a kill. A hero is a way to move first and a gun
  second. Everything is paper.
- **Riskiest assumption**: that running with the flag among bots feels like a team at work.
- Title: Paper Rush. Slug: `paper-rush.vibedgames.com`.

## Terms

| Term     | Meaning                                                            |
| -------- | ------------------------------------------------------------------ |
| A, B     | Your flag stand (blue) and theirs (red)                            |
| Steal    | Taking the flag from its stand                                     |
| Capture  | Touching your stand with their flag while yours is home: one point |
| Return   | Touching your own dropped flag                                     |
| Shift, E | The two powers of a hero                                           |
| Armour   | A short time in which shots do much less                           |
| Court    | One map                                                            |

## The loop

**Thirty seconds from the middle of a match.** It is 1–1. Your tank has gone in at their gate and two
of them have turned to it. You take the roof, drop behind the stand, and grab the flag: two seconds of
armour. The short way home is the middle, where their sniper looks. The long way is the alley, and the
mark at the top of the screen says your own flag has just been taken. You go by the middle, because
you need to meet the thief. Dash, two shots, their carrier drops your flag and you touch it on the
way past.

**How a match ends.** First to three captures, or the lead after 240 s. Level means sudden death. The
result offers the same again, another hero or another court.

**Skills:** `game-balance` → "Core loop construction", `onboarding` → "Failure & retry",
"Session shape"

## Controls and feel

| Action    | Keys           | Touch                     | Gamepad     | What it does, with numbers                        | The feel it is after |
| --------- | -------------- | ------------------------- | ----------- | ------------------------------------------------- | -------------------- |
| Move      | WASD           | Left thumb                | Left stick  | 6.1 to 8.5 m/s by hero                            | Fast and light       |
| Look      | Mouse, arrows  | Drag the right side       | Right stick | Aim; speed can be set in Pause                    | Steady               |
| Fire      | Left click     | Target button, held, drag | RT          | The hero's gun; 1.45 times the damage to the head | Paper tears          |
| Jump      | Space          | Jump                      | A           | Onto low walls                                    | A hop                |
| Reload    | R              | Reload                    | X           | 1.1 to 1.65 s                                     | A fold and a click   |
| Power one | Shift          | Centre button             | B           | The hero's way to move or to live                 | My trick             |
| Power two | E, right click | Centre button             | Y           | The hero's way to turn a fight                    | Now                  |

The view is first person, with the gun and hands in paper.

The moment that has to feel best is the steal: the armour, the music of it, and three heads turning.
A careful runner who looks first gets home; a straight run through the middle rarely does.

**Skills:** `game-feel` with `references/movement-recipes.md` for the jump and the dash, `gamepad`

## Rules and systems

### The flag

Taking it gives 2 s of armour. Falling drops it where you stood. Your own side returns it by touch, or
it goes home after 12 s. You can't capture while yours is away. Guarding your own flag for four
minutes is the lazy way: it ends level, and sudden death still asks for a capture.

### Health

It returns at 18 a second after 4.5 s without a hit. Four packs on each court heal 90 and come back
after 10 s. Armour lets 22% through. A fallen hero is back in 4 s.

### Teams

Every team has one runner or marksman, one tank and one support. The five bots get different heroes
from the rest of the ten.

**Skills:** `game-balance` → "Cost & power curves", `references/fair-fights.md`; `3d-action` →
`references/enemies.md`

## Content

| Hero  | Role     | Health | Speed | Gun                   | Damage           | Magazine | Shots a second | Reload, s |
| ----- | -------- | ------ | ----- | --------------------- | ---------------- | -------- | -------------- | --------- |
| Kite  | Runner   | 175    | 8.2   | Carbine               | 16               | 28       | 12             | 1.25      |
| Vex   | Runner   | 165    | 8.5   | Needle SMG            | 12               | 36       | 15             | 1.15      |
| Volt  | Runner   | 180    | 8     | Arc gun               | 18               | 24       | 10             | 1.35      |
| Wisp  | Marksman | 160    | 7.4   | Longshot rifle        | 106              | 6        | 1.3            | 1.5       |
| Rook  | Tank     | 275    | 6.2   | Scatter cannon        | 10 pellets of 12 | 7        | 1.5            | 1.55      |
| Flint | Tank     | 295    | 6.1   | Rivet gun             | 56               | 10       | 2.6            | 1.65      |
| Tide  | Tank     | 260    | 6.5   | Reef cannon           | 14 pellets of 7  | 9        | 1.9            | 1.6       |
| Bloom | Support  | 200    | 7.3   | Pulse rifle           | 42               | 14       | 3.7            | 1.1       |
| Pulse | Support  | 195    | 7.2   | Beat rifle, in threes | 20               | 30       | 15 in a burst  | 1.45      |
| Sol   | Support  | 210    | 7.1   | Sun blaster           | 33               | 16       | 4.8            | 1.3       |

| Hero  | Shift                                  | Back in, s | E                                                        | Back in, s |
| ----- | -------------------------------------- | ---------- | -------------------------------------------------------- | ---------- |
| Kite  | Slipstream: a dash ahead               | 4          | Razor Wing: seeks a foe and hits again on its way back   | 7          |
| Vex   | Blink: up to 7 m ahead                 | 5          | Siphon: drains foes within 8 m                           | 8          |
| Volt  | Overdrive: reloads, and faster for 3 s | 7          | Chain Bolt: jumps between three foes                     | 8          |
| Wisp  | Backflip: a vault backward             | 5          | Eagle Eye: 45% more damage for 4 s                       | 10         |
| Rook  | Hard Shell: blocks 78% for 3 s         | 9          | Shockwave: throws foes back                              | 7          |
| Flint | Battering Ram: hurts and knocks aside  | 6          | Reforge: restores up to 120                              | 10         |
| Tide  | Undertow: pulls foes from up to 10 m   | 7          | Riptide: hurts and slows those near for 3 s              | 9          |
| Bloom | Sky Hop: a leap over cover             | 5          | Regrowth: heals the team within 9 m                      | 8          |
| Pulse | Upbeat: allies near are faster for 4 s | 8          | Resupply: reloads the team, its other powers 3 s sooner  | 11         |
| Sol   | Halo: armour for allies near, 2 s      | 10         | Sunbeam: heals the worst hurt ally in sight by up to 135 | 7          |

| Court         | What it tests             | Contents                                        | Landmark        |
| ------------- | ------------------------- | ----------------------------------------------- | --------------- |
| Fold District | A straight rooftop run    | A low wall in the middle, towers at the corners | The centre wall |
| Lotus Gate    | Going round               | A temple in the middle, winding lanes, gardens  | The temple      |
| Skyport 09    | Crossing a watched runway | Cargo in steps, long lines of sight             | The runway      |

Each is 38 × 58 m, with the flags 48 m apart and 4 packs, for 240 s.

**Skills:** `level-design` → "Waves & arenas"

## Progression

- Nothing changes in a match but the score and the clock.
- Two matches differ by your hero, your court and the five heroes dealt to the bots.
- A first-time player has met every rule in one match, every court in three, and every hero in ten.
- Look speed, motion and sound are settings. Nothing is unlocked.

**Skills:** `game-balance` → "Feedback loops & prestige", "Reasons to come back"; `onboarding` →
"Difficulty curve"

## The first minute

1. The ten heroes stand in a grid, each with its role. Play is always ready.
2. You start at A, and a mark names B with its distance: the goal is a place to run to.
3. Nobody is in sight for the first seconds, so moving and looking come first.
4. The first fight is at the middle, with two friends beside you.
5. Stealing shows where home is. Being dropped shows who did it and brings you back in 4 s.

**Skills:** `onboarding`

## Look

- **Style**: Comic, as folded and printed paper.
- **Place and hour**: rooftops, a temple garden and an airfield, in clear daylight.
- **View**: 3D, first person.
- **Palette**: blue is yours, red is theirs, on cream paper. Nobody's hero carries the other colour.
- **Readable at a glance**: who holds a flag, which team a hero is on, from 40 m away.
- **Never**: metal that looks like metal. Everything is paper with ink and screen dots.
- Low motion cuts camera movement, muzzle flashes and speed lines.

**Skills:** `art-style`, `art-direction`, `vfx`

## Assets

All made: ten rigged heroes on one skeleton with ten clips each, weapons, courts, portraits, three
typefaces. Ask before spending on more.

## Sound

There is no music.

| Event                 | Sound                     | Priority |
| --------------------- | ------------------------- | -------- |
| Your shot and hit     | By gun                    | 1        |
| Flag taken or dropped | A call, one for each side | 1        |
| Capture, win          | A rise                    | 1        |
| Power used            | One for each power        | 2        |
| Reload, jump, back in | Small paper sounds        | 3        |

**Skills:** `audio`

## Screens and HUD

Hero (grid or 3D) and court → match → result → match or hero. Help and Pause open over it. In play:
both scores and the clock on top with the state of each flag, a mark on the next goal, health and
shots at the bottom, and both powers with their fill.

The game starts muted, with a speaker on the title and in the pause menu and no mute key. Escape
pauses, and there is no pause button on screen during play
([library rules](../../README.md#conventions)).

**Skills:** `game-ui`

## Technical

- **Engine**: three.js. Port 5199. No account and no server.
- **Devices**: a laptop, and a mid-range phone in landscape (default).
- **Test states**: `menu`, `active-play`.
- **Unusual**: ten different bodies on one skeleton, with hands that must stay on ten different guns.

**Skills:** `threejs`, `playtest` → "The diagnostics contract", `ship-ready`

## Scope

- **First release**: as above, live.
- **Later**: online play, three against three _(change)_; bot levels _(change)_.
- **Not in this game**: weapon pick-ups, skins, ranks, other modes than flags.

**Skills:** `finish-it` → "The cut list"

## Milestones

### M0: live today

- **Proof:** `pnpm --filter @repo/paper-rush test`.

### M1: a stranger captures a flag

- **Build:** nothing new. Test the live build, then repair what the newcomer stumbles on.
- **Skills:** `game-review`, `onboarding`, `level-design`, `3d-action`.
- **Proof:** a fresh agent says within 30 seconds that it has to fetch the red flag and bring it home.
  It captures one in its first two matches. A scripted player that never leaves its stand wins fewer
  than one match in three.
- **If it fails:** bots of your team open the way and call for you to take the flag.

### M2: bots for beginners and for experts _(change)_

- **Build:** three levels, by how late bots react, how well they aim and how they go for the flag.
- **Skills:** `game-balance`, `3d-action`.
- **Proof:** the same scripted player wins about 80%, 50% and 20% of 30 matches.

## Open questions

| Question                               | Default today            | Gets expensive after |
| -------------------------------------- | ------------------------ | -------------------- |
| Should it be playable online?          | No, alone with five bots | M2                   |
| Ten heroes, or fewer that differ more? | Ten                      | M2                   |
| Should bots have levels?               | No                       | M2                   |
| Should the game have music?            | No                       | M2                   |

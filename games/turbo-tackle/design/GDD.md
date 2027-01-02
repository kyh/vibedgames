# Turbo Tackle: game design document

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

- **Hook**: two rocket cars, one ball and 90 seconds: score by driving into it, in soccer,
  basketball or volleyball.
- **Feeling**: the player feels fast and a little out of control, because the car slides and flies,
  because the ball only goes where the car's nose sends it.
- **References**: _Rocket League_ for cars and a ball, _NBA Jam_ for short matches with a scoring
  show, _Mario Tennis_ on the SNES for its pixel perspective. Different here: three sports with the
  same car, on one screen, with a friend beside you.
- **Player and place**: two people on one sofa, or one against the CPU, for a couple of two-minute
  matches.
- **Pillars**: the same car in every sport. A friend can join without an account or a link. Every
  goal is a show.
- **Riskiest assumption**: that somebody who has never played _Rocket League_ hits the ball where
  they meant to in their first match.
- Title: Turbo Tackle. Slug: `turbo-tackle.vibedgames.com`.

## Terms

| Term         | Meaning                                             |
| ------------ | --------------------------------------------------- |
| Boost        | Fuel, 0 to 100, for going faster and for flying     |
| Pad          | A gold plate on the ground that gives 40 boost      |
| Air dash     | A second jump in the air: a burst in one direction  |
| Powerslide   | Holding the slide key to swing the rear out         |
| Ball cam     | A camera that keeps the ball in view                |
| Sudden death | The time after 90 s when level: the next point wins |

## The loop

**Thirty seconds from the middle of a soccer match.** It is 1–1 with 40 seconds left. The ball
bounces off the far wall and red is closer. You could race for it with boost and arrive with an
empty tank, or swing by the gold pad and defend. You take the pad. Red's shot comes high. You jump,
hold boost to climb, and dash into it with the nose turned to the corner. The ball crosses the
field, goes in and explodes, and red's car flies across the court. The replay slows down as it goes.

**How a match ends.** After 90 seconds of play the higher score wins, and level goes to sudden
death. Volleyball also ends at 7 points. The result offers a rematch and another arena.

**Skills:** `game-balance` → "Core loop construction", `onboarding` → "Failure & retry",
"Session shape"

## Controls and feel

| Action     | Keys (blue / red)               | Touch              | Gamepad      | What it does, with numbers                                           | The feel it is after |
| ---------- | ------------------------------- | ------------------ | ------------ | -------------------------------------------------------------------- | -------------------- |
| Drive      | W S / ↑ ↓                       | Drag up, down      | RT, LT       | 92 units a second forward, 48 in reverse                             | A heavy toy          |
| Steer      | A D / ← →                       | Drag sideways      | Stick, d-pad | Turns less the faster you go                                         | Plan the corner      |
| Powerslide | E / `/`                         | Drag hard sideways | X            | Turns harder and lets the rear slip                                  | Rubber on grass      |
| Boost      | Left Shift, click / Right Shift | Hold Boost         | B            | 140 units a second; drains 34 a second, comes back at 11 after 0.6 s | A shove in the back  |
| Jump       | Space, right click / Enter      | Jump               | A            | Up to 21 units, or 28 when flying with boost held                    | A hop, then flight   |
| Air dash   | Jump again while steering       | Jump again         | A again      | 176 units a second for 0.16 s, once a jump                           | The hit              |
| Ball cam   | C                               | Camera button      | Y            | Follows the ball                                                     | None                 |
| Wide view  | V                               | Camera button      | LB           | Switches to a low view behind the car                                | None                 |

The camera looks down across the court at an angle and keeps car and ball in view without turning.

The moment that has to feel best is the hit that scores. It is paid for by speed: a dash sends the
ball off almost twice as fast as cruising into it (176 against 92).

**Skills:** `game-feel` with `references/movement-recipes.md` for the jump and the dash, `gamepad`

## Rules and systems

### Boost

A tank starts at 70. Empty it takes 9 s to refill alone, or a pad. A new boost needs at least 8 in
the tank. Holding it always is the lazy way, and it leaves nothing to fly with.

### The three sports

One car and one field of 800 × 480. The ball weighs differently in each: gravity 395 in soccer, 300
in basketball, 205 in volleyball.

### Bumps

Cars shove each other at 80% of their closing speed. Nobody is destroyed. Parking in front of your
own goal is allowed, and a lobbed ball beats it.

### After a point

The ball explodes and throws cars within 380 units, harder the closer they are. A slow replay runs,
which any player can skip. Then both cars go back to their starts.

**Skills:** `game-balance` → "Cost & power curves"

## Content

| Arena      | What it tests                                                 | How a point is made                                                                                           | Landmark           | Length           |
| ---------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------ | ---------------- |
| Soccer     | Aim along the ground                                          | The ball in a goal 128 wide                                                                                   | The goals          | 90 s             |
| Basketball | Speed and line: a shot lofts itself when it is fast and aimed | The ball down through a hoop 42 high                                                                          | The hoops          | 90 s             |
| Volleyball | Being there first                                             | The ball down on the far side of a net 30 high; serves swap after every point, and go by themselves after 6 s | The landing marker | 90 s or 7 points |

| CPU level | Aim error, units | Looks ahead | Reacts after | Speed | Uses boost |
| --------- | ---------------- | ----------- | ------------ | ----- | ---------- |
| Easy      | 22               | 0.05 s      | 0.23 s       | 72%   | 8%         |
| Normal    | 12               | 0.14 s      | 0.14 s       | 88%   | 32%        |
| Hard      | 5                | 0.22 s      | 0.075 s      | 100%  | 64%        |

| Pickup   | Effect   | Cost                                  |
| -------- | -------- | ------------------------------------- |
| Gold pad | 40 boost | The detour; it is empty for 4 s after |

**Skills:** `level-design` → "Genre contracts"

## Progression

- Inside a match only the clock and the score change.
- Between matches the players choose: another sport, another level, another opponent.
- A first-time player has met everything in about seven minutes, a match of each sport.
- Nothing is unlocked. The game doesn't try to bring one player back tomorrow; a friend does.

**Skills:** `game-balance` → "Feedback loops & prestige", "Reasons to come back"; `onboarding` →
"Difficulty curve"

## The first minute

1. The title offers 1 Player and 2 Players, then the arena, then (alone) the CPU level, with Normal
   ready to press.
2. Both cars start pointed at the ball, so holding the gas is the first hit.
3. The first touch shows that the nose decides where the ball goes.
4. Running out of boost comes within ten seconds and makes the gold pads interesting.
5. The first goal teaches the rule, and the replay shows how it happened.

**Skills:** `onboarding`

## Look

- **Style**: Pixel, from a 3D scene drawn at 480 × 270.
- **Place and hour**: a full stadium at dusk.
- **View**: 3D, high and at an angle, with a low view to switch to.
- **Palette**: blue and red belong to the teams and gold to the pads. Flames take the team's colour.
- **Readable at a glance**: the ball and its shadow, which car is yours, where the ball will land.
- **Never**: smooth edges, or a HUD off the pixel grid.
- Reduced motion drops shake, speed zoom, trails, confetti, explosions and replays.

**Skills:** `art-style`, `art-direction`, `pixel-art-direction`, `vfx`

## Assets

All made and in `public/`: title art, lettering, three court pictures, the trailer's music. Nothing
new to make for M1. Ask before spending.

## Sound

- **Music**: one bundled loop under the whole match. It does not change with the score.

| Event                       | Sound                | Priority |
| --------------------------- | -------------------- | -------- |
| Ball hit                    | Thump, by speed      | 1        |
| Goal                        | A long falling blast | 1        |
| Boost held                  | Jet hum              | 2        |
| Jump, dash, pad             | Short chirps         | 2        |
| Cars bump                   | Crunch               | 2        |
| Kick-off, sudden death, end | Horn                 | 2        |
| Kick-off countdown          | Tick                 | 3        |

**Skills:** `audio`

## Screens and HUD

Title → arena → CPU level → match → result. Controls and the trailer open from the title. The HUD
has the score and the clock at the top, each player's boost at their own side, and the landing
marker on the court. In landscape two players split the screen left and right; on an upright phone
red sits opposite blue.

The game starts muted, with a speaker on the title and in the pause menu and no mute key. Escape
pauses, and there is no pause button on screen during play
([library rules](../../README.md#conventions)).

**Skills:** `game-ui`

## Playing together

Two people on one device, with keys, pads or touch. There is no online play. A single pad drives
red, so blue keeps the keyboard; with two, the first drives blue.

**Skills:** `gamepad`

## Technical

- **Engine**: three.js. Port 5200.
- **Devices**: a laptop and a mid-range phone, either way up (default).
- **Test states**: `soccer`, `basketball`, `volleyball`, `active-play`, `shot`, `last-second`,
  `overtime`, `aerial`, `breakaway`.
- **Unusual**: the simulation runs at 120 steps a second, whatever the screen does.

**Skills:** `threejs`, `playtest` → "The diagnostics contract", `ship-ready`

## Scope

- **First release**: as above, live.
- **Later**: online 1v1 _(change)_; a short cup against three CPU cars _(change)_.
- **Not in this game**: more than two cars, car upgrades, weapons, full-length matches.

**Skills:** `finish-it` → "The cut list"

## Milestones

### M0: live today

- **Proof:** `pnpm --filter @repo/turbo-tackle test`.

### M1: a stranger hits the ball where they meant to

- **Build:** nothing new. Test the live build, then repair what the newcomer stumbles on.
- **Skills:** `game-review`, `onboarding`, `game-feel`.
- **Proof:** a fresh agent knows the goal and the boost within 30 seconds, and scores in its first
  match against Easy. In each sport a scripted car that only drives straight at the ball loses to
  Normal more often than it wins.
- **If it fails:** the ball is drawn a little toward the line of the car's nose, strongest on Easy.

### M2: two friends who aren't in one room _(change)_

- **Build:** an online match of one against one, with the CPU taking over for anyone who leaves.
- **Skills:** `multiplayer`, `game-ui`, `playtest`.
- **Proof:** two browsers finish a match with the same score at 80 ms of lag each way.

## Open questions

| Question                                           | Default today       | Gets expensive after |
| -------------------------------------------------- | ------------------- | -------------------- |
| Should it be playable online?                      | No, one device only | M2                   |
| Three sports, or one made deeper?                  | Three               | M2                   |
| Is the high camera right as the first view?        | Yes                 | M1                   |
| Should there be anything to win over many matches? | No                  | M2                   |

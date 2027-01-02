# Kapow!: game design document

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

- The look comes from the owner's reference clip (December 2026): a comic-book toon look, written
  down in [`art/LOOK.md`](../art/LOOK.md).

- The touch stick behaves like the one in Brawl Stars: it appears where the thumb lands, its
  base stays put until the thumb lifts, and nothing is drawn while no thumb is down. It is the
  one shared stick from `@vibedgames/gamepad`.

Nothing else is on record as the owner's choice. The rest of this document describes the build
as it is, and the parts that cost most to change are under Open questions. Move a line here
when the owner confirms it.

## Pitch

- **Hook**: 64 kids, one board and bombs that blow in a cross: trap the others, don't trap
  yourself, and be the last one standing.
- **Feeling**: the player feels clever and then panics, because their own bomb closes the way out,
  because a blast hits whoever set it too.
- **References**: _Bomberman_ for bombs and crates, _Fall Guys_ for a crowd that thins out, _Tetris
  99_ for the size. Different here: the whole board is one place with 64 on it, and it falls away.
- **Player and place**: anyone, on a laptop or phone, for one or two rounds of about two minutes.
- **Pillars**: one button. Every death can be read beforehand on the floor. Every round ends by
  itself.
- **Riskiest assumption**: that somebody knocked out in the first 20 seconds of a 64-player round
  starts the next one.
- Title: Kapow! Slug: `kapow.vibedgames.com`.

## Terms

| Term         | Meaning                                                        |
| ------------ | -------------------------------------------------------------- |
| Kid          | One fighter, a person or a bot                                 |
| Blast        | The cross of fire a bomb makes                                 |
| Reach        | How many cells a blast goes each way                           |
| Danger tiles | The red dots that show where a set bomb will reach             |
| Drop         | A pick-up left by a crate or a knocked-out kid                 |
| The pink     | The rings of blocks that fall from the edge inwards            |
| Final square | The 5 × 5 cells in the middle where the pink stops for a while |
| Sudden death | The last rings falling, down to one cell                       |

## The loop

**Thirty seconds from the middle of a round.** 21 kids are left and the chip says the pink falls in
three seconds. You have three bombs and a reach of four. A crate ahead may hold a flame; a kid in
green stands behind it with one way out. You set a bomb at the mouth of their corridor instead, and
red dots fill it. They set one too, and now the dots cover your side as well. You have 2.4 seconds
to turn the corner. You do; they don't. Four drops fly out, right beside the cells that start to
glow pink.

**How a round ends.** The last kid standing wins. If the last ones go together, the one with more
knockouts wins, and level is a draw. A round takes two minutes, and 145 s at most. The next starts
9 s after the result, or at once with NEW ROUND when you are alone and out.

**Skills:** `game-balance` → "Core loop construction", `onboarding` → "Failure & retry",
"Session shape"

## Controls and feel

| Action | Keys         | Touch        | Gamepad      | What it does, with numbers                                     | The feel it is after     |
| ------ | ------------ | ------------ | ------------ | -------------------------------------------------------------- | ------------------------ |
| Move   | WASD, arrows | Drag         | Stick, d-pad | 3.6 cells a second, 6.35 with five bolts; slides round corners | Never stuck on a corner  |
| Bomb   | Space        | 💣           | A            | Sets a bomb underfoot; it blows after 2.4 s                    | A small plop, then dread |
| Pause  | Escape       | Page's Pause | Start        | Pause menu; the round goes on                                  | None                     |

The newest direction held wins. The camera looks down steeply, 15 cells across, and starts wide.

The moment that has to feel best is a chain: blasts that set each other off 0.07 s apart, each with
its starburst and word. A bomb set at a dead end takes a kid; the same bomb in the open takes none.

**Skills:** `game-feel`, `gamepad`

## Rules and systems

### Bombs

A blast goes two cells each way at first, burns for 0.6 s, stops at walls, opens the first crate it
meets and sets off any bomb it touches. It knocks out anyone in it, the owner too. Waiting behind
walls is the lazy way to live, and the pink ends it.

### Drops

34% of crates leave a drop, and a knocked-out kid scatters up to four of theirs. A blast burns any
drop that lies in it, so the bomb that makes the prize can also destroy it.

### The pink

From 38 s a ring falls every 4.2 s, speeding up to 2.4 s. Cells glow for 3 s first. It holds at the
final square for 20 s, then a ring falls every 8 s to the last cell.

### Bots

Bots fill every seat nobody holds. They open crates, run from blasts and hunt.

**Skills:** `game-balance` → "Cost & power curves", `references/fair-fights.md`

## Content

| Obstacle | What it asks of the player | Numbers                      | Tell                                    | First appears |
| -------- | -------------------------- | ---------------------------- | --------------------------------------- | ------------- |
| Blast    | Leave the cross            | 2.4 s fuse, reach 2 to 8     | Red dots; they flash for the last 0.6 s | At once       |
| Chain    | Read two crosses as one    | 0.07 s apart                 | Dots of both bombs                      | At once       |
| The pink | Move inwards               | Every 4.2 to 2.4 s           | Pink glow for 3 s; the chip counts      | 38 s          |
| Walls    | Plan a way round           | Vents, chimneys, water, pads | Taller or sunk                          | At once       |

| Drop  | Effect                     | Start | Most             | Chance                            |
| ----- | -------------------------- | ----- | ---------------- | --------------------------------- |
| Bomb  | One more at once           | 1     | 7                | 34% a crate, for any of the three |
| Flame | One more cell of reach     | 2     | 8                | As above                          |
| Bolt  | 0.55 cells a second faster | 3.6   | 6.35, five bolts | As above                          |

| Arena         | What it tests               | Contents                                                    | Landmark     | Length |
| ------------- | --------------------------- | ----------------------------------------------------------- | ------------ | ------ |
| The courtyard | Crowds, then a small square | 49 × 49 cells of crates, vents, water, bridges and helipads | The chimneys | 145 s  |

Kids come in eight builds and ten colours. You pick one on the title, and they
differ only in looks.

**Skills:** `level-design` → "Waves & arenas", `game-balance` → "Reward scheduling & loot"

## Progression

| Time       | What is new                         | Kids left, in bot rounds |
| ---------- | ----------------------------------- | ------------------------ |
| 0 to 20 s  | Opening crates, first drops         | 50 to 54                 |
| 20 to 40 s | Kids with two or three bombs meet   | 25 to 33                 |
| 40 to 90 s | The pink pushes everyone together   | 4 to 11                  |
| 90 s on    | The final square, then sudden death | 1 to 3                   |

The last column is three rounds of `tools/match.mts`.

- The board is drawn afresh from a seed each round: districts, water, pads, walls and crates. Where
  you start and who is beside you change with it.
- A first-time player who lives has met everything in one round, about two minutes.
- Your name and your kid are kept in the browser. Wins are not.

**Skills:** `game-balance` → "Feedback loops & prestige", "Reasons to come back"; `onboarding` →
"Difficulty curve"

## The first minute

1. Title, one button, then the camera drops in over the countdown with an arrow over your kid.
2. A crate stands close to every start. The first bomb teaches the cross, and its red dots show
   where not to stand before anything blows.
3. The first drop says what it does.
4. At 35 s the first cells glow and the chip starts to count.
5. Being knocked out shows KO! and says who did it, then lets you watch or start again.

**Skills:** `onboarding`

## Look

- **Style**: Comic. All of it is in [`art/LOOK.md`](../art/LOOK.md), with the colours measured from
  the reference.
- **Place and hour**: a tiled courtyard at noon in a sea of pink blocks.
- **View**: 3D, steep three-quarter.
- **Palette**: red dots mean danger, yellow is fire, pink is the falling edge. Nothing else uses them.
- **Readable at a glance**: your own kid (red disc and yellow arrow), danger tiles, the pink.
- **Never**: smooth gradients on solid things, a grey shadow.

**Skills:** `art-style`, `art-direction`, `vfx`

## Assets

None to make: every mesh, texture and sound is code.

## Sound

There is no music.

| Event               | Sound                        | Priority |
| ------------------- | ---------------------------- | -------- |
| Blast nearby        | A low boom, by distance      | 1        |
| You are knocked out | A falling square tone        | 1        |
| The pink            | A two-tone alarm, then thuds | 2        |
| Drop taken          | Three quick notes            | 2        |
| Countdown, win      | Beeps, then a fanfare        | 2        |
| Bomb set            | A plop                       | 3        |

**Skills:** `audio`

## Screens and HUD

Title, then countdown, round, watching once you are out, result, and the next countdown. The HUD: how many kids are left
(bottom left, the largest), your bombs, reach and speed, the zone chip (top centre), and the
knockout feed (top right). The thumb and the 💣 button have the bottom corners on a phone.

The game starts muted, with a speaker on the title and in the pause menu and no mute key. Escape
pauses, and there is no pause button on screen during play
([library rules](../../README.md#conventions)).

**Skills:** `game-ui`

## Playing together

Everyone against everyone. A room seats 48 people, and bots make it 64. Someone who joins within
25 s of the start takes over a bot; later they watch until the next round. A player who leaves is out. The
host runs bots and the board, and each player decides their own knockout, so nobody dies to lag.
More in the [README](../README.md#netcode).

**Skills:** `multiplayer` → "Quick match, lobbies, private rooms", "Bots that fill a lobby"

## Technical

- **Engine**: three.js. Port 5180.
- **Devices**: a laptop and a mid-range phone in landscape (default).
- **Test state**: `active-play`.
- **Unusual**: 64 animated kids and up to hundreds of danger tiles at once.

**Skills:** `threejs`, `playtest` → "The diagnostics contract", `ship-ready`

## Scope

- **First release**: as above, live.
- **Later**: keeping count of your wins, and rounds with a rule of their own _(change)_.
- **Not in this game**: teams, throwing or kicking bombs, classes, a second life.

**Skills:** `finish-it` → "The cut list"

## Milestones

### M0: live today

- **Proof:** `pnpm --filter @repo/kapow test`; `node games/kapow/tools/match.mts 3` ends every round
  within 150 s.

### M1: a stranger who goes out early starts again

- **Build:** nothing new. Test the live build, then repair what the newcomer stumbles on.
- **Skills:** `game-review`, `onboarding`, `game-feel`.
- **Proof:** a fresh agent knows within 30 seconds that its own bomb can hurt it, and after its first
  knockout can say what hit it. It plays three rounds without being asked.
- **If it fails:** a kid in its first 20 s survives one blast, and bots leave newcomers alone for
  that long.

### M2: the tenth round is not the first _(change)_

- **Build:** wins are kept in the browser and shown by your kid. One round in three has a rule of its own, called out at the
  start: every kid begins with three bombs, or the pink starts in the middle and leaves the edge.
- **Skills:** `level-design`, `game-balance`, `game-ui`.
- **Proof:** over 20 bot rounds of each rule, every round still ends within 150 s, and wins are
  still there after a reload.

## Open questions

| Question                                     | Default today           | Gets expensive after |
| -------------------------------------------- | ----------------------- | -------------------- |
| One life, or a shield for the first seconds? | One life from the start | M1                   |
| Should wins be kept between rounds?          | No, only name and kid   | M2                   |
| Should the eight kids play differently?      | No, looks only          | M2                   |
| Is 64 right when most seats are bots?        | Yes                     | M2                   |

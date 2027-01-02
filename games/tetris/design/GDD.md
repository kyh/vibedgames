# Tetris: game design document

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

- **Hook**: stack blocks in a deep well that you look into by leaning, as if it stood on your desk.
- **Feeling**: the player feels they are peering into a real box, because the view follows their
  body, because lines run in two directions and only leaning shows both.
- **References**: _Tetris_ for the pieces and lines, _Blockout_ for the well seen from above,
  _Tetris Effect_ for a clear that is an event. Different here: cleared rubble falls as real
  blocks, and raising your hands catches it.
- **Player and place**: one person at a laptop with a webcam, or on a phone, for five minutes.
- **Pillars**: the camera is part of play, so no angle may hide the landing spot. Blocks have
  weight. Everything a body does has a key as well.
- **Riskiest assumption**: that people can judge depth well enough to place a piece where they meant.
- Title: Tetris. Slug: `tetris.vibedgames.com`.

## Terms

| Term        | Meaning                                                     |
| ----------- | ----------------------------------------------------------- |
| Well        | The box: 8 wide, 8 deep, 12 high                            |
| Line        | Eight cubes in a row, across or into the well, on one layer |
| Crossed     | Lines in both directions cleared by one piece               |
| Charge      | The power meter; each line adds 20%                         |
| Power sweep | A full charge, spent to clear the lowest layer              |
| Collapse    | The loose rubble after a clear                              |
| Catch       | Raising both hands during a collapse to settle it at once   |

## The loop

**Thirty seconds from the middle of a run.** The stack is five high and the charge is at 80%. An L
comes down. Straight ahead it finishes a row across; turned once and pushed deep it would finish a
row going in as well, for a crossed clear, but the far corner is hidden. You lean left, the view
swings round, and you see the gap. You turn it and drop it. Two lines burst into loose cubes, and
you throw your hands up to catch them before the next piece. The charge is full: sweep the lowest
layer now, or save it for when the stack reaches seven?

**How a run ends.** A piece that locks at height 9 or above ends it. A run lasts about five
minutes, and the next starts from the same button.

**Skills:** `game-balance` → "Core loop construction", `onboarding` → "Failure & retry",
"Session shape"

## Controls and feel

| Action      | Keys            | Touch      | Gamepad      | What it does, with numbers                  | The feel it is after      |
| ----------- | --------------- | ---------- | ------------ | ------------------------------------------- | ------------------------- |
| Move        | Arrows, or lean | Stick      | Stick, d-pad | One cell, as the view faces                 | Sliding a block on a desk |
| Rotate      | R, or twist     | ROT        | A            | A quarter turn                              | A click                   |
| Turn view   | Q, E            | ↺ ↻        | LB, RB       | Orbits the well                             | Leaning round a box       |
| Soft drop   | Shift           | Stick down | LT, RT       | Faster fall, 1 point a layer                | Impatience                |
| Hard drop   | Space           | DROP       | B            | Lands at once, 2 points a layer             | A thump                   |
| Hold        | C               | HOLD       | X            | Swaps the piece, once until the next locks  | Breathing room            |
| Power sweep | F, or T-pose    | PWR        | Y            | With a full charge, clears the lowest layer | Arms wide, floor gone     |
| Catch       | Hands up        | None       | None         | Within 1.3 s of a clear, settles the rubble | Saving it                 |
| Recentre    | V               | None       | None         | Puts the view back                          | None                      |

The camera looks down into the well and follows the lean.

The moment that has to feel best is a crossed clear. It pays 50 on top of 10 a cube.

**Skills:** `game-feel`, `gamepad`

## Rules and systems

### Falling

A piece falls one layer every 620 ms. Each line cleared takes 12 ms off, down to 95 ms, which is
reached after 44 lines. The stack is the only enemy: waiting costs nothing but speed never goes
back down.

### Clearing

A line is 8 cubes in either direction on a layer, and pays 10 a cube. A full layer isn't needed.
The cleared cubes break loose, tumble and settle, and play stops for it, unless it is caught.

### Charge and the sweep

Each line adds 20%, so five lines buy one sweep. A sweep removes the lowest layer and pays 5 a
cube, half of what a line pays. That makes it a rescue and not a way to score.

### Hold

One piece can wait, and a swap is allowed once per piece.

**Skills:** `game-balance` → "Cost & power curves"

## Content

The seven pieces are flat, one layer thick, and never stand up. Each shape is four cubes.

| Piece | What it asks of the player                           |
| ----- | ---------------------------------------------------- |
| I     | A clear run of four; half of a line in one piece     |
| O     | Nothing to turn; needs an even gap                   |
| T     | The one that fills a notch                           |
| S, Z  | Leave a step behind unless the layer already has one |
| J, L  | Close a corner, and make most crossed clears         |

| Level    | Contents         | Landmark            | Length                     |
| -------- | ---------------- | ------------------- | -------------------------- |
| The well | 8 × 8 × 12 cells | The rim at height 9 | Until the stack reaches it |

**Skills:** `level-design` → "Genre contracts"

## Progression

- Only the fall speeds up. Minute five is faster than minute one and otherwise the same.
- The order of pieces differs on every run.
- A first-time player has met everything in about three minutes.
- The best score is kept in the browser. Nothing is unlocked.

**Skills:** `game-balance` → "Feedback loops & prestige", "Reasons to come back"; `onboarding` →
"Difficulty curve"

## The first minute

1. Three cards on the title show what counts as a line, how to read the landing outline, and what a
   crossed clear is.
2. The first piece falls slowly into an empty well, so the first move can't be wrong.
3. A wireframe marks the cells it will land on. This teaches depth.
4. The first line comes after about six pieces, and the meter moves for the first time.

On a phone the camera stays off until "tap to play with the camera" is pressed.

**Skills:** `onboarding`

## Look

- **Style**: none of the nine in `art-style` exactly; nearest is Realistic, as clean toy blocks in a
  dark room.
- **View**: 3D, looking down into the well from any side.
- **Palette**: one colour for each piece, and a dark well that none of them matches.
- **Readable at a glance**: the landing outline, and the height of the stack.
- **Never**: a view that puts a wall between the player and the falling piece.

**Skills:** `art-style`, `art-direction`, `vfx`

## Assets

None to make: blocks, well and sounds are code.

## Sound

There is no music.

| Event              | Sound            | Priority |
| ------------------ | ---------------- | -------- |
| Line cleared       | Burst and rubble | 1        |
| Hard drop, lock    | Thump            | 2        |
| Power sweep        | A low sweep      | 1        |
| Collapse caught    | A bright chord   | 2        |
| Move, rotate, turn | Small clicks     | 4        |
| Game over          | A long fall      | 1        |

**Skills:** `audio`

## Screens and HUD

Title with the three cards → run → result → run. The result lists score, best, lines, pieces,
rescues and the largest clear. The HUD shows score, lines, next piece, held piece
and the charge. On a phone six round buttons (DROP, ROT, HOLD, PWR, ↺, ↻) sit under the right thumb
and the stick under the left.

The game starts muted, with a speaker on the title and in the pause menu and no mute key. Escape
pauses, and there is no pause button on screen during play
([library rules](../../README.md#conventions)).

**Skills:** `game-ui`

## Technical

- **Engine**: three.js, with cannon-es for the rubble. Port 5187.
- **Devices**: a laptop with a webcam, and a mid-range phone in landscape (default).
- **Test state**: `active-play`.
- **Unusual**: rubble is physics but the well's rules are a plain grid. The grid always wins.

**Skills:** `threejs`, `playtest` → "The diagnostics contract", `ship-ready`

## Scope

- **First release**: as above, live.
- **Later**: music that follows the fall speed _(change)_; an online board of the day's best
  scores for one shared order of pieces _(change)_.
- **Not in this game**: online play, pieces that stand up, T-spins, garbage rows.

**Skills:** `finish-it` → "The cut list"

## Milestones

### M0: live today

- **Proof:** `pnpm --filter @repo/tetris test`.

### M1: a stranger puts a piece where they meant to

- **Build:** nothing new. Test the live build, then repair what the newcomer stumbles on.
- **Skills:** `game-review`, `onboarding`, `game-feel`.
- **Proof:** a fresh agent names the goal within 30 seconds and clears a line within its first 12
  pieces.
  Only people can show this: of five, four land eight of their first ten pieces on the cell they
  say they are aiming for.
- **If it fails:** the landing outline gets a beam down from each of the piece's cubes, then the
  well shrinks to 6 × 6.

### M2: a reason for the second run _(change)_

- **Build:** music that rises with the fall speed, and a daily run in which everyone gets the same
  order of pieces.
- **Skills:** `audio`, `game-balance`, `multiplayer`.
- **Proof:** two browsers on the same day get the same first 50 pieces, and the music is at full
  strength by line 44.

## Open questions

| Question                                       | Default today         | Gets expensive after |
| ---------------------------------------------- | --------------------- | -------------------- |
| Is one line enough to clear, or a whole layer? | One line, either way  | M1                   |
| Should pieces be able to stand up?             | No, always flat       | M1                   |
| Is a best score enough to come back for?       | Yes, and nothing else | M2                   |
| Is the name safe to keep outside this library? | Kept                  | Any store release    |

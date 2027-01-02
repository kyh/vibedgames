# Flappy Dragons: game design document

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

Nothing is on record as the owner's choice for this game. The rest of this document describes
the build as it is, and the parts that cost most to change are under Open questions. Move a
line here when the owner confirms it.

## Pitch

- **Hook**: flap your arms in front of the webcam and a small dragon flaps with you, through gaps in
  a forest, beside the dragons of everyone else who is flapping.
- **Feeling**: the player feels out of breath and ridiculous, because staying up costs effort,
  because gravity never stops and every flap is a real one.
- **References**: _Flappy Bird_ for the rule, _Just Dance_ for a body on camera, racing ghosts for
  the other players. Different here: the arms do the flapping.
- **Player and place**: one person standing in front of a laptop, or tapping on a phone, for one to
  three minutes at a time.
- **Pillars**: one verb, so nothing may need a second. Nobody gets in anybody's way. Crashing is
  funny and quick.
- **Riskiest assumption**: that an arm flap reaches the dragon fast enough, and evenly enough, to
  aim for a gap.
- Title: Flappy Dragons. Slug: `flappy-dragons.vibedgames.com`.

## Terms

| Term   | Meaning                                                    |
| ------ | ---------------------------------------------------------- |
| Gate   | One pair of trunks with a gap between them                 |
| Flap   | The one action: an upward kick                             |
| Ghost  | Another player's dragon, translucent and without collision |
| Course | The row of gates, the same for everyone in a race          |
| Hover  | Waiting in the air before the first flap                   |

## The loop

**Thirty seconds from the middle of a flight.** A gate comes every 2.7 seconds. The next gap is
high, and a coin hangs near its top. You flap twice to climb, and now you are rising fast toward
the upper trunk: one more flap would take the coin and maybe the trunk with it. You let yourself
fall through the middle and lose the coin. The gap after it is low, so you stop flapping early and
drop. A ghost ahead of you clips a trunk and starts again behind you.

**How a flight ends.** Alone: a trunk, the ground or leaving the picture ends it, and the result
shows the gates, the coins and the best. In a race: 1.3 s after a crash you hover over the next gap
with your score going on. The next flap starts a new flight at once.

**Skills:** `game-balance` → "Core loop construction", `onboarding` → "Failure & retry",
"Session shape"

## Controls and feel

| Action | Keys                   | Touch        | Gamepad | What it does, with numbers                                  | The feel it is after |
| ------ | ---------------------- | ------------ | ------- | ----------------------------------------------------------- | -------------------- |
| Flap   | Space, ↑, click        | Tap          | A       | Sets upward speed to 720 px/s against gravity of 1800 px/s² | A kick, then weight  |
| Flap   | Webcam: arms or a jump | Webcam       | None    | The same, from 480 to 720 px/s by how hard it was           | Your own strength    |
| Pause  | Escape                 | Page's Pause | Start   | Pauses a solo flight                                        | None                 |

The camera is fixed and the course scrolls at 150 px/s. A view shows one or two gates ahead.

The moment that has to feel best is the flap: wings beat on the same frame and the sound follows.

**Skills:** `game-feel`

## Rules and systems

### Flying

The dragon never moves forward; the course comes to it. The full flap rises 144 px, so a gap of 350
takes about two flaps to cross from bottom to top. Flapping all the time is the lazy way: it runs
into the top trunk of the next low gap.

### Gates

The first gate comes after 700 px, which leaves 4.7 s to get used to flapping. After that one comes
every 400 px, with a gap of 350 in a course 720 high. Gap height and order come from the seed.
Neither speed nor gap ever changes.

### Coins

Six gates in ten hold a coin worth as much as the gate itself.

**Skills:** `game-balance` → "Cost & power curves"

## Content

| Obstacle       | What it asks of the player  | Size and speed                  | Tell                  | First appears |
| -------------- | --------------------------- | ------------------------------- | --------------------- | ------------- |
| Gate           | Be at the height of the gap | Gap 350, every 400 px, 150 px/s | In view 2.7 s or more | After 700 px  |
| Ground and sky | Don't stop, don't overdo it | The whole width                 | Always in view        | At once       |

| Pickup | Effect | Chance           |
| ------ | ------ | ---------------- |
| Gate   | +1     | Every gate       |
| Coin   | +1     | 60% of the gates |

| Dragon           | Difference        | How you get it  |
| ---------------- | ----------------- | --------------- |
| Fourteen colours | Only how it looks | Dealt at random |

**Skills:** `level-design` → "Waves & arenas"

## Progression

- Nothing changes within a flight or between flights, other than the order of the gaps.
- A first-time player has met everything in 15 seconds. This is the weakest part of the design, and
  M2 is about it.
- The best score is kept in the browser.
- The reasons to come back are the best score and whoever is flying.

**Skills:** `game-balance` → "Feedback loops & prestige", "Reasons to come back"; `onboarding` →
"Difficulty curve"

## The first minute

1. The title asks to tap, or to allow the camera. Playing without one is always offered.
2. The dragon hovers until the first flap, so nobody dies reading.
3. 4.7 s of empty sky teach how high a flap goes.
4. The first gate, then one every 2.7 s. The coin in a gap shows where its middle is.
5. The first crash comes, with a burst, the GAME OVER sign and the score. The next flap is a retry.

**Skills:** `onboarding`

## Look

- **Style**: a drawn cartoon, none of the nine in `art-style`.
- **Place and hour**: a violet forest at midday.
- **View**: side-on, 2D, in four layers that scroll at their own speeds.
- **Palette**: violet and pale blue behind, brown trunks in front, strong colours for the dragons,
  gold for the coins alone.
- **Readable at a glance**: your dragon, solid, among the translucent ones; the next gap.
- **Never**: anything in front of the gap.

**Skills:** `vector-art`, `vfx`

## Assets

All made and in `public/`: 14 dragons of 4 frames, trunks, 4 backgrounds, 6 coin frames, 8 burst
frames, digits and 3 sounds. Nothing new to make for M1. Ask before spending.

## Sound

There is no music.

| Event        | Sound | Priority |
| ------------ | ----- | -------- |
| Flap         | Flap  | 1        |
| Crash        | Hit   | 1        |
| Gate or coin | Point | 2        |

**Skills:** `audio`

## Screens and HUD

Title → hover → flight → result → hover. In flight: the number of gates, large, at the top; the race
board when others are there; and the webcam picture in a corner while it is used.

The game starts muted, with a speaker on the title and in the pause menu and no mute key. Escape
pauses, and there is no pause button on screen during play
([library rules](../../README.md#conventions)).

**Skills:** `game-ui`

## Playing together

Up to eight people share one course. It starts at a moment the server keeps, so every screen
scrolls the same gates at the same time. Others are ghosts: you see them and can't touch them. A
player whose connection drops stays on the board as reconnecting. With nobody there the game is solo.

**Skills:** `multiplayer` → "Quick match, lobbies, private rooms", "Bots that fill a lobby"

## Technical

- **Engine**: Phaser 4. Port 5184.
- **Devices**: a laptop with a webcam, and a mid-range phone (default).
- **Test state**: `active-play`.
- **Unusual**: pose tracking runs beside the game, and its delay is part of how the flap feels.

**Skills:** `phaser`, `playtest` → "The diagnostics contract", `ship-ready`

## Scope

- **First release**: as above, live.
- **Later**: a course that gets harder _(change)_; choosing your dragon _(change)_.
- **Not in this game**: shooting, power-ups, bumping into others, upgrades.

**Skills:** `finish-it` → "The cut list"

## Milestones

### M0: live today

- **Proof:** `pnpm --filter @repo/flappy-dragons test`, and `test:online` with a party server
  running.

### M1: a stranger flaps through three gates with their arms

- **Build:** nothing new. Test the live build, then repair what the newcomer stumbles on.
- **Skills:** `game-review`, `onboarding`, `game-feel`.
- **Proof:** a fresh agent on the keyboard passes the first two gates within three tries.
  Only people can show this: four of five pass three gates by arm within five tries, and laugh.
- **If it fails:** the gap opens to 420 while the webcam is in use and the flap predicts the arm.

### M2: the course has a shape _(change)_

- **Build:** four stretches of ten gates: as today; gaps that differ more in height; speed 150 to
  190 px/s; gaps down from 350 to 280. Coins move off the middle of the gap, so taking one is a
  risk, and three in a row pay one more.
- **Skills:** `game-balance`, `level-design`, `onboarding`.
- **Proof:** a scripted player that only aims for the middle passes 20 gates, and one that takes the
  coins scores at least 30% more when it lives.

## Open questions

| Question                                        | Default today          | Gets expensive after |
| ----------------------------------------------- | ---------------------- | -------------------- |
| Should the course get harder?                   | No, it is flat forever | M2                   |
| Should a flap's strength matter on every input? | Only on the webcam     | M1                   |
| Do players choose their dragon?                 | No, dealt at random    | M2                   |
| A race without an end, or to a finish line?     | Without an end         | M2                   |

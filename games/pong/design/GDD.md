# Pong: game design document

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

- **Hook**: play table tennis with your bare hand in front of the webcam, and make a fist to
  load a shot the other side can barely reach.
- **Feeling**: the player feels like their own hand is the paddle, because the paddle answers the
  frame they move, because a fist (not a button) arms the power shot.
- **References**: _Pong_ for the rules, _Wii Sports Tennis_ for playing with the body, _Return of
  the Obra Dinn_ for the two-tone dither. Different here: aim comes from which third of the paddle
  you hit with, and the power shot is earned by rallying.
- **Player and place**: one person at a laptop with a webcam, or on a phone, for three to five
  minutes at a time.
- **Pillars**: the hand is the paddle, so nothing may delay it. One verb besides moving, so
  nothing may need a second button. Two ink tones, so nothing may need colour to be read.
- **Riskiest assumption**: that a stranger's hand, in their light and on their camera, steers well
  enough to return the ball from the first rally.
- Title: Pong. Slug: `pong.vibedgames.com`.

## Terms

| Term       | Meaning                                                         |
| ---------- | --------------------------------------------------------------- |
| Return     | A ball met by a paddle                                          |
| Third      | The part of the paddle that met the ball: left, centre or right |
| Charge     | One step per return of yours; four steps fill the meter         |
| Armed      | A full charge the player has committed to the next contact      |
| Power shot | The return an armed paddle makes                                |
| Confirmed  | A network tick both players' inputs are known for               |

## The loop

**Thirty seconds from the middle of a match.** The score is 4–4 and your meter shows three of four.
The rival slices right. You slide across and have a choice: get the centre of the paddle behind it
and be safe, or meet it late on the left third to slice it back into the open side. You slice, the
meter fills, and the ball comes back faster. You make a fist. Now the next contact is the power
shot, but the rally is at its fastest and a miss costs the point. You meet it, the picture inverts
for a moment, and the ball leaves at 1.4 times the speed.

**How a match ends.** First to 7. A fist, Space or a tap starts a rematch with the charge reset. A
match is three to five minutes.

**Skills:** `game-balance` → "Core loop construction", `onboarding` → "Failure & retry",
"Session shape"

## Controls and feel

| Action | Keys           | Touch        | Gamepad    | What it does, with numbers                                          | The feel it is after        |
| ------ | -------------- | ------------ | ---------- | ------------------------------------------------------------------- | --------------------------- |
| Steer  | Mouse, or hand | Drag         | Left stick | Moves the paddle the same frame, across a court 10 wide and 20 long | Your hand, not a cursor     |
| Serve  | Space, or fist | Tap          | A          | Sends the ball; it also serves itself after 1.1 s                   | Ready when you are          |
| Power  | Space, or fist | Tap          | A          | Arms a full charge; the next contact flies at 1.4×, 17 at most      | A held breath, then a crack |
| Pause  | Escape         | Page's Pause | Start      | Opens the pause menu, which lists the controls                      | Out of the way              |

The camera is fixed behind your own paddle, and both players see themselves at the near end.

The moment that has to feel best is the power shot: 120 ms of hitstop against 45 ms for an
ordinary return, an inverted flash and a longer trail. In numbers, the outer right third gives 10%
more speed and a lower hop, the power shot 40%, and a lazy centre return nothing.

**Skills:** `game-feel`, `gamepad`

## Rules and systems

### The rally

The ball starts at speed 7 and gains 0.45 on each return, up to 13. Serving again resets it. The
third it was met with sets the return, as the player sees it: left slices left, centre is flat,
right is topspin. A lazy player who only ever uses the centre keeps the ball in reach of the rival,
and the ramp ends the rally for one of them.

### Charge

Each of your returns adds one step, and four fill the meter. Charge carries between points, so a
lost point is not lost work. An armed shot is cleared by a point, a pause or a lost hand. Hoarding
a full meter is the lazy play: it gains nothing, because a full meter stops filling.

### The AI rival

It plays when nobody else is in the room or a player drops out. It tracks the ball at 80% of the
speed a person's paddle may move, so wide slices beat it and flat returns do not.

**Skills:** `game-balance` → "Cost & power curves"

## Content

| Shot    | How it is made            | Speed                        | Path                | What it asks of the rival |
| ------- | ------------------------- | ---------------------------- | ------------------- | ------------------------- |
| Flat    | Centre third              | Rally speed                  | Straight            | Nothing: the safe return  |
| Slice   | Left third                | Rally speed                  | Curves left         | Start moving early        |
| Topspin | Right third               | Rally speed +10%             | Lower hop           | Less time                 |
| Power   | Four returns, then a fist | Rally speed ×1.4, at most 17 | By the third it met | Already be there          |

| Court        | Size    | Landmark                        | Length            |
| ------------ | ------- | ------------------------------- | ----------------- |
| The only one | 10 × 20 | The net line and dithered floor | First to 7 points |

**Skills:** `level-design` → "Genre contracts"

## Progression

- Within a rally the ball speeds up. Within a match nothing else changes, and nothing is unlocked
  or kept between matches.
- What changes between two matches is the opponent. Against the AI, two matches are alike.
- A first-time player has met everything in about two minutes.
- The game doesn't try to bring anyone back tomorrow.

**Skills:** `game-balance` → "Feedback loops & prestige", "Reasons to come back"; `onboarding` →
"Difficulty curve"

## The first minute

1. The title says how to play, and the match is already behind it. On a desktop the hand model
   loads after the first picture; on a phone it waits for the ENABLE HAND CONTROL pill.
2. A tap during the network handshake starts a solo match at once, so nobody waits.
3. The first serve goes out by itself after 1.1 s, slowly. Moving the hand moves the paddle, which
   teaches steering without words.
4. The meter's first step lights with the first return. After four, it asks for a fist.
5. The first point comes within about ten seconds.

The pause menu mentions the hand and fist only while tracking works.

**Skills:** `onboarding`

## Look

- **Style**: One-bit, on a 3D court.
- **Place and hour**: no place. Ink on paper.
- **View**: 3D, low behind the near paddle.
- **Palette**: two tones and a Bayer dither between them. The flat inversion is kept for the power
  shot alone.
- **Readable at a glance**: the ball, its shadow on the floor, both paddles.
- **Never**: a third colour, or a grey that isn't dither.
- Reduced motion keeps the camera still, drops the inversion and shortens the trails.

**Skills:** `art-style`, `art-direction`, `vfx`

## Assets

None to make. Court, paddles, ball and type are code. The hand model and its wasm (about 17 MB)
come from MediaPipe and load only after the first picture or the tap that asks for them.

## Sound

There is no music.

| Event       | Sound                | Priority |
| ----------- | -------------------- | -------- |
| Your return | Paddle hit, by speed | 1        |
| Power shot  | A heavier paddle hit | 1        |
| Point       | Score                | 2        |
| Match won   | Win                  | 2        |
| Serve       | Serve                | 3        |
| Wall        | Wall knock           | 4        |

**Skills:** `audio`

## Screens and HUD

Title → match → result, with the rematch on the same button as the serve. Pause sits over the
match. The HUD is the score, a compact charge meter and the serve button at the court's edge. All
three sit clear of the ball's path.

The game starts muted, with a speaker on the title and in the pause menu and no mute key. Escape
pauses, and there is no pause button on screen during play
([library rules](../../README.md#conventions)).

**Skills:** `game-ui`

## Playing together

Two players, one against one, in a shared room that is joined on load. A rival arriving starts a
fresh match. A rival leaving hands their paddle to the AI, and the match goes on. Neither player
has an edge from hosting: both step the same simulation at 60 Hz and rewind when a guess was wrong.
How that works is in the [README](../README.md#controls).

**Skills:** `multiplayer` → "Quick match, lobbies, private rooms", "Bots that fill a lobby"

## Technical

- **Engine**: three.js. Port 5188.
- **Devices**: a laptop with a webcam, and a mid-range phone in landscape (default).
- **Test states**: `active-play`, `match-point`, `fail`.
- **Unusual**: the simulation has to give the same numbers in every browser, so it uses only the
  arithmetic in `src/shared/exact-math.ts`.

**Skills:** `threejs`, `playtest` → "The diagnostics contract", `ship-ready`

## Scope

- **First release**: as above, live.
- **Later**: an AI that gets better as you win _(change)_; private rooms by link _(change)_.
- **Not in this game**: power-ups on the court, more than two players, doubles, unlocks, music.

**Skills:** `finish-it` → "The cut list"

## Milestones

### M0: live today

- **Proof:** `pnpm --filter @repo/pong test`, and `test:online` with a party server running.

### M1: a stranger returns the first ball with their hand

- **Build:** nothing new. Test the live build, then repair what the newcomer stumbles on.
- **Skills:** `game-review`, `onboarding`, `game-feel`.
- **Proof:** a fresh agent with the mouse says within 30 seconds what the goal is and what the fist
  does, and uses a power shot in its first match.
  Only people can show this: five of them, each on their own webcam, return three of their first
  five balls.
- **If it fails:** the mouse becomes the default and the hand a switch on the title.

### M2: a second match against the AI is a different match _(change)_

- **Build:** the AI's speed starts at 80% and goes up with each match won in a row.
- **Skills:** `game-balance`, `onboarding`.
- **Proof:** in `tools/`, a scripted player who only returns from the centre third loses the third
  match, and one who slices away from the rival wins it.

## Open questions

| Question                                            | Default today       | Gets expensive after |
| --------------------------------------------------- | ------------------- | -------------------- |
| Is the webcam the main way to play, or an extra?    | The main way        | M1                   |
| Should the AI get harder across matches?            | No, always 80%      | M2                   |
| Stay with one court and no unlocks?                 | Yes                 | M2                   |
| Should there be private rooms for playing a friend? | No, one shared room | M2                   |

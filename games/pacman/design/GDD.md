# Pacman: game design document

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

- The look follows the picture the owner approved: a softer pink clinic, low gummy walls, a cream
  floor, deeper pink on the walls with clearly shaded sides, and shadows that can be seen. It is lit
  as in that picture.

Nothing else is on record as the owner's choice. The rest of this document describes the build
as it is, and the parts that cost most to change are under Open questions. Move a line here
when the owner confirms it.

## Pitch

- **Hook**: steer with your head and chomp with your own mouth through a maze of pearls, while six
  plush ghosts close in.
- **Feeling**: the player feels silly and then hunted, because their own face does the eating,
  because every step forward needs the mouth to open again.
- **References**: _Pac-Man_ for the chase and the power pellet, _Big Hero 6_ for the soft vinyl
  clinic, _Crossy Road_ for moving one cell at a time. Different here: you move by opening your mouth.
- **Player and place**: one person at a laptop with a webcam, or swiping on a phone, for a few
  minutes at a time.
- **Pillars**: the face is the controller, so every action must be one a face can do. Soft and safe
  to look at, so being caught is a bump and never a horror. The maze is always readable.
- **Riskiest assumption**: that chomping once per cell stays fun for a whole maze and doesn't tire
  the jaw.
- Title: Pacman. Slug: `pacman.vibedgames.com`.

## Terms

| Term        | Meaning                                              |
| ----------- | ---------------------------------------------------- |
| Chomp       | Opening the mouth, which moves Pacman one cell ahead |
| Pearl       | A small pellet                                       |
| Heart       | A power pellet: ghosts turn scared                   |
| Scared      | A ghost that runs at half speed and can be eaten     |
| Pearl chain | Pearls eaten less than 0.9 s apart                   |
| Porthole    | The round webcam view                                |

## The loop

**Thirty seconds from the middle of a round.** You are in a long corridor with a chain of nine
going. The music swells: a ghost has come within three cells. Ahead is a turn and then a heart. You
can turn your head now and take the side corridor, which breaks the chain, or keep chomping and try
to reach the heart first. You reach it. The ghosts turn pale and slow, a ring around Pacman starts
to drain, and now you have ten seconds to hunt for 200 each or to clear the corner they were
guarding. With two seconds left they blink.

**How a round ends.** Win: the maze is empty. Lose: three lives gone. The result card shows the
score, the best, the ghosts chomped and how much of the maze was left, and one tap starts again.

**Skills:** `game-balance` → "Core loop construction", `onboarding` → "Failure & retry",
"Session shape"

## Controls and feel

| Action     | Keys                  | Touch          | Gamepad      | What it does, with numbers          | The feel it is after         |
| ---------- | --------------------- | -------------- | ------------ | ----------------------------------- | ---------------------------- |
| Chomp      | Space, or open mouth  | Swipe up       | A            | One cell ahead, at 5 cells a second | A bite, soft and round       |
| Turn       | ← →, or turn the head | Swipe sideways | D-pad, stick | A quarter turn                      | Looking where you want to go |
| Reverse    | ↓                     | Swipe down     | D-pad down   | Turns round                         | Nearly too late              |
| Selfie cam | Shift                 | 🤳 button      | LB           | Turns the camera to Pacman's face   | A laugh                      |
| Restart    | R, click              | Tap            | Start        | New round from the card             | At once                      |

The camera follows from behind and above, and turns with Pacman.

The moment that has to feel best is eating a scared ghost: a chomp, a burst and 200 points.

**Skills:** `game-feel`, `gamepad`

## Rules and systems

### Moving

Pacman moves only when told to. Standing still is allowed, and it loses, because a ghost that
reaches a crossing heads for him seven times in ten. The maze has no dead ends, so there is always
another way out.

### Ghosts

Six ghosts walk at 1.5 cells a second. At each crossing a ghost heads for the nearest Pacman with a
chance of 70%, and otherwise turns at random. They all follow this same rule.

### Hearts

A heart scares every ghost for 10 s: they slow to 0.75, can be eaten for 200, and go back to the
den. They blink for the last 2 s. Another heart refills the clock. Saving the last heart is a real
plan; eating them all early leaves the end of the maze without one.

### Lives and score

Three lives. After being caught, a ghost can't catch Pacman for 1 s. A pearl is 10, a heart 50 and
a ghost 200.

**Skills:** `game-balance` → "Cost & power curves", `references/fair-fights.md`

## Content

| Obstacle     | What it asks of the player        | Speed               | Tell                          | First appears |
| ------------ | --------------------------------- | ------------------- | ----------------------------- | ------------- |
| Ghost (6)    | Leave by the next crossing        | 1.5 cells a second  | Music swells within 3 cells   | At the start  |
| Scared ghost | Catch it before the ring is empty | 0.75 cells a second | Pale; blinks for the last 2 s | First heart   |

| Pickup | Effect                 | Points | How many |
| ------ | ---------------------- | ------ | -------- |
| Pearl  | Continues the chain    | 10     | 356      |
| Heart  | Ghosts scared for 10 s | 50     | 6        |

| Level      | What it tests                   | Contents                                | Landmark      | Length       |
| ---------- | ------------------------------- | --------------------------------------- | ------------- | ------------ |
| The clinic | Routes, and when to use a heart | 31 × 25 cells, no dead ends, no tunnels | The ghost den | One clearing |

**Skills:** `level-design` → "Build procedure"

## Progression

- Nothing gets harder during a round. What changes is the maze: fewer pearls, further apart.
- Two rounds differ because the ghosts turn at random.
- A first-time player has met everything in about two minutes.
- The best score is kept in the browser.
- The reason to come back is the best score.

**Skills:** `game-balance` → "Feedback loops & prestige", "Reasons to come back"; `onboarding` →
"Difficulty curve"

## The first minute

1. The title circles the maze slowly. A tap starts the round.
2. A STEP and TURN card shows the two face moves, in the first round only.
3. The first cells ahead hold pearls, and each chomp eats one: moving is learned by eating.
4. The first ghost is heard before it is near, because the music swells.
5. The first heart turns the ghosts pale, and touching one pays 200.

On a phone the porthole is a pill until it is tapped. Nothing of the 6 MB face model loads before.

**Skills:** `onboarding`

## Look

- **Style**: none of the nine in `art-style` exactly; nearest is Cel, as soft plush and vinyl.
- **Place and hour**: a children's clinic in even daylight.
- **View**: 3D, behind and above.
- **Palette**: pink for the walls, cream for the floor, butter yellow for Pacman, one pastel for each ghost. Doors, crosses and
  hearts carry the strongest pink, so the quiet room keeps them easy to spot.
- **Readable at a glance**: Pacman, every ghost and whether it is scared, the nearest heart.
- **Never**: teeth, darkness, hard edges.

**Skills:** `art-style`, `art-direction`, `vfx`

## Assets

Maze, room and characters are code. The music is one generated music-box loop in `public/audio`.
Ask before spending on anything new.

## Sound

- **Music**: a music-box lullaby. It quickens by 6% and rises while ghosts are scared, swells when
  one comes within 3 cells, dips for 1.4 s on a catch, and drops to a murmur on the result.

| Event              | Sound          | Priority |
| ------------------ | -------------- | -------- |
| Caught             | Soft fall      | 1        |
| Chomp, pearl       | Bite and pearl | 2        |
| Ghost eaten, heart | Power          | 2        |
| Scared time ending | Warning note   | 2        |
| Win, game over     | Short phrase   | 3        |
| Turn, bump         | Soft thud      | 4        |

**Skills:** `audio`

## Screens and HUD

Title → round → result card → round. In play: score, lives, the draining ring under Pacman, the
pearl-chain counter, and the porthole in a corner so players see what the camera sees.

The game starts muted, with a speaker on the title and in the pause menu and no mute key. Escape
pauses, and there is no pause button on screen during play
([library rules](../../README.md#conventions)).

**Skills:** `game-ui`

## Playing together

Up to four Pacmans share a maze. Every pearl and heart goes to whoever reaches it first, which the
server decides, so the host has no edge. Somebody who joins late finds the maze as it is. Without a
server the game is solo.

**Skills:** `multiplayer` → "Quick match, lobbies, private rooms", "Bots that fill a lobby"

## Technical

- **Engine**: three.js. Port 5186.
- **Devices**: a laptop with a webcam, and a mid-range phone (default).
- **Test state**: `active-play`.
- **Unusual**: face tracking runs beside the game, so the game must keep its frame rate with it on.

**Skills:** `threejs`, `playtest` → "The diagnostics contract", `ship-ready`

## Scope

- **First release**: as above, live.
- **Later**: a second maze after a win, with faster ghosts _(change)_; ghosts that each hunt in
  their own way _(change)_.
- **Not in this game**: fruit, bosses, players hunting each other, a story.

**Skills:** `finish-it` → "The cut list"

## Milestones

### M0: live today

- **Proof:** `pnpm --filter @repo/pacman test`, and `test:online` with a party server running.

### M1: a stranger clears a corridor with their face

- **Build:** nothing new. Test the live build, then repair what the newcomer stumbles on.
- **Skills:** `game-review`, `onboarding`, `game-feel`.
- **Proof:** a fresh agent on the keyboard names the goal and the chomp within 30 seconds and uses
  a heart on purpose in its first round.
  Only people can show this: five of them play one whole round by face and say they would play
  another.
- **If it fails:** holding the mouth open walks on, and one chomp per cell goes.

### M2: a maze worth a second run _(change)_

- **Build:** clearing the maze opens the next one: ghosts at 1.7, then 1.9 cells a second, and
  scared time down from 10 to 8, then 6 s. The six ghosts split into three ways of hunting:
  straight at you, to the crossing ahead of you, and around the hearts.
- **Skills:** `game-balance`, `level-design`, `onboarding`.
- **Proof:** a scripted player that always takes the nearest pearl clears the first maze in under
  half its runs and the third in under one in ten.

## Open questions

| Question                                                | Default today         | Gets expensive after |
| ------------------------------------------------------- | --------------------- | -------------------- |
| One chomp per cell, or keep walking with an open mouth? | One per cell          | M1                   |
| Should a cleared maze lead to a harder one?             | No, the round ends    | M2                   |
| Should ghosts differ in how they hunt?                  | No, all six are alike | M2                   |
| Is the name safe to keep outside this library?          | Kept                  | Any store release    |

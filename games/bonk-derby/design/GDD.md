# Bonk Derby: game design document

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

- **Hook**: toy cars on a table with no walls: hit the others until they fly, and don't drive off
  the edge yourself.
- **Feeling**: the player feels like a bully and then like prey, because every blow makes the next
  one throw further, because damage never heals by itself and a fall wipes it.
- **References**: _Super Smash Bros._ for damage that makes you fly, _Micro Machines_ for toys on a
  table, _Destruction Derby_ for cars as weapons. Different here: every car is a real rigid body, so
  a throw bounces off whatever it meets, and a throw into a rail gives your attack back.
- **Player and place**: anyone, on a laptop or phone, for two or three rounds of two minutes.
- **Pillars**: the edge is always the real weapon. One attack and one special at a time. A thrown
  car is physics and never an animation.
- **Riskiest assumption**: that a new player keeps a fast car on the board well enough to fight.
- Title: Bonk Derby. Slug: `bonk-derby.vibedgames.com`.

## Terms

| Term      | Meaning                                                                 |
| --------- | ----------------------------------------------------------------------- |
| Board     | The table top a round is played on                                      |
| Damage    | The percentage over a car; the higher, the further it flies             |
| Knock-off | A car that leaves the board after your blow: one point                  |
| Credit    | Whose point a fall is: the last car to hit it, for 3.5 s                |
| Juggle    | A second blow on a car whose wheels haven't been down for a second      |
| Rebound   | A throw into something solid, which gives your attack back after a beat |
| Cube      | A box that hands out one special                                        |
| Special   | One of twelve one-time powers                                           |
| The rim   | The outer edge of the board, which drops off near the end               |
| Hazard    | A part of the board that hits: sweeper, piston, pop bumper              |

## The loop

**Thirty seconds from the middle of a round.** You are at 84% and holding a Rocket. Brick is at 30%
by the far rail, and Dart is at 110% near a pit. The rocket would finish Dart, but to line it up you
must drive past Brick, whose slam is ready. You boost round the outside, fire, and Dart goes over:
a point, and half a boost back. Brick lands beside you. You are in the air, the piston's lane is
blinking under you, and you steer to come down behind it. A cube drops in at the middle, and everyone
turns toward it.

**How a round ends.** After 120 seconds the most points win. A fall costs a second and a replay of
it, never the round. Results stay for 9 s and the next round starts on the next board.

**Skills:** `game-balance` → "Core loop construction", `onboarding` → "Failure & retry",
"Session shape"

## Controls and feel

| Action  | Keys            | Touch        | Gamepad   | What it does, with numbers                            | The feel it is after   |
| ------- | --------------- | ------------ | --------- | ----------------------------------------------------- | ---------------------- |
| Drive   | W S A D, arrows | Stick        | Stick     | Up is the pedal, sideways the wheel; top speed 20 m/s | A heavy toy, never ice |
| Attack  | Space, J, X     | Big button   | A, X, RT  | The car's own attack                                  | Wind-up, then a bonk   |
| Special | E, L, C         | Item button  | Y, LB     | Uses the special in hand                              | A present, opened      |
| Boost   | Shift, K, Z     | Ring button  | B, RB, LT | 1.5× speed for 1 s; 5 s to refill; rams others        | A shove in the back    |
| Pause   | Escape          | Page's Pause | Start     | Pause menu                                            | None                   |

The camera sits behind the car and turns with it, tipped down 42°, and holds still while you tumble.

The moment that has to feel best is a knock-off. Against a car at 0% a blow of throw 4 moves it a
car length; at 100% it flies 2.6 times as far. A miss costs more than a hit: up to half as long
again to reload.

**Skills:** `game-feel`, `gamepad`

## Rules and systems

### Damage and throw

Each point of damage adds 1.6% to the throw, up to 300. A heavy car flies less. A fall wipes it, so
a badly hurt car has a reason to gamble.

### Stun, juggles and rebounds

A hit takes the wheel away for 0.7 s at most, shorter than the fastest reload of 0.9 s, so one car
can't hold another. Each further blow in a juggle stuns and lifts three quarters of the one before.
A rebound gives the attack back after 0.1, 0.2, 0.4, then 0.8 s, so a car against a rail takes
three or four blows and then drives away.

### Knock-offs

A point for the car with the credit, and half a boost bar back. A fall without credit costs its own
driver a point, never below zero. Waiting in the middle is the lazy play: it loses the cubes, and the
sweeper is there.

### Coming back

Back on the board after 1 s, safe for 1.5 s, or until the car attacks or drives into another.

### The rim

With 35 s left the rim blinks for 3 s and falls, with its pads and pistons and anyone on it.

### Bots

They fill the board to eight, leave a seat when a person joins, and don't swing at a person in the
first 6 s.

**Skills:** `game-balance` → "Cost & power curves", `references/fair-fights.md`; `3d-action` →
`references/enemies.md`

## Content

Speed, grip and weight are multiples of an even car.

| Car     | Attack   | Does                            | Damage, throw | Reload hit / miss, s | Speed | Pick-up | Turn | Weight |
| ------- | -------- | ------------------------------- | ------------- | -------------------- | ----- | ------- | ---- | ------ |
| Bumper  | Punch    | A spring bumper straight ahead  | 14, 3.9       | 0.9 / 1.3            | 1     | 1       | 1    | 1      |
| Dart    | Dash     | Throws itself three car lengths | 12, 4.9       | 0.9 / 1.4            | 1.14  | 1.15    | 1.08 | 0.95   |
| Brick   | Slam     | Hops; all within 4.3 m fly out  | 16, 4.2       | 2.2 / 2.6            | 0.86  | 0.85    | 0.88 | 1.26   |
| Popper  | Pop shot | A puck, 18 m                    | 10, 4.6       | 0.9 / 0.9            | 0.97  | 1       | 1    | 0.9    |
| Scoop   | Flip     | Lobs the car ahead over rails   | 15, 4.2       | 1.3 / 1.7            | 0.98  | 1       | 0.95 | 1.18   |
| Twister | Whirl    | Bats away all within 3 m        | 8, 3.3        | 1.9 / 2.2            | 1.02  | 1.05    | 1.12 | 0.9    |

Cubes drop from 4 s on, about sixteen pads a board, each every 11 s. Cars at the back of the field
are dealt more of the hard hitters.

| Special   | Effect, with numbers                        | Best against               |
| --------- | ------------------------------------------- | -------------------------- |
| Rocket    | 18 damage, straight, splash of 3.4 m        | A hurt car far away        |
| Seeker    | 14 damage, turns after a car for 4.5 s      | A car that runs            |
| Mine      | 20 damage, armed after 0.7 s, lies for 25 s | A narrow bridge            |
| Oil slick | No steering across it, lies for 10 s        | Cars behind you near a pit |
| Shockwave | 14 damage to all within 7.5 m               | A crowd round you          |
| Magnet    | Pulls all within 9 m to your nose, 3 damage | Before your own attack     |
| Zap       | 8 damage, stalls all within 9 m for 0.8 s   | Cars on a piston's lane    |
| Shield    | Takes the next blow, for 8 s                | High damage                |
| Giant     | Bigger, heavier, harder for 7 s             | The last 35 s              |
| Turbo     | 4 s of boost that doesn't drain             | Ramming                    |
| Wrench    | Mends all damage                            | 100% and more              |
| Spring    | A hop, and a stomp for 10 damage within 4 m | A way out of a corner      |

| Hazard     | What it asks of the player | Damage | Tell                        |
| ---------- | -------------------------- | ------ | --------------------------- |
| Sweeper    | Cross behind the arm       | 10     | A red ring shows its reach  |
| Piston     | Don't stop in its lane     | 12     | The lane blinks for 0.9 s   |
| Pop bumper | Don't back into it         | 5      | Pink, with a cream cap      |
| Ram        | Turn to face it            | 5      | The other car's boost flame |
| Pit        | Keep off the edge          | A fall | Hazard stripes round it     |

| Board      | What it tests           | Contents                                                        | Landmark          |
| ---------- | ----------------------- | --------------------------------------------------------------- | ----------------- |
| Pinball    | The basics              | Side pits with ramps over them, a sweeper                       | The sweeper       |
| Crossroads | Holding a narrow place  | A railed round plaza, a drain, pop bumpers, four roads, pistons | The drain         |
| Ring Road  | Speed and the chase     | A track round an island, two slots, two sweepers                | The island        |
| Hole Punch | Steering while fighting | A sheet of pits, short rails, two ramps                         | The binder row    |
| Twin Decks | Choosing a bridge       | Two decks, three bridges, pistons on the outer two              | The middle bridge |
| Clockwork  | Timing                  | Two hands turning against each other, a cube on every hour      | The hands         |

All rounds last 120 s.

**Skills:** `level-design` → "Waves & arenas", `game-balance` → "Reward scheduling & loot"

## Progression

- In a round: cubes from 4 s, damage that builds, and the rim at 85 s for a tight last half minute.
- Between rounds the board changes in a fixed order, and cubes deal different specials.
- A first-time player has seen every board in 13 minutes and every car in six rounds.
- Car, colour and sound are kept in the browser. Nothing is unlocked.

**Skills:** `game-balance` → "Feedback loops & prestige", "Reasons to come back"; `onboarding` →
"Difficulty curve"

## The first minute

1. The title is a menu beside your car on its turntable. PLAY is first.
2. A 4 s count. Each car starts at the head of a clear lane, so the pedal can be learned.
3. For 6 s no bot swings at you.
4. The first cube falls at 4 s with a beam above it. Taking it names the special and what it does.
5. The first blow you take explains damage in one line.
6. The first fall plays back at a third of the speed and names who did it.

**Skills:** `onboarding`

## Look

- **Style**: Pixel, over low-poly 3D. The rules are in [`art/LOOK.md`](../art/LOOK.md).
- **Place and hour**: a desk under one high sun, with cones, dice and paint pots around the board.
- **View**: 3D, low behind the car.
- **Palette**: the ground is the darkest thing. Stripes mean danger and nothing else has them.
- **Readable at a glance**: your car (an arrow in its colour), the edge, a lane that blinks.
- **Never**: outlines, soft shadows, smoke that fades.

**Skills:** `art-style`, `pixel-art-direction`, `vfx`

## Assets

None to make: cars, boards, effects and sounds are code.

## Sound

There is no music.

| Event                    | Sound                     | Priority |
| ------------------------ | ------------------------- | -------- |
| Your attack lands        | The car's own bonk        | 1        |
| Knock-off                | A falling whistle and out | 1        |
| Attack ready             | A tick                    | 2        |
| Cube taken, special used | One sound for each        | 2        |
| Piston and rim warnings  | Warning                   | 2        |
| Boost, ram, rebound      | Engine, crunch, ping      | 3        |

**Skills:** `audio`

## Screens and HUD

Title (PLAY, GARAGE with CAR and PAINT, CONTROLS, SOUND) → count → round → results → count. CHANGE CAR
on the results opens the garage. The HUD shows points and time at the top, your damage and special
by the thumb, a percentage over every car, and a round radar with the floor, holes, cars and cubes.

The game starts muted, with a speaker on the title and in the pause menu and no mute key. Escape
pauses, and there is no pause button on screen during play
([library rules](../../README.md#conventions)).

**Skills:** `game-ui`

## Playing together

Eight cars, everyone for themselves. A joiner takes a bot's seat in the middle of a round; a leaver
gives it back. Each player simulates their own car and only its owner throws it, so lag moves the
moment and never the result. More in the [README](../README.md#multiplayer).

**Skills:** `multiplayer` → "Quick match, lobbies, private rooms", "Bots that fill a lobby"

## Technical

- **Engine**: three.js with Rapier. Port 5197.
- **Devices**: a laptop and a mid-range phone in landscape (default).
- **Test states**: `active-play`, `cubes`, `shrink`, `finale`, `results`, `special-<name>`, `hurt`,
  `bonk`, `replay`, `next-map` and the title's screens. The README lists them all.
- **Unusual**: eight cars in real physics, and a push that has to cross the network.

**Skills:** `threejs`, `playtest` → "The diagnostics contract", `ship-ready`

## Scope

- **First release**: as above, live.
- **Later**: music that tightens when the rim goes _(change)_; teams of two _(change)_.
- **Not in this game**: car upgrades, damage that changes how a car drives, races, lives.

**Skills:** `finish-it` → "The cut list"

## Milestones

### M0: live today

- **Proof:** `pnpm --filter @repo/bonk-derby test`. In `node tools/balance.mts 96` every car scores
  within 12% of the mean, and a round has 17 to 20 falls, one in six without credit.

### M1: a stranger stays on the board

- **Build:** nothing new. Test the live build, then repair what the newcomer stumbles on.
- **Skills:** `game-review`, `onboarding`, `game-feel`.
- **Proof:** a fresh agent knows within 30 seconds that the goal is to knock others off. In its second
  round fewer than half of its falls are its own doing, and it scores a knock-off.
- **If it fails:** the car brakes by itself at an edge while not boosting, for the first two rounds.

### M2: the last 35 seconds sound like it _(change)_

- **Build:** music with a second layer that comes in when the rim blinks.
- **Skills:** `audio`.
- **Proof:** a recording of `shrink` has the new layer within one beat of the first blink.
  Only people can show this: that the end feels tighter.

## Open questions

| Question                                              | Default today       | Gets expensive after |
| ----------------------------------------------------- | ------------------- | -------------------- |
| A camera behind the car, or one fixed over the board? | Behind the car      | M1                   |
| Should the game have music?                           | No                  | M2                   |
| Should anything be unlocked over time?                | No                  | M2                   |
| Everyone for themselves only, or teams as well?       | For themselves only | M2                   |

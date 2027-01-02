# Skyreavers: game design document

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

- **Hook**: up to four friends in loud little planes take a flying battleship apart, piece by piece.
- **Feeling**: the player feels like a daredevil in a comic, because the way through the flak is a
  roll at the last moment, because the best targets sit deep inside its fire.
- **References**: _Crimson Skies_ for the air pirates, _Star Fox_ for the roll and the big enemy, _Sky
  Force_ for a raid of ten minutes. Different here: a CHASE key flies you onto the marked target, so
  nobody spends the raid circling.
- **Player and place**: one person, or up to four friends, at laptops or on phones, for one raid.
- **Pillars**: always something in front of the nose. The score is shared, the planes aren't. The
  battleship is a place and not a health bar.
- **Riskiest assumption**: that somebody who never flies in games hits a fighter in their first
  minute.
- Title: Skyreavers. Slug: `skyreavers.vibedgames.com`.

## Terms

| Term        | Meaning                                                              |
| ----------- | -------------------------------------------------------------------- |
| Raid        | One run: RAID: SKYLARK, in four steps                                |
| Flight      | One group of the escort                                              |
| Gadget      | The second weapon: Seekers, Arc, Scorch or Grapple                   |
| Heat        | What firing adds to the barrels; at 100 they jam until cool          |
| Chase       | A few seconds in which the plane flies itself onto the marked target |
| Chain       | Kills less than 6.7 s apart, which multiply points                   |
| Planes      | How many a pilot has left                                            |
| Dreadnought | The airship, with flak guns, four engine pods and a boiler           |

## The loop

**Thirty seconds from the middle of a raid.** Two engine pods burn and two are left. The mark is on
the far one, below the keel, with a mine between. Your barrels are at 80 heat. A Bruiser is on your
tail, and it doesn't shoot, it rams. Roll now and lose the line on the pod, or trust the roll to be
back in time? You send the Seekers at the pod, roll left, the Bruiser goes past into the hull, and
the chain is at five. The pod blows, the ship leans, and the boiler opens.

**How a raid ends.** Win: the boiler goes, and the ship falls for 3.6 s. Lose: every pilot is out of
planes. The result shows each pilot's part of the score and starts the raid again, or on another
level.

**Skills:** `game-balance` → "Core loop construction", `onboarding` → "Failure & retry",
"Session shape"

## Controls and feel

| Action      | Keys                | Touch  | Gamepad    | What it does, with numbers                           | The feel it is after    |
| ----------- | ------------------- | ------ | ---------- | ---------------------------------------------------- | ----------------------- |
| Steer       | Mouse, WASD         | Stick  | Left stick | 57 to 79 m/s forward, always                         | Lean into it            |
| Fire        | Left click, Space   | FIRE   | RT, A      | Guns; 2.8 to 13 heat a shot                          | Rattle, and tracers     |
| Gadget      | Right click, X      | GADGET | X          | Ready again in 3.85 to 5.4 s                         | One big answer          |
| Next gadget | Wheel, C, 1 to 4    | SWAP   | Y          | Changes the gadget                                   | None                    |
| Chase       | F                   | CHASE  | B          | 8, 4 or 2.5 s by level, then a rest of 1.5, 3 or 4 s | The plane knows the way |
| Roll        | Q, E, middle button | ROLL   | LB, RB     | 0.67 s in which fire misses                          | Ha, missed me           |
| Afterburner | Shift               | BOOST  | LT         | 48 m/s faster for 3.4 s, then it must fill again     | Kicked in the back      |

The camera follows behind the plane and looks a little ahead of it.

The moment that has to feel best is a pod blowing up as you pass under it. Firing in short bursts
keeps the guns alive; holding the button jams them for 1.26 s.

**Skills:** `game-feel`, `gamepad`

## Rules and systems

### Heat

Each shot adds heat, and cooling starts when you stop. At 100 the guns jam. Holding the trigger is
the lazy way, and it leaves you with no guns in the middle of a pass.

### Chase

It steers, and doesn't shoot. It makes aiming possible for a beginner on Cadet and is a small help on
Daredevil.

### Chain

Kills within 6.7 s of each other build a chain on every point. It asks the crew to stay together.

### Planes and repair

A shot-down pilot returns behind the target while planes are left. Armour comes back only when the next
step starts: all of it on Cadet, 48% on Veteran, 26% on Daredevil. A pilot with no planes left comes
back then too, with one.

### More pilots

The armada has 30% more health for each pilot after the first, and sends more fighters at once.

**Skills:** `game-balance` → "Cost & power curves", `references/fair-fights.md`; `3d-action` →
`references/enemies.md`

## Content

| Plane      | Role        | Armour | Speed, m/s | Turning | Guns            | Damage | Shots a second | Heat a shot |
| ---------- | ----------- | ------ | ---------- | ------- | --------------- | ------ | -------------- | ----------- |
| Rust Hound | All-rounder | 120    | 66         | 1.59    | Chattergun pair | 9      | 11.6           | 4.35        |
| Swiftlet   | Fast        | 90     | 79         | 1.87    | Buzzsaw gatling | 6      | 19.2           | 2.77        |
| Boarhide   | Heavy       | 160    | 57         | 1.38    | Thumper pair    | 19     | 3.4            | 13          |

| Gadget  | Does                               | Ready again, s | Reach, m |
| ------- | ---------------------------------- | -------------- | -------- |
| Seekers | Six darts that home                | 4.8            | 570      |
| Arc     | A shock that jumps from foe to foe | 5.4            | 342      |
| Scorch  | A short cone of flame              | 3.85           | 129      |
| Grapple | Pulls a fighter in close           | 4.15           | 360      |

Health below is before the level's factor: 0.87, 1.05 and 1.16.

| Foe        | What it asks of the player      | Health  | Speed, m/s | Damage        | Tell                | Points |
| ---------- | ------------------------------- | ------- | ---------- | ------------- | ------------------- | ------ |
| Striker    | Get behind it                   | 96      | 64         | 2 shots of 9  | Cyan trail; 0.38 s  | 300    |
| Lobber     | Kill it before it lines up      | 162     | 45         | 3 shots of 15 | Amber trail; 0.69 s | 300    |
| Bruiser    | Roll: it rams                   | 76      | 67         | The ram       | Red trail           | 300    |
| Ace        | Turn with it, or call a friend  | 143     | 76         | 3 shots of 12 | Pink trail; 0.38 s  | 300    |
| Mine       | Look where you fly (18 of them) | One hit | 0          | The blast     | Bobs, blinks        | 40     |
| Flak gun   | Come in from its blind side     | 274     | 0          | Flak          | 0.73 s              | 540    |
| Engine pod | A long pass under fire          | 260     | The ship's | Fire          | 0.73 s              | 770    |
| Boiler     | One brave straight line         | 640     | The ship's | Fire, fast    | 0.58 s              | 2200   |

| Step                  | Goal               | What it teaches or tests           | Foes on Cadet, Veteran, Daredevil |
| --------------------- | ------------------ | ---------------------------------- | --------------------------------- |
| 1 Thin the escort     | Down three flights | Chasing, rolling, each kind of foe | 9, 13, 15                         |
| 2 Spike the flak guns | 3 batteries        | Coming in low                      | Guns and newcomers                |
| 3 Kill the engines    | 4 pods             | Long passes among mines            | Pods, mines, aces                 |
| 4 Gut the boiler      | The boiler         | All of it at once                  | The boiler and the rest           |

| Level     | Planes | Damage taken | Foes' reload | Points |
| --------- | ------ | ------------ | ------------ | ------ |
| Cadet     | 3      | ×0.68        | ×1.27        | ×0.75  |
| Veteran   | 3      | ×1           | ×0.97        | ×1     |
| Daredevil | 2      | ×1.18        | ×0.79        | ×1.5   |

**Skills:** `level-design` → "Genre contracts"

## Progression

- In a raid every step has a new kind of target, and the last two bring the ship to life.
- Two raids differ by level, sky, plane, gadget and crew. The order of steps and foes doesn't change.
- A first-time player has met everything in one raid. This is the thinnest part of the design, and M2
  is about it.
- Nothing is unlocked.

**Skills:** `game-balance` → "Feedback loops & prestige", "Reasons to come back"; `onboarding` →
"Difficulty curve"

## The first minute

1. The title shows plane, gadget, level and sky, all chosen already. One button starts.
2. 2.6 s of launch, in which the plane flies itself out.
3. The first flight comes head-on, with a mark on the nearest and CHASE lit.
4. Pressing CHASE puts a fighter in the sights: the first hit comes from there.
5. The first Bruiser comes with the words to roll.

**Skills:** `onboarding`

## Story and characters

The Skylark belongs to sky pirates, and the crew wants it gone. A bark over the radio tells each
step, in one line. Nobody has to read to play.

## Look

- **Style**: Comic, with cel shading and ink outlines.
- **Place and hour**: seas of cloud among mesas, under one of four skies: sunset, storm, night, day.
- **View**: 3D, behind the plane.
- **Palette**: every kind of foe has one colour, on its trail and its name. Warm is yours.
- **Readable at a glance**: the mark, a shot coming at you, the heat on the guns.
- **Never**: a sky so busy that a tracer is lost in it.

**Skills:** `art-style`, `art-direction`, `vfx`

## Assets

None to make: planes, ship, sky, effects and sounds are code. The trailer's media is in
`public/media`.

## Sound

There is no music.

| Event                   | Sound                         | Priority |
| ----------------------- | ----------------------------- | -------- |
| Your guns, your hits    | Rattle by plane; metal        | 1        |
| Jam                     | A clank and steam             | 1        |
| You are shot at         | Cracks past the ear           | 1        |
| Pod or boiler blows     | The largest blast in the game | 1        |
| Gadget                  | One for each                  | 2        |
| Own engine, boost, roll | Engine, by speed              | 3        |

**Skills:** `audio`

## Screens and HUD

Title → raid → result → raid. In play: armour, planes left, heat and gadget near the sights; the
step's goal and its count at the top; score and chain; a mark with its distance; names of the crew.

The game starts muted, with a speaker on the title and in the pause menu and no mute key. Escape
pauses, and there is no pause button on screen during play
([library rules](../../README.md#conventions)).

**Skills:** `game-ui`

## Playing together

One to four pilots against the armada, in one room for each level, joined on starting. Anyone can come
in during a raid. The score is shared, and each pilot has their own planes. A leaver is simply gone,
and the raid survives its host. Alone it is the same raid, with a softer armada.

**Skills:** `multiplayer` → "Quick match, lobbies, private rooms", "Bots that fill a lobby"

## Technical

- **Engine**: three.js. Port 5198.
- **Devices**: a laptop and a mid-range phone in landscape (default).
- **Test states**: `active-play`, `stage-1` and up, `?auto`.
- **Unusual**: an airship people fly around and under, which must be solid everywhere.

**Skills:** `threejs`, `playtest` → "The diagnostics contract", `ship-ready`

## Scope

- **First release**: as above, live.
- **Later**: a second raid _(change)_; music for the four steps _(change)_.
- **Not in this game**: landing, missiles to buy, players against players, a campaign map.

**Skills:** `finish-it` → "The cut list"

## Milestones

### M0: live today

- **Proof:** `pnpm --filter @repo/skyreavers test`.

### M1: a stranger shoots one down in the first minute

- **Build:** nothing new. Test the live build, then repair what the newcomer stumbles on.
- **Skills:** `game-review`, `onboarding`, `game-feel`.
- **Proof:** a fresh agent on Cadet uses CHASE without being told, downs a fighter in its first
  minute and finishes the first step in two tries. A scripted pilot who only holds fire and CHASE
  doesn't finish Veteran.
- **If it fails:** shots bend a little toward the mark on Cadet, and the first flight doesn't shoot
  for 10 s.

### M2: a second raid that plays differently _(change)_

- **Build:** a convoy of three small ships that must be stopped before they reach the clouds, so the
  crew has to split up. It uses the four foes that exist, and one new one.
- **Skills:** `level-design`, `game-balance`, `multiplayer`.
- **Proof:** scripted crews of one and of four both win it on Cadet, and a crew that stays together
  loses it on Veteran.

## Open questions

| Question                                                | Default today            | Gets expensive after |
| ------------------------------------------------------- | ------------------------ | -------------------- |
| One raid, or a second?                                  | One                      | M2                   |
| Should a pilot who is out come back with the next step? | Yes, with one plane      | M2                   |
| Should the game have music?                             | No                       | M2                   |
| A room for friends by link on the title?                | Only through the address | M2                   |

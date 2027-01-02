# Crazy Waymo: game design document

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

- **Hook**: a driverless taxi with no manners in the real San Francisco, on its real streets, at the
  hour it is there now.
- **Feeling**: the player feels gleefully reckless, because drifts and near misses pay only with a
  passenger aboard, because the hills throw the car into the air.
- **References**: _Crazy Taxi_ for the fares and the arrow, _Burnout_ for paying close calls. Different
  here: the city is the real one, and everyone online drives in it at once.
- **Player and place**: anyone, with an extra smile for those who know the city, on a laptop or a phone,
  for five minutes.
- **Pillars**: the city is the star. Style pays. Nobody needs to read anything.
- **Riskiest assumption**: that people keep driving when no clock runs: today a run never ends.
- Title: Crazy Waymo. Slug: `crazy-waymo.vibedgames.com`. It plays on a real brand's name.

## Terms

| Term     | Meaning                                             |
| -------- | --------------------------------------------------- |
| Fare     | A passenger, and what they pay                      |
| Tier     | Short, medium or long: green, amber, red            |
| Ride     | From pickup to drop-off                             |
| Patience | What a passenger has; at none they get out          |
| Tip      | Extra for speed, up to $120                         |
| Combo    | Fares one after another, which multiply pay up to 8 |
| Par      | The time a ride should take                         |
| Boost    | A tank filled by drifting                           |
| Skin     | The company the car belongs to                      |

## The loop

**Thirty seconds from the middle of a run.** Combo at 4, passenger aboard, to Coit Tower. The arrow points
up the hill, where a line of traffic crawls. The left lane is free and oncoming. You brake into the corner,
drift, the tank fills and pays, and you boost into the gap: near miss, near miss. Over the crest the
car takes off. The brake would save the landing, and the patience bar says no. A street lamp goes. So
does a hydrant. 1.2 s to spare.

**How a run ends.** It doesn't. R or the pause menu starts again, and the best total is kept. The code
still holds a clock of 75 s and seconds won by each fare, but the clock doesn't run and isn't shown. See M1.

**Skills:** `game-balance` → "Core loop construction", `onboarding` → "Failure & retry",
"Session shape"

## Controls and feel

| Action   | Keys        | Touch             | Gamepad    | What it does, with numbers                     | The feel it is after    |
| -------- | ----------- | ----------------- | ---------- | ---------------------------------------------- | ----------------------- |
| Go       | W, Up       | HOLD              | RT         | To 30 m/s                                      | Eager                   |
| Brake    | S, Down     | BRAKE             | LT         | Stops, then reverses                           | The nose dips           |
| Steer    | Left, Right | Drag              | Left stick | Brake in a corner and it drifts                | Heavy, then loose       |
| Boost    | Shift       | The flame         | B, RB      | To 44 m/s; 34 of the tank a second             | Kicked in the back      |
| City map | Tab         | Tap the minimap   | None       | Tap a street, and the taxi drives itself there | It's a Waymo, after all |
| Restart  | R           | In the pause menu | None       | A new run at once                              | None                    |

The camera chases the car, and widens with speed.

The moment that has to feel best is a drift round a corner into a boost: 50 of the tank for each second
of drift against 5 for simply driving. Dull driving fills it in twenty seconds, a good drift in two.

**Skills:** `threejs` → "Vehicles", `game-feel`

## Rules and systems

### Fares

Three wait nearby, the first 3 to 5 tiles away. Pay is $60 and $14 a tile, times the tier, plus the tip,
times the combo. Stopping within 5 m picks up and drops off.

### Patience

About twice the par (2.2 times). At none the passenger gets out and the combo is gone.

### Combo

Up to 8. Its 10 s run only with a passenger aboard, so looking for the next one costs nothing.

### Style

Only with a passenger: a drift pays $40 a second, air the same, a near miss $25 to $75 and 10 of the
tank, a smashed prop $5. Circling one lamp for the drift money is the lazy way, and patience ends it.

### Knocks

Traffic costs $12 and more with speed, $80 at most. There is no damage to the car.

### Garages

Around the city. A skin costs money of this run, and is then yours.

**Skills:** `game-balance`, `game-feel`, `threejs`

## Content

| Tier   | Tiles    | Pays | How often |
| ------ | -------- | ---- | --------- |
| Short  | 4 to 16  | ×1   | 45%       |
| Medium | 17 to 40 | ×1.2 | 35%       |
| Long   | 41 to 90 | ×1.5 | 20%       |

| Skin     | Its joke       | Price   |
| -------- | -------------- | ------- |
| Waymo    | The original   | Free    |
| Cruise   | Pour one out   | $30     |
| Zoox     | The toaster    | $130    |
| Lyft     | Pretty in pink | $600    |
| Uber     | The dear one   | $15,700 |
| Cybercab | The dearest    | $44,000 |

All drive the same. Each has lines of its own for passengers and passers-by.

| City          | What it tests            | Contents                                                                   | Landmarks    | Length  |
| ------------- | ------------------------ | -------------------------------------------------------------------------- | ------------ | ------- |
| San Francisco | Which way, and how brave | Real streets and hills, 88 cars of traffic at 8 to 18 m/s, things to smash | Listed below | Endless |

Landmarks: Golden Gate Bridge, Bay Bridge, Transamerica Pyramid, Salesforce Tower, Coit Tower, Ferry
Building, Painted Ladies, Sutro Tower, Dragon Gate, Alcatraz, City Hall, Palace of Fine Arts, Twin Peaks,
de Young, Conservatory of Flowers, two windmills, Cliff House, Fort Point, Oracle Park, Lombard Street.

**Skills:** `level-design` → "Exploration"

## Progression

- In a run, pay grows with the combo, and longer fares lead to new parts of the city.
- Runs differ by where the fares are, by traffic, by the hour, and by who else is there.
- A first-time player has met every rule in five minutes. The city lasts far longer.
- Without a clock there is no peak and no end. That is the weakest part of the design.
- The best total, skins and settings are kept in the browser.

**Skills:** `game-balance` → "Feedback loops & prestige", "Reasons to come back"; `onboarding` →
"Difficulty curve"

## The first minute

1. The title shows the taxi in the city. One button, and the first passenger is a few tiles ahead.
2. An arrow over the car points there, in the colour of the tier.
3. The passenger gets in and the arrow turns cyan. That is the rule.
4. The first drift and the first boost each have one hint, once.
5. The first money flies up at the drop-off, and the next three wait.

**Skills:** `onboarding`

## Story and characters

None, but everybody talks: passengers, passers-by and other drivers have short lines, by skin. Jokes are
about cars without drivers and never about people.

## Look

- **Style**: Cartoon, clean and sunny, with light ink lines on the cars.
- **Place and hour**: San Francisco at its real hour, with its fog.
- **View**: 3D, behind the car.
- **Palette**: pale houses, blue bay. Green, amber and red only for fares, cyan only for the one aboard.
- **Readable at a glance**: the arrow, the next car to avoid, the way the street bends.
- **Never**: a tree or a roof between the camera and the car.

**Skills:** `art-style`, `art-direction`, `vfx`

## Assets

None to make: models, map and sounds are in `public`. The city is baked from real street data; read
[`AGENTS.md`](../AGENTS.md) before changing the world, since a change needs a new bake.

## Sound

- **Music**: a light loop, quiet, off in the pause.

| Event                       | Sound                     | Priority |
| --------------------------- | ------------------------- | -------- |
| Own motor, tyres            | An electric hum, by speed | 2        |
| Pickup, drop-off            | A chime; a till           | 1        |
| Near miss, air, landing     | A whoosh; a thump         | 1        |
| Patience low, passenger out | A warning; a slammed door | 1        |
| Crash, smash                | By what was hit           | 2        |
| Skin bought                 | A fanfare                 | 2        |

**Skills:** `audio`

## Screens and HUD

Title → drive, with pause, map and garage over it. In play: money and combo on top, the fare card with
place, distance and patience, minimap, speed, tank. An arrow in the world shows the way.

The game starts muted, with a speaker on the title and in the pause menu and no mute key. Escape
pauses, and there is no pause button on screen during play
([library rules](../../README.md#conventions)).

**Skills:** `game-ui`

## Playing together

Everybody, up to 64, is in the same city and drives their own run. You see cars and bubbles; nobody can
take your fare or stop your car. Who leaves is gone. Without a server it is the same after 8 s, alone.

**Skills:** `multiplayer`

## Technical

- **Engine**: three.js with Rapier. Port 5193.
- **Devices**: a laptop and a mid-range phone (default); `tools/device-benchmark.html` measures both.
- **Test states**: `active-play`, and the hooks in [`AGENTS.md`](../AGENTS.md).
- **Unusual**: a whole real city, streamed, on a phone.

**Skills:** `threejs`, `playtest` → "The diagnostics contract", `ship-ready`

## Scope

- **First release**: as above, live.
- **Later**: a shift of 75 s with a result _(change)_; the same shift for everyone each day _(change)_.
- **Not in this game**: damage, police, walking, other cities, cars that drive differently.

**Skills:** `finish-it` → "The cut list"

## Milestones

### M0: live today

- **Proof:** `pnpm --filter @repo/crazy-waymo test`.

### M1: find out whether driving needs a clock _(change)_

- **Build:** a second button on the title: SHIFT. 75 s, each fare adds 8 to 20 s up to 90, the last ten
  seconds are called, and the result shows fares, best drift and best air. The numbers are in `FARE`
  already. The endless drive stays as it is.
- **Skills:** `game-balance`, `game-ui`, `game-review`.
- **Proof:** a fresh agent finishes a shift and can say how it would do better. A scripted careful driver
  ends within 2 minutes, and one who drifts and boosts earns at least half as much again.
  Only people can show this: three of five start a second shift without being asked.
- **If it fails:** the shift goes, the endless drive stays, and the hidden clock leaves the code.

### M2: the same shift for everyone _(change)_

- **Build:** one shift a day with the same fares for all, and a line to copy with the total.
- **Skills:** `game-ui`, `multiplayer`.
- **Proof:** two browsers get the same fares in the same order on one day.

## Open questions

| Question                                           | Default today              | Gets expensive after |
| -------------------------------------------------- | -------------------------- | -------------------- |
| Should a run have a clock?                         | No; M1 tries one beside it | M1                   |
| Is the use of real company names all right?        | Yes, as a joke             | Any time             |
| Should other drivers be able to compete for fares? | No                         | M2                   |
| A skin that drives differently?                    | No                         | M2                   |

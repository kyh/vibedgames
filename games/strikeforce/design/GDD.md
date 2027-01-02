# Strikeforce: game design document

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

- A reload of the page keeps your seat in a match for a minute, with kills and health.
- The host of a private match can kick and ban players. Quick matches have neither.

Nothing else is on record as the owner's choice. The rest of this document describes the build
as it is, and the parts that cost most to change are under Open questions. Move a line here
when the owner confirms it.

## Pitch

- **Hook**: a shooter that opens in a browser tab and feels like a big one: rain, wet streets, a heavy
  rifle, and roofs you can climb to.
- **Feeling**: the player feels tense and then sharp, because there are no name plates, because
  whoever fires shows up on everybody's radar.
- **References**: _Call of Duty_ for the speed of a deathmatch, _Titanfall_ for going over things, _The
  Last of Us_ for a soldier with weight. Different here: nothing to install, and the city is the same
  in three modes.
- **Player and place**: someone who plays shooters, at a laptop with a mouse, for a ten-minute match or
  a short mission.
- **Pillars**: the gun feels heavy before anything else does. What you see is what stops bullets.
  Noise gives you away.
- **Riskiest assumption**: that aim and frame rate in a browser are good enough for a shooter player
  to stay for a second match.
- Title: Strikeforce. Slug: `strikeforce.vibedgames.com`.

## Terms

| Term       | Meaning                                                       |
| ---------- | ------------------------------------------------------------- |
| Deathmatch | Online, everyone for themselves                               |
| Mission    | Alone: cut three relays and reach the boat                    |
| Holdout    | Alone: waves without end                                      |
| Operator   | A player, in a coyote kit with an orange band                 |
| Crew       | The Harbormaster's men: riflemen and heavies, with a red band |
| Relay      | A box that is cut by holding a key for 2.4 s                  |
| Ping       | The mark on the radar where a shot was fired, for 2.5 s       |
| Token      | The right of a crew member to fire; only a few exist at once  |
| ADS        | Aiming down the sights                                        |

## The loop

**Thirty seconds from the middle of a deathmatch.** A shot pings two streets west. You have nineteen
rounds and 60 health. You could reload behind the van and let them come, or cross the alley by the
roofs and arrive above the ping before they have moved. You vault the barrier, climb the yellow
ledge, sprint and jump. They are below, looking at the corner you would have come from. Firing will
put you on the radar as well. You aim at the head: two rounds.

**How it ends.** Deathmatch: first to 25 kills, or the most after ten minutes, then 10 s of results and
a new match. A death costs 3 s. Mission: the boat, or a death and a retry from the last relay.
Holdout: one life, and a best score.

**Skills:** `game-balance` → "Core loop construction", `onboarding` → "Failure & retry",
"Session shape"

## Controls and feel

| Action             | Keys              | Touch       | Gamepad     | What it does, with numbers                               | The feel it is after    |
| ------------------ | ----------------- | ----------- | ----------- | -------------------------------------------------------- | ----------------------- |
| Move               | WASD              | Left thumb  | Left stick  | Walk; sprint on Shift                                    | Boots on wet stone      |
| Look               | Mouse, arrows     | Right thumb | Right stick | 74° of view, 76.5° at a sprint                           | Exact                   |
| Fire               | Left click, Enter | FIRE        | RT          | Rifle 720 rounds a minute, sidearm 420                   | A shove in the shoulder |
| Aim                | Right click       | AIM         | LT          | 0.18 s to the sights; ten times as exact as from the hip | Held breath             |
| Reload             | R                 | RELOAD      | X           | 30 rounds, with 150 more                                 | Every step can be heard |
| Swap               | Q, 1, 2, wheel    | SWAP        | Y           | Rifle and sidearm                                        | None                    |
| Jump, vault, climb | Space             | JUMP        | A           | Over low barriers, up yellow ledges, roof to roof        | Over and on             |
| Crouch             | C, Ctrl           | CROUCH      | B, LB       | Lower and steadier                                       | None                    |
| Melee              | F                 | None        | None        | A blow at arm's length                                   | Last resort             |
| Use                | Hold E            | USE         | Hold X      | Cuts a relay in 2.4 s                                    | Too long                |
| Scores             | Hold Tab          | None        | None        | The table                                                | None                    |

First person, with legs when you look down.

The moment that has to feel best is a headshot with the rifle: one round, four times 26. To the body
it takes four, and from the hip at a run most of them miss.

**Skills:** `game-feel`, `gamepad`

## Rules and systems

### Damage

100 health. Head hits count four times. 120 is the most one hit can do. In deathmatch health is whole
again only after a death; in the solo modes it returns after 5.5 s without a hit on Hard, and after 7 s
on Brutal.

### Radar

A shot marks its place for everyone for 2.5 s. Camping a roof is the lazy way, and the first shot from
there gives it away.

### Coming back

After 3 s, at the place furthest from every enemy.

### Things that blow up

Red barrels: 50 health, 170 damage within 6.5 m. Gas bottles: 70 health, 210 within 7.5 m.

### Bots

They bring a deathmatch to six. They react late, fire slowly and do 16 a hit, and each leaves when a
person comes.

### The crew

They patrol, hear, search, and call each other. Only two to five may fire at once, by level, so a
fight against nine can be read.

**Skills:** `game-balance` → "Cost & power curves", `references/fair-fights.md`; `3d-action` →
`references/enemies.md`

## Content

| Weapon  | Damage | To the head      | Rounds | In reserve | Rounds a minute | Range |
| ------- | ------ | ---------------- | ------ | ---------- | --------------- | ----- |
| Rifle   | 26     | 104              | 30     | 150        | 720, automatic  | 300 m |
| Sidearm | 34     | 136, held to 120 | 15     | No end     | 420, one each   | 120 m |

| Foe      | What it asks of the player  | Health, damage | On Hard                            | Tell                            |
| -------- | --------------------------- | -------------- | ---------------------------------- | ------------------------------- |
| Rifleman | Don't stand still           | 100, 8 a round | 122, 11.4 a round                  | Raises the rifle; 0.4 to 0.75 s |
| Heavy    | Flank, or two to the helmet | 160, 7 a round | 194, 11.2 a round, and runs faster | Plants his feet; 0.5 to 0.85 s  |
| Bot      | Shoot first                 | 100, 16 a hit  | The same                           | Looks round before he fires     |

Hard is the level both solo modes start on. Standard is softer, and Brutal is harder in every number.

| Mission step  | Goal                  | What it tests        | Riflemen and heavies, Standard / Hard / Brutal |
| ------------- | --------------------- | -------------------- | ---------------------------------------------- |
| Patrol        | Reach the yard        | Quiet, or loud       | 2+1 / 3+2 / 4+2                                |
| Relay A, yard | Cut it                | Cover in the open    | 3+1 / 4+2 / 5+3                                |
| Relay B, shed | Cut it                | Corners              | 3+2 / 5+3 / 6+4                                |
| Relay C, quay | Cut it                | A long line of sight | 4+3 / 6+4 / 7+5                                |
| The boat      | South end of the quay | Running under fire   | More every 7 / 5.5 / 4.5 s                     |

| Holdout       | By wave n                                  |
| ------------- | ------------------------------------------ |
| How many      | 5 + 2n, at most 30                         |
| Heavies       | 20% and 3% more a wave, at most 45%        |
| Health        | 7% more a wave, at most 2.5 times          |
| Damage        | 5% more a wave, at most twice              |
| Between waves | 9 s, 90 rounds (240 at most) and 35 health |
| Score         | Rifleman 100, heavy 250, wave 500          |

| Map          | What it tests     | Contents                                                                         | Landmark   |
| ------------ | ----------------- | -------------------------------------------------------------------------------- | ---------- |
| Kestrel City | Streets, or roofs | 140 × 58 m: Old Town, the gate, a workshop, the quay; vaults, climbs, roof jumps | The cranes |

**Skills:** `level-design` → "Build procedure", "Waves & arenas"

## Progression

- Deathmatch: the same from first to last minute; people change it.
- Mission: each relay brings more, and the run to the boat is the peak.
- Holdout: grows until you fall.
- A first-time player has met all modes in about 20 minutes.
- The best Holdout score and the settings are kept in the browser. Nothing is unlocked.

**Skills:** `game-balance` → "Feedback loops & prestige", "Reasons to come back"; `onboarding` →
"Difficulty curve"

## The first minute

1. The title has three modes, Deathmatch first. DEPLOY joins a match that is already on.
2. Bots are there when people aren't, so somebody is always near.
3. Low barriers and yellow ledges stand in the first streets, so a newcomer finds the climb by trying it.
4. The first shot heard shows as a ping, which teaches the radar.
5. A death shows who did it, and 3 s later you are somewhere quiet.

**Skills:** `onboarding`

## Story and characters

In the Mission you are Breacher and the voice is Control. The Harbormaster's crew holds a berth in
Kestrel City and runs it from three relays. Cut them, and a boat takes you out. Control speaks at
fixed moments: at the start, on contact, after each relay, when you are badly hurt, and aboard.

**Skills:** `cinematics`

## Look

- **Style**: Realistic. Light, grade and measured views are in [`art/LOOK.md`](../art/LOOK.md).
- **Place and hour**: a harbour city in rain, at dusk.
- **View**: 3D, first person.
- **Palette**: cold streets, warm windows. Yellow is a ledge you can climb. Orange bands are players
  and red ones the crew.
- **Readable at a glance**: a body against a wet street, a yellow ledge, a muzzle flash.
- **Never**: name plates in deathmatch, motion blur unless asked for.

**Skills:** `art-style`, `art-direction`, `vfx`

## Assets

One download: a rigged soldier with 11 clips and a carbine (1.8 MB). The city, other weapons and
sounds are made in the browser. Ask before spending on more.

## Sound

- **Place**: the city in rain. There is no music in play.

| Event               | Sound                                    | Priority |
| ------------------- | ---------------------------------------- | -------- |
| Your shot           | Rifle or sidearm, with the street's echo | 1        |
| Hit, headshot, kill | Three that can be told apart             | 1        |
| Shots at you        | A crack, then where it came from         | 1        |
| Footsteps           | By ground and speed                      | 2        |
| Reload              | Each step of it                          | 2        |
| Control             | Lines on screen                          | 2        |

**Skills:** `audio`

## Screens and HUD

Title (mode, level, settings) → play → results → play. In play: health and ammunition at the bottom,
the radar top right, kills and clock on top, the goal in the Mission. On a phone the radar sits under
the health.

The game starts muted, with a speaker on the title and in the pause menu and no mute key. Escape
pauses, and there is no pause button on screen during play
([library rules](../../README.md#conventions)).

In deathmatch the match goes on behind the pause menu.

**Skills:** `game-ui`

## Playing together

Up to 16, everyone for themselves, in the fullest open match, or in a private one by link
(`?room=`). Bots fill up to six. Who comes late joins at once. A match survives its host. Mission and
Holdout never go online.

**Skills:** `multiplayer` → "Quick match, lobbies, private rooms", "Bots that fill a lobby"

## Technical

- **Engine**: three.js. Port 5196. `src/core/strikeforce-core.js` came as a bundle and is not linted;
  put new work in the TypeScript around it.
- **Devices**: a laptop with a mouse; a phone on Low (default).
- **Test states**: `?test=1`, `?mode=`, `?q=`, `?bench=1`.
- **Unusual**: wet reflections, ragdolls and 42 loose props in a browser tab.

**Skills:** `threejs`, `playtest` → "The diagnostics contract", `ship-ready`

## Scope

- **First release**: as above, live.
- **Later**: team deathmatch _(change)_; a third weapon _(change)_.
- **Not in this game**: classes, unlocks, killstreaks, vehicles, a second map.

**Skills:** `finish-it` → "The cut list"

## Milestones

### M0: live today

- **Proof:** `pnpm --filter @repo/strikeforce test`, and `test:online` with a party server running.

### M1: a shooter player stays for a second match

- **Build:** nothing new. Test the live build, then repair what the newcomer stumbles on.
- **Skills:** `game-review`, `game-feel`, `3d-action`, `ship-ready`.
- **Proof:** a fresh agent gets a kill in its first three minutes, vaults and climbs at least once, and
  can say what the pings mean. `?bench=1` holds its frame times on the laptop that `ship-ready`
  names.
  Only people can show this: three of five who play shooters start a second match.
- **If it fails:** sensitivity and field of view come first, then the recoil.

### M2: two teams _(change)_

- **Build:** a fourth mode with two teams of up to eight, told apart by band and by name plates for
  friends alone.
- **Skills:** `multiplayer`, `game-balance`, `game-ui`.
- **Proof:** two browsers on one team can't hurt each other, and bots keep the teams even.

## Open questions

| Question                           | Default today | Gets expensive after |
| ---------------------------------- | ------------- | -------------------- |
| Which mode comes first?            | Deathmatch    | M1                   |
| Should solo start on Hard?         | Yes           | M1                   |
| Only alone, or teams too?          | Alone         | M2                   |
| One city for all, or a second map? | One           | M2                   |

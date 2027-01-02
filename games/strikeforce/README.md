# Strikeforce

First-person shooter in a rain-soaked waterfront city at dusk, in three modes
picked on the title screen:

- **Deathmatch** (online, the default) — every player for themselves, up to
  sixteen, topped up with bots while the room is thin. A death lasts three seconds and comes back at the spawn farthest
  from the enemy; first to 25 kills, or the most after ten minutes.
- **Mission** (solo PvE) — the Harbormaster's crew hunts you while you
  cut three uplink relays, then reach the boat.
- **Holdout** (solo PvE) — endless, growing waves of the crew; resupply
  between waves.

Every surface, weapon and sound is generated in the browser; the one thing
downloaded is the soldier and its carbine (`public/models/soldier.glb`, 1.8 MB). Deployed at
`strikeforce.vibedgames.com`.

## Develop

```bash
pnpm dev:strikeforce                        # http://localhost:5196
pnpm dev:party                              # the party server, for matches on localhost
pnpm --filter @repo/strikeforce typecheck   # tsrs --noEmit
pnpm --filter @repo/strikeforce test        # unit tests: the deathmatch rules, wire narrowing, crew tuning, gait
pnpm --filter @repo/strikeforce test:online # two-client deathmatch smoke (needs dev:party)
pnpm --filter @repo/strikeforce build       # vite build
```

`test:online` drives two headless browsers through one room, with
`?norender=1` so software WebGL keeps up. Point it at a Chromium with
`SMOKE_BROWSER=/path/to/chromium`, at a running dev server with `--url`, and
at a party server on another port with `--party 8797`.

## Routes

| URL              | What                                                            |
| ---------------- | --------------------------------------------------------------- |
| `/`              | the game; quick-matches into the fullest open match             |
| `/?room=dock7`   | a private match: everyone with the same code plays together     |
| `/?offline=1`    | never dials the party server (you and the bots)                 |
| `/?bots=0`       | no bots (alone, warmup); `?bots=4` tops the city up to four     |
| `/?mode=mission` | start in a mode: `deathmatch` (default), `mission` or `holdout` |
| `/?autostart=1`  | skip the title and deploy at once                               |
| `/?q=low`        | force a quality preset (`low` `medium` `high` `ultra`)          |
| `/?test=1`       | publish the playtest hooks and manifest                         |
| `/?viewer=1`     | the soldiers' animations in the Animation Lab                   |
| `/?bench=1`      | camera fly-through with a frame-time readout                    |
| `/?norender=1`   | simulate without drawing (the two-client smoke on software GL)  |

## Controls

| Input                                    | Action                     |
| ---------------------------------------- | -------------------------- |
| WASD (left stick, left thumb)            | move                       |
| mouse (right stick, right thumb, arrows) | look                       |
| left click (RT, Enter)                   | fire                       |
| right click (LT)                         | aim down sights            |
| R (X)                                    | reload                     |
| Q / 1 2 / wheel (Y)                      | swap rifle / sidearm       |
| hold E (hold X, USE)                     | cut a relay (Mission)      |
| Space (A)                                | jump, vault or climb       |
| Shift (L-stick click)                    | sprint                     |
| C / Ctrl (B, LB)                         | crouch                     |
| F                                        | melee                      |
| hold Tab                                 | scoreboard                 |
| Esc / P (Start)                          | pause (the match plays on) |

`src/controls.ts` is the same list for the web app's controls panel.

## Kestrel City

All modes use Kestrel City by default. The 140 × 58 m map runs from Old Town in the west through the gate to the
workshop and the eastern quay. The three mission relays and extraction boat
remain in the waterfront district.

Move forward and press jump near a low barrier to vault it. Approach a yellow
landing in front of an Old Town shop and press jump to climb onto it, then
press jump again toward the roof. Sprint and jump across the narrow alleys
between paired shop roofs. Looking down shows your legs. A blocked route
falls back to the normal jump.

Walk into a traffic cone or can to send it tumbling. The 42 loose props use
a separate 90 Hz rigid-body simulation with gravity, contact friction and
sleep. Each client simulates the props locally from nearby players, bots
and impacts. Their resting positions can differ across clients. They reset
each round and never block a route or provide cover.

See [the lighting and camera checks](art/LOOK.md) for the dusk grade and
quality settings.

## The match

`src/net/rules.ts` is the whole rulebook, pure and unit-tested. Anyone may
shoot anyone. A death comes back after 3 s, at the arena spawn (a walkable
grid over the whole city) farthest from every enemy. First to 25 kills, or
the most kills when ten minutes run out, takes it; then ten seconds of
results and a fresh match in a full arena.

**Bots** (`src/net/bots.ts`): the host fills the match to six fighters, and
each player who deploys takes a bot's seat (`botSeats` in `rules.ts`), so a
lone player is in a live match at once and a full room has none. A bot is a
fighter in the rules roster like anyone, named `BOT-n`. The host thinks for
it — roam the nav grid towards somebody, engage whoever it sees, strafe,
fire bursts — and publishes its body under `bots`; every client turns that
into ordinary player reports, so bots are drawn and shot like people. They
are worse shots on purpose: late to react, slower fire, range falloff, 16 a
hit. A promoted host inherits them where they stood. With `?bots=0`, alone
the room sits in warmup.

**Reloading** keeps your fighter: for a minute the same tab comes back with its
kills, its health and the spot it left. Out of the match meanwhile, the body is
neither drawn nor hit. A new match frees the seat. In a private match
(`?room=`) the host's pause card lists the players with Kick and Ban; quick
matches have neither, as their host is whichever stranger came first.

Damage: the weapon's own numbers, ×4 to the head (a rifle headshot kills).
Everyone wears the same coyote kit and there are no name plates: you have to
find who you are fighting.

## Soldiers

Every computer-played fighter is a soldier: deathmatch bots and the crew in
Mission and Holdout alike.

- **Body and carbine** (`src/soldier/soldier-rig.ts`,
  `public/models/soldier.glb`): a skinned soldier (36k triangles, 24 bones,
  11 clips) and a carbine as a mesh of its own (7k triangles), both with base
  colour, normal and metal/rough maps as WebP (the soldier's base colour 2K,
  the rest 1K), meshopt-compressed: 1.8 MB, loaded once before boot. Every
  soldier is a `SkeletonUtils.clone` sharing geometry, materials and clips.
  Both meshes are our own Meshy generations; the soldier was rigged (task
  `01a1d292-fe27-733c-a087-60acaf77a6eb`) and animated (task
  `01a1d295-d056-70ba-9190-660830f57119`) through Meshy's API.
  `tools/build-soldier.mts tools/soldier-src public/models/soldier.glb` packs
  what Meshy returned: it decimates both, recomputes smooth normals, rolls the
  rig's flat, fingerless hands closed, renames the clips, plays them on the
  spot, and mirrors the left-handed sidesteps into right-handed ones. The
  102 MB of downloads it reads (`rigged.glb`, `clips.glb`,
  `walking-armature.glb`, `running-armature.glb`, `carbine-raw.glb`) are
  git-ignored in `tools/soldier-src/`; fetch them again from those tasks.
- **Kits** (`soldier-kit.ts`): the mesh is modelled in urban grey. `garrison`
  wears it as it came, with a red armband (the crew); `operator` is recoloured
  coyote in the shader, texel by texel, with an orange band (every deathmatch
  fighter). The band is painted on a ring of the left upper arm.
- **Legs** (`soldier-gait.ts`): a model is only ever told where it stands, so
  it reads its velocity off that. The stride advances by distance covered, so
  feet do not slide. Slow — a fighter's pace while it fires — is a shuffle on
  real sidestep and backpedal clips with the hips square. Meshy's sidesteps
  cover half a metre a second, so anything faster walks, jogs or sprints with
  the hips turned towards the direction of travel (or away from it, on the
  backpedal) and the spine turned back. Crouched has its own forward, back and
  side clips, and holds a crouched stride when still. Standing, the feet stay
  planted until the body has turned ~50°, then step round.
- **Upper body** (`soldier-model.ts`, `arm-ik.ts`): no clip holds the carbine.
  It sits in an aim frame of its own — butt in the shoulder, bore along the
  soldier's yaw and pitch exactly — or, calm or above 4 m/s, across the body
  at the low ready; both arms reach it by two-bone IK, the chest blades behind
  it and the head stays on the target. A shot kicks it back, a hit plays the
  flinch and twists away from it. Hitboxes (head, torso, legs) ride the
  bones; the muzzle is the carbine's. Animation thins with range (30 Hz past
  28 m, 15 Hz past 55 m) and drops to 8 Hz off screen. Remote players and
  bots kick too: a shot on the wire carries no shooter, so whoever stands at
  its muzzle fired it (`Players.fired`).
- **Death** (`ragdoll.ts`, `verlet.ts`): no clip. A killed soldier goes limp
  as it stands: fifteen points — pelvis, chest, head, each limb's three
  joints — take over from the pose and velocity it had, held to each other by
  distance limits measured on the rest pose (rods for bones, ranges for how
  far the trunk twists and the head lolls, minimums for what a body cannot
  fold through; knees and hips bend one way). Gravity, the level's floors and
  walls and the shot that killed it (`SoldierModel.hit`: struck part thrown
  hardest) do the rest, and the bones are read back off the points. The
  carbine is three points more, and lands flat. A body that stops moving stops
  being simulated. Each client falls its own bodies: a kill on the wire says
  who shot whom, and the body is thrown away from the killer
  (`Players.felled`).
- **Brain** (`src/soldier/soldier-brain.ts`): sees 200° ahead to its range,
  patrols (pausing at the end of each leg), goes to look at what it heard,
  fights and goes hunting where it last saw you. It moves with weight: it
  speeds up and brakes at its gait's `accel`, eases into and out of turns,
  all but stops to turn round rather than slide sideways, cuts path corners it
  can see past, brakes into the end of a path, commits to a sidestep — or to
  standing still — for one to two and a half seconds, and slows to under a
  third of its pace to fire a burst. Late to react — later still when you
  catch it calm — and a worse shot with range, your movement and your crouch.
- **The crew** (`src/garrison/`): the core's enemies module, handed to it at
  boot (`CoreModules`), so the core's director still runs patrols, waves,
  pursuit, relays and Holdout scoring. It spawns two kinds by name, "gull"
  and "hound", and tunes them through `TUNE` by machine numbers: the crew
  fields a **rifleman** for a gull and a **heavy** for a hound, and reads the
  core's numbers as ratios over the machines' baseline (`roles.ts`), so
  difficulty and Holdout waves scale a soldier as they scaled a machine. A
  few fire at once (attack tokens); a hit or a death brings squadmates near
  it to look. A rifle headshot drops a rifleman on any difficulty; a heavy's
  helmet takes two.

**Radar** (`src/minimap.ts`, every mode): a round minimap, top-right (under
health on touch), that turns with you. The city is baked once from the
level's walkable grid. An enemy's shot pings where it was fired from for
2.5 s, so firing gives you away; in Mission the relays still standing show,
pinned to the rim when out of range.

## Multiplayer

Deathmatch is online; Mission and Holdout are the original single-player
game. A tab joins a room only when it deploys into deathmatch, from the
`strikeforce` lobby, so solo PvE never touches a room.

Every fighter has a `life` that goes up whenever the host brings it back (a
match start, a respawn). A client places its body when the life it reads
moves, and its own health reports count only for the life it is playing, so a
report sent before a respawn arrived can never kill the new life.

Host-authoritative on `@vibedgames/multiplayer`. The first player in the room
is the host and runs the rules; it publishes the match (phase, clock, kills,
who is alive, which barrels stand) at 10 Hz. Every client plays its own body,
publishes it at 20 Hz, and follows the published match: it respawns itself
whenever its fighter gets a new life.

- **Hits favour the shooter.** A client tests its shots against the other
  players' hitboxes (head and body) as they stand on its own screen, then
  tells the host, which applies the damage and sends the victim a `hurt`.
- **Area damage** (barrels) each client applies to itself and reports through
  its body's health; the host only ever lowers health from a report, and only
  for the current life.
- **Barrels** belong to the host: a guest's shot is a request, the blast comes
  back to everyone. Every match starts with all of them standing.
- **Host loss.** The server elects a new host, which picks the match up from
  the last state it read.

Wire format: `src/net/protocol.ts`. A wire change bumps `ROOM_PREFIX`.

## Layout

| Path                           | What                                                           |
| ------------------------------ | -------------------------------------------------------------- |
| `src/core/strikeforce-core.js` | the game: renderer, city, weapons, audio, HUD, menus           |
| `src/core/types.ts`            | the typed slice of the game object the TypeScript layer drives |
| `src/net/rules.ts`             | the deathmatch rules (host)                                    |
| `src/net/match.ts`             | the match controller: `G.net`, host and client                 |
| `src/net/bots.ts`              | bots: the host's brains, and their bodies as player reports    |
| `src/net/players.ts`           | other players: interpolation, avatars, hitboxes                |
| `src/soldier/`                 | the soldier rig, kits, gait, model, brain and tracer           |
| `tools/build-soldier.mts`      | packs Meshy's rig and clips into `public/models/soldier.glb`   |
| `src/viewer.ts`                | the animation viewer: source clips beside the in-game motion   |
| `src/garrison/`                | the crew in Mission and Holdout: the core's enemies module     |
| `src/net/map.ts`               | arena spawns in the city                                       |
| `src/net/match-hud.ts`         | kills bar, match clock, Tab scoreboard                         |
| `src/minimap.ts`               | the radar                                                      |
| `src/controls.ts`              | controls manifest for `@repo/embed`                            |
| `src/playtest.ts`              | `@vibedgames/playtest` diagnostics, hooks and manifest         |

### About the core

The game began as a single-player artifact ("Saltline") built as one minified
bundle with three.js inlined. `strikeforce-core.js` is that bundle de-minified
and formatted, with three.js swapped for the npm package — pinned to
`0.180.0`, the release it was written against, because it patches three's
shader chunks by exact text (soft shadows, the sea, the apron) and later
releases changed them. The mangled names are the bundler's; there was no
source to recover them from. Its machine enemies (`W5`) remain only for the
`?show` gallery; the game boots the garrison in their place.

The file is excluded from lint and typecheck. Its only hand edits are the
match hooks, each marked `[net]` and called through `G.net` (`NetHooks` in
`src/core/types.ts`); the soldier hooks, marked `[soldiers]` (the boot
takes `CoreModules`; its audio and kill feed treat an enemy with `soldier`
set as a person); the touch sticks, marked `[stick]`, which come from `@vibedgames/gamepad`; and the
title and mission copy. Keep new behaviour in TypeScript
behind those hooks rather than in the core.

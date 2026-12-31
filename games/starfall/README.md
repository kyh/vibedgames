# Starfall

Top-down 32-player arena shooter (Phaser): drop into a shared arena, dig ore, buy your way down a skill tree at the shops, and raid anyone carrying more than you. Deployed at `starfall.vibedgames.com`.

## Develop

```bash
pnpm dev:starfall                       # http://localhost:5185
pnpm --filter @repo/starfall typecheck
pnpm --filter @repo/starfall test       # headless smoke of the arena
pnpm --filter @repo/starfall test:online # two real clients (party server on :8787, Chromium)
pnpm --filter @repo/starfall build
```

## Routes

| URL           | What                                                                                                                                      |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `/`           | the game (auto-connects to the shared arena)                                                                                              |
| `/?trailer=1` | scripted gameplay trailer, rolls on its own (`&loop=1` replays, Esc exits, click anywhere to enable audio; fully offline with fake peers) |

## Options

| Param        | Effect                                                     |
| ------------ | ---------------------------------------------------------- |
| `?seed=N`    | reseed the deterministic RNG before boot                   |
| `?offline=1` | never dial the party server — deliberate solo/bot session  |
| `?room=NAME` | dev-only room override (defaults to the shared arena room) |

## Controls

| Input                                        | Action        |
| -------------------------------------------- | ------------- |
| Mouse (touch drag, pad left stick)           | move          |
| Click / Space, held (touch hold, pad RT / A) | shoot and dig |
| Arrows + Enter (touch tap, pad d-pad + X)    | buy at a shop |
| Escape (touch: the page's Pause)             | pause         |
| 🔊 button (title screen, pause)              | mute          |

## Netcode

Multiplayer is host-authoritative via `@vibedgames/multiplayer`: everyone joins one 32-player room (`starfall-arena-v15`; bump the suffix whenever the wire format changes), and the first host seeds the world explicitly — no `initialState`, so host migration never wipes it.

- **One clock for stamps.** Every stamp on the wire is the room's server time (`client.serverNow()`): player state and `fire` events carry one, and every time in the world rides as ms since the arena epoch, which is server time too. So a stamp means the same instant to every client and nothing changes when the host does. A client sends nothing until its first clock probe answers (`Link.connected`).
- **Your ship is local.** It moves the frame you steer. Each client sends its pose as flat primitives at 20 Hz (`FixedRate`); unchanged keys never ride the wire.
- **Remote ships are interpolated** at least 100 ms behind the moment their updates arrive (`net/peer-roster.ts`). Each sender's stream has its own `RemoteClock` (the `Interpolator` default), which learns the relay — sender → server → here — from arrivals, so the delay only covers jitter, and measures that jitter, so the delay grows when a route or a busy device needs more; rendering a fixed delay behind server time would run past the newest update. A client back from its own drop has every one of those clocks relearned by the SDK, and a peer back from its drop has its clock relearned here, since its route is new too. Hit tests, homing and the minimap read the same drawn pose.
- **Shots are events.** Each trigger pull is one `fire` event (weapon, origin, aim, jitter seed, locks — `net/fire-wire.ts`). Every client rebuilds the volley with the shooter's own code (`sys/volley.ts`) and flies it at the moment that shooter's hull is drawn at (the `Interpolator`'s `renderTime()`, `sys/remote-fire.ts`); a victim adjudicates PvP against those copies.
- **The world syncs as rows keyed by id** at 20 Hz (`net/world-wire.ts`). A row holds its entity's position at an arena time, its velocity and whatever else a guest cannot extrapolate; the host rewrites it only when the entity spawns, turns, changes or drifts off the line the row describes, and deletes it when the entity goes, so the SDK's path ops carry just those rows — or, for a hit enemy, one field of its details. Every enemy's motion goes each share. The encoder keeps no record of what it sent: it compares the world with the room's state, so a promoted host carries on from the rows the old one wrote. Each share also carries its own stamp (`en`'s `t`, sent even with no enemies), which times the host's stream on the SDK's `hostClock`. Guests draw the whole host world on that one timeline (`net/world-sync.ts`): every enemy steers, so each plays through its own `Interpolator`; every other row is an exact line (or the UFO's straight cruise to its destination) from its server-time stamp, evaluated at the same render time and blended across a rewrite, never chased. Spawns appear and removals land when the timeline reaches their share, deadlines (telegraphs, blinks) are shifted onto it, nothing runs more than 250 ms past the newest share when the host goes quiet, and a guest's own hit tests read those drawn poses.
- **The host sim steps on wall-clock fixed steps** (1/60 s, `net/sim-step.ts`): an accumulator over `performance.now()` with a capped catch-up drives movement, the director and the enemy AI, each share is stamped at the newest step, and the world is drawn between its last two steps by the accumulator's leftover fraction.
- **Intents go to the host only**, one batched event per frame (`net/intents.ts`: damage dealt, enemy shots a shield ate, SINGULARITY pulls); the host applies its own directly. A promoted host keeps its own extrapolated world rather than the departed host's last snapshot.
- **Pickups are claimed.** Two ships can reach one drop within a round trip, so items and XP shards go first come, first served through server claims (`sys/pickups.ts`, keys `i:<id>` / `s:<id>`, each lapsing shortly after its pickup would expire): the drop vanishes with its sparkle on contact, its effect lands when the claim comes back yours, and every client drops a granted pickup at once. The host takes no shortcut — its own claims go through the server too.
- **Interest management.** Players farther apart than `INTEREST_RADIUS` (2400 px, past the corner of the widest view) stop receiving each other's state; such a ship reads `visible: false` and is gone for that client — hull, pose buffer, shots, minimap dot — but its clock stays, so it comes back drawn as far behind as its stream needs, not short of it while a new clock learns. The host sees everyone, so enemy targeting, beacon control and magnets never depend on what a guest can see, and it relays every player's sector score (`sb`) so the standings stay arena-wide, and where the loud diggers are (`ld`) so they show on maps past that range.
- **Digging is noisy** (`shared/noise.ts`). Each client counts the rock its own ship cuts into a noise level that rides its state; the host counts the rivals'. The louder a ship, the more and tougher enemies the host sends it, the further off they pick it over a quieter ship, and at full noise a swarm comes for it.

`node scripts/wire-audit.ts` measures both wires at the 32-player caps.

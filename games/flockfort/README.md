# Flockfort

Online hide, build and rescue in Three.js: six sheep wall themselves in on a
tile grid, three wolves break in. A sheep fits a one-tile gap and a wolf needs
two. Caught sheep wait in the pen until a friend touches them; the flock wins
if one sheep is free at the bell. Everyone picks one of four sheep and one of
three wolves, each with its own buildings or abilities, and a color. Bots hold
every seat without a person, and
offline it plays the same against eight of them. Deployed at
`flockfort.vibedgames.com`.

The rules, pieces, wolf shop and look are in [`design/GDD.md`](./design/GDD.md).

## Develop

```bash
pnpm dev:flockfort                        # http://localhost:5189
pnpm --filter @repo/flockfort test        # headless sim tests
pnpm --filter @repo/flockfort typecheck
pnpm --filter @repo/flockfort build
node games/flockfort/tools/match.mts 12   # bots-only rounds: who wins, how long
```

## Routes

| URL          | What                                             |
| ------------ | ------------------------------------------------ |
| `/`          | title, then the game                             |
| `?play=1`    | skip the title                                   |
| `?offline=1` | never dial the party server (a room of one)      |
| `?room=name` | play in a named room                             |
| `?auto=1`    | the bot brain drives your body (captures, demos) |

## Controls

| Input                                     | Sheep                      | Wolf            |
| ----------------------------------------- | -------------------------- | --------------- |
| WASD / arrows (pad stick, touch drag)     | run                        | run             |
| Left click / F (touch: second-finger tap) | build the picked piece     | bite            |
| 1-4                                       | pick a building            | buy an upgrade  |
| Space                                     | leap a wall                | pounce a wall   |
| Q                                         | brace nearby walls         | first ability   |
| E, C, R                                   |                            | the other three |
| Shift + Q, E, C, R                        |                            | level one up    |
| Click a wall again                        | another layer, or a topper |                 |
| X                                         | take back the last thing   |                 |
| Escape                                    | pause (freezes offline)    | pause           |
| 🔊 button (title screen, pause)           | mute                       | mute            |

## Netcode

- **The host runs the world** (`src/sim/world.ts`): bots, walls, bites, catches,
  acorns and the round. It shares units, pieces, felled trees and stones as
  keyed maps, so only changes are sent, and moments (bites, catches, rescues)
  as events (`src/net/wire.ts`).
- **Your own body never waits**: each client walks its own and sends it 20 times
  a second. A guest's wall shows at once and hands over to the host's copy.
- **Teleports are named**: a unit's `life` goes up when it is caught, freed or
  changes hands, so a late position from before never drags it back.
- **Leaving**: a bot takes the seat. Coming back in the same tab gives you that
  seat again, still caught if you were caught.
- **A hidden host steps down** after 1.5 s when others are playing, so their
  round doesn't freeze.

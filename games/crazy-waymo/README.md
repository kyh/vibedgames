# Crazy Waymo

3D SF arcade driving game (Three.js + Rapier): a white Waymo picks up fares across a real-OSM San Francisco with day-night tied to the actual SF clock. Deployed at `crazy-waymo.vibedgames.com`.

## Develop

```bash
pnpm dev:crazy-waymo                        # http://localhost:5193
pnpm --filter @repo/crazy-waymo typecheck
pnpm --filter @repo/crazy-waymo build
pnpm --filter @repo/crazy-waymo test        # headless world-gen invariant harness (tools/test-world.mts)
vg playtest --game crazy-waymo              # drive the deployed build in a real browser
```

World tooling (see [AGENTS.md](./AGENTS.md) for when each is required): `pnpm bake:world` regenerates + installs `public/world/*.bin`, `pnpm bake:map` re-bakes the OSM vector network + street mask, `pnpm lint:streets` prints a street-mask sanity report.

## Device benchmark

On a trusted local network, run `pnpm dev --host` from this game directory and open
`http://<development-machine>:5193/tools/device-benchmark.html` on the target device.
Start driving, then leave the controls untouched and keep the page visible at a fixed size.
The dev-only harness drives Golden Gate Park and downtown in daylight, then downtown at
night. Each route gets four seconds to settle and six seconds of forward input.

Copy the JSON results after the run. Compare three runs on the same device, orientation
and browser. Check displacement for collisions and compare quality tiers and pixel ratios
alongside the median and p95 frame intervals. The intervals measure time between accepted
game updates. Draw calls and triangles include all render passes. Traffic can vary and
GPU timing depends on browser support for EXT_disjoint_timer_query_webgl2. A null gpuMs means no completed timing samples were available.
A route with fewer than 60 updates or under five world units of displacement is marked
inconclusive. Check the capture for collisions before interpreting results.

[Visual review and geometry measurements](art/park-lighting/README.md)

## Routes

| URL                  | What                                                                                                                                                      |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/`                  | the game                                                                                                                                                  |
| `/?trailer=1`        | scripted gameplay trailer — autoplays, click for audio (`&loop=1` replays, Esc exits)                                                                     |
| `/?editor=1`         | map editor — place props, paint floors, add/remove street cells, export JSON                                                                              |
| `/?tune=1`           | live vehicle tuning panel                                                                                                                                 |
| `/?bake=1`           | world bake — downloads `world.bin`/`rest.bin` by hand (prefer `pnpm bake:world`)                                                                          |
| `/?online&room=<id>` | dev server only: skips the title into a run in room `<id>`, every such client from the same street, remembered start untouched — what the lag check opens |

## Options

| Param        | Effect                                                                     |
| ------------ | -------------------------------------------------------------------------- |
| `?map=<url>` | build the world from a saved map file (editor export)                      |
| `?time=<t>`  | hold the time of day: a preset, `HH:MM`, `7pm` or an hour from 0 to 24     |
| `?safe=1`    | act as if this device lost its graphics before: a smaller world            |
| `?cache`     | dev only: opt in to the IndexedDB world cache (bypassed by default in dev) |

## Controls

| Input                           | Action                                                   |
| ------------------------------- | -------------------------------------------------------- |
| W / ↑ (pad RT, touch HOLD)      | go                                                       |
| S / ↓ (pad LT, touch BRAKE)     | stop / reverse                                           |
| ← → (pad L-stick, touch DRAG)   | steer                                                    |
| Shift (pad B/RB, touch 🔥)      | boost                                                    |
| 🔊 button (title screen, pause) | mute                                                     |
| Esc (touch: the page's Pause)   | pause — the overlay also holds RESTART RUN               |
| Tab (touch: tap the minimap)    | city map — tap a street and the taxi drives itself there |
| R                               | restart                                                  |

Multiplayer: everyone auto-joins a shared room via `@vibedgames/multiplayer` — other drivers nearby appear as remote cars with chat bubbles.

Architecture, world-bake rules (`WORLD_REV`), and headless verification hooks: [AGENTS.md](./AGENTS.md).

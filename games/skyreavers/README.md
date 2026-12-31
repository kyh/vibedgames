# Skyreavers

A co-op dieselpunk air raid in Three.js: up to four pilots fly against one
sky pirate armada, thin its escort, spike its flak guns, cripple the
airship Dreadnought's four engine pods and gut its boiler. Cel-shaded planes with
ink outlines, painted sky and big comic bursts; every mesh, texture and sound
is made in code. Online through `@vibedgames/multiplayer`; alone or offline it
plays the same with a crew of one. Deployed at `skyreavers.vibedgames.com`.

## Develop

```bash
pnpm dev:skyreavers                      # http://localhost:5198
pnpm --filter @repo/skyreavers test      # headless raid sims
pnpm --filter @repo/skyreavers typecheck
pnpm --filter @repo/skyreavers build
```

## Routes

| URL       | What                                                                                  |
| --------- | ------------------------------------------------------------------------------------- |
| `/`       | title (plane, special, difficulty, sky), then the raid                                |
| `?play`   | skip the title                                                                        |
| `?auto`   | the autopilot flies your plane (captures, demos)                                      |
| `?room=x` | join room `x` instead of `skyreavers-<difficulty>`                                    |
| `?sky=n`  | 0 auto, 1 sunset, 2 storm, 3 night, 4 day (also `?plane=n`, `?special=n`, `?level=n`) |
| `?test=1` | offline, with `__GAME_TEST_HOOKS__` for `vg playtest`                                 |

## Controls

| Input                                       | Action                     |
| ------------------------------------------- | -------------------------- |
| Mouse / WASD (pad left stick, touch stick)  | steer                      |
| LMB / Space (pad RT or A, touch FIRE)       | fire (heat up, jam if hot) |
| RMB / X (pad X, touch GADGET)               | gadget                     |
| Wheel / C / 1–4 (pad Y)                     | next gadget                |
| F (pad B)                                   | chase the marked target    |
| Q / E or MMB (pad LB / RB)                  | barrel roll, dodges fire   |
| Shift (pad LT)                              | afterburner while it lasts |
| 🔊 button (title screen, pause)             | mute                       |
| Escape (touch: the page's Pause, pad START) | pause                      |

## Rules

- **Planes**: Rust Hound (all-rounder), Swiftlet (fast, light, cool
  gatling), Boarhide (slow, armoured, heavy guns). Barrels build heat; past
  the top they jam until cool.
- **Gadgets**: seekers (six homing darts), arc coil (shock that jumps foe to
  foe), scorcher (short flame cone), grapple line (pull a fighter in). Each
  has its own cooldown.
- **Chase** steers you onto the marked target for a few seconds (8 on Cadet,
  4 on Veteran, 2.5 on Daredevil), then rests.
- **The raid**: the escort, then the flak batteries on the airship, then its four
  engine pods, then the exposed boiler. Bombers, rammers, aces and mines join
  as it goes on.
- **Fair play**: the host only counts a guest's hit when that pilot is alive,
  within its weapon's range of the foe (and facing it, for guns, flame and
  grapple), and within what that weapon can deal per second. Grapples are
  limited to one per 3.5 s per pilot.
- **Crew**: the score is shared, the planes are not. A downed pilot respawns
  while they have planes left; the raid is lost when every pilot is out.

Tuning lives in `src/sim/planes.ts`.

## Netcode

- **The host runs the armada**: foe pilots, flak, the airship's mounts and the
  mission on a fixed 60 Hz step, published as shared state 15 times a second
  (`src/net/wire.ts`). Guests draw it through the SDK's `Interpolator` on the
  host clock.
- **Your own plane never waits**: each pilot flies and shoots locally,
  publishes its plane 20 times a second and reports hits to the host as
  acknowledged events, so a hit on a foe is never lost.
- **The airship and mines need no wire**: their path follows from the server
  clock, so every client draws them in the same place.
- **Host change**: every guest keeps a mirror of the armada, so a new host
  carries the raid on from it.

A room seats four pilots (`CREW_MAX`); the SDK sends a fifth to a sibling room.

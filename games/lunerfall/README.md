# Lunerfall

Platform survival on one continuous map — Phaser, pixel art, five heroes with distinct kits. Hold out each night until the moon sets, spend shards at the shrine before the next one, and face a boss every fifth night; each boss turns the map to the next of five biomes. Online co-op and first-to-3 versus via `@vibedgames/multiplayer` (share a party code, host-authoritative). Deployed at `lunerfall.vibedgames.com`.

Combat effects reuse scene-owned pools (192 particles, 32 afterimages, 16 labels), cleared when the map changes. Heroes and minions are Luneblade art, never outlined; the minions the pack does not have are cut from its own in another colour by `tools/foe-sheets.py`. The five bosses are from Penusbmic's DARK Series, cut and put into the game's own colours by `tools/boss-sheets.py`; the pack itself is not in the repository, because its licence does not let us pass it on. The five skylines and their landmarks are painted in code, a slice per frame, so no night opens with a freeze. The camera (`src/scenes/camera-rig.ts`) leads the run, waits for a landing before it climbs, leans toward the crowd, and turns blows into trauma that fades.

The map (`src/sys/world.ts`) is four of nine hand-drawn districts, shuffled and mirrored by seed around a shrine, so the wire carries only the seed. The night (`src/sys/director.ts`) decides what steps out, when, and under which omen (blood moon, vigil, hunt, thunder, moon shower); `src/scenes/siege.ts` plays it: rifts, falling moon pieces, loot, the shrine and dawn. Enemies plan their climb on the same surface graph the autopilot uses (`src/sys/nav.ts`), and only a few may attack at once.

What a run has earned (`src/data/run-recap.ts`) is banked at every dawn, so leaving a room, a closed tab or a dropped host only costs the night in progress. Each player is paid from where they came in.

The start screen showcases your warrior above a compact roster, with NES-inspired pixel controls and a locally bundled Silkscreen font (license in `public/fonts/OFL.txt`). Choose Solo, Co-op or Versus, then Play. Forge and controls live in their own dialogs; a run ends on its own results screen.

For online play, use **Copy link** to invite a friend. The link selects the room and mode; each player picks a warrior and presses Play. Or choose the same mode, enter the four-character code, and select Join before Play. Codes ignore letter case. Co-op and Versus rooms stay separate, and a third player sees “Room full.” Room ids also carry the wire-format version (`WIRE_VERSION` in `src/net/snapshot.ts`), so a tab still running an older build never shares a run with a newer one. If clipboard access is unavailable, the full link appears for manual copying.

## Develop

```bash
pnpm dev:lunerfall                        # http://localhost:5192
pnpm --filter @repo/lunerfall typecheck
pnpm --filter @repo/lunerfall build
pnpm --filter @repo/lunerfall test        # headless sim + netcode harnesses (tools/*.mts)
pnpm --filter @repo/lunerfall test:online # two real clients (party server on :8787, Chromium)
```

For the multiplayer skill's lag check, `?hero=` boots straight into a run and `?party=` names the room, so point it at the party param: `node apps/cli/scripts/net-check.ts "http://localhost:5192/?hero=axion" --room-param party`. It judges the guest, which draws the host's world through `Interpolator`; the host draws the guest from its own sim, played from the guest's input ticks, and `tools/netcode.mts` holds that copy to one tick a step under the same lag.

## Routes

| URL           | What                                                                                                 |
| ------------- | ---------------------------------------------------------------------------------------------------- |
| `/`           | the game (hero-select hub → run)                                                                     |
| `/?trailer=1` | scripted gameplay trailer, rolls on its own (click anywhere for audio, `&loop=1` replays, Esc exits) |
| `/?viewer=1`  | character/animation viewer with live hitbox overlay (`&char=<name>` deep-links a character)          |

## Options

| Param           | Effect                                                                                                       |
| --------------- | ------------------------------------------------------------------------------------------------------------ |
| `?demo=1`       | scripted demo input drives the run (skips the hub)                                                           |
| `?hero=<name>`  | boot straight into a run as `axion` / `reaper` / `riven` / `mooni` / `salamander`                            |
| `?night=N`      | start at the calm before night `N` (every fifth is a boss; five nights to a biome); solo only, banks nothing |
| `?party=<code>` | join/host an online party under that code                                                                    |
| `?mode=vs`      | with `?party`, versus duel instead of co-op                                                                  |

## Controls

| Input                                  | Action                                   |
| -------------------------------------- | ---------------------------------------- |
| A / D (touch stick, pad stick)         | move                                     |
| Space (touch JUMP, pad A)              | jump; again in the air for a double jump |
| Shift (touch DASH, pad B)              | dash                                     |
| J / X (touch ATK, pad X)               | attack                                   |
| S (touch and pad: down)                | drop through a platform                  |
| S + J (touch down + ATK, pad down + X) | dive                                     |
| K (touch SP, pad Y)                    | special                                  |
| Escape (touch: the page's Pause)       | pause                                    |
| 🔊 button (title screen, pause)        | mute                                     |

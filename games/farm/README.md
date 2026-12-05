# Farm

Stardew-like farming RPG in Phaser — farming, fishing, mine combat, animals, NPCs, seasons, skills. Deployed at `farm.vibedgames.com`.

## Develop

```bash
pnpm dev:farm        # http://localhost:5191
pnpm --filter @repo/farm typecheck
pnpm --filter @repo/farm build
```

## Routes

| URL                  | What                                                                                                                            |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `/`                  | the game                                                                                                                        |
| `/?trailer=1`        | scripted gameplay trailer — rolls on its own, click anywhere for audio (`&loop=1` replays, Esc exits)                           |
| `/?gallery=1`        | asset gallery — every world tile index with its gameplay classification, deco animations, character/animal/crop sheets          |
| `/?online&room=<id>` | dev server only: skips the title into a fresh co-op farm in room `<id>`, saves untouched — what the multiplayer lag check opens |

Multiplayer: shared farm via `@vibedgames/multiplayer` (auto-join, offline solo fallback if the party server doesn't answer).

## Controls

- WASD / arrows — move (SHIFT runs)
- E / SPACE or click — use tool / interact
- 1–9 or scroll — switch tools
- I — inventory and seasonal journal
- 🔊 button on the title screen and pause menu — sound on / off
- Touch: drag stick to move, tap a square to act, tap hotbar to switch tools; the
  page's Pause button covers what Escape does on a keyboard
- Controller: stick to move, A to act, LB/RB to switch tools, Y for inventory

## Seasonal journal

Open the bag, then Journal. Harvesting a crop or catching a fish in its season
records a personal discovery (only what fits in the bag counts; purchases and
other farmers' finds don't). Finds persist across years.

`pnpm --filter @repo/farm test` covers the journal and save rules.

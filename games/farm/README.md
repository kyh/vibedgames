# Farm

Stardew-like farming RPG in Phaser — farming, fishing, mine combat, animals, NPCs, seasons, skills. Deployed at `farm.vibedgames.com`.

## Develop

```bash
pnpm dev:farm        # http://localhost:5191
pnpm --filter @repo/farm typecheck
pnpm --filter @repo/farm build
pnpm --filter @repo/farm test        # journal, save and world rules, headless
pnpm --filter @repo/farm test:online # two real clients (party server on :8787, Chromium)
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
- Escape — close what is open, then pause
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

## Exploring the valley

Press **V** or select **Map** to trace a walking route. Choose **Walk here** to follow it, and move manually to cancel. The front step faces a planting bed. Use the hoe, parsnip seeds, then the watering can on that square. Sleep at the farmhouse and water each morning until harvest.

Open **Requests** with **Q** to read letters from Willow, Finn and Hazel. Light the first lantern by tending a crop. Carry an offering to each of the five other stops to earn gold, friendship and permanent fast travel. The board shows the exact item before you give it. In co-op, each farmer keeps their own progress.

Lighting all six lanterns unlocks travel to every map marker. Return to a lit stop to meet visiting villagers and sign its seasonal book. Each 28-day season brings six stamps, with a bonus for the final signature. Carrots and kale also grow in winter.

On a controller, press **Select** for the map or **X** for requests. Use the D-pad to move focus, **A** to choose, **B** to close, and the shoulder buttons to scroll a letter. Choose **Solo Farm** on the title screen to keep the world local. Shared farms follow the host’s clock and land.

At one heart, meet Finn at Pine Lake, Hazel at Copper Quarry and Willow at Windmill Fields to learn their specialties. Talk again at four, seven and ten hearts for new perks and daily gifts. The bakery north of Windmill Fields takes carrots or wheat. Willow’s cake needs a carrot and an egg. Signing all six seasonal projects adds a permanent ribbon to every lantern.

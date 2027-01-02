# The Diagnostics Contract

What a game publishes so a playtest can measure play instead of guessing from pixels, what of it may ship, and how to play by hand against it. Engine-agnostic: works for Phaser and Three.js alike.

## The Two Globals

A playtest needs machine-readable game state. Expose two globals:

`@vibedgames/playtest` publishes these with types (`publishDiagnostics(() => ({ … }))`, `publishTestHooks({ … })`) — see `autonomous-playtest.md` § Make Your Game Playable by the Model. The shape is the same either way:

```javascript
// Read-only, updated every frame from the game loop
window.__GAME_DIAGNOSTICS__ = {
  frame: 0, // increments every update — the loop's heartbeat
  score: 0, // or the objective metric: waves, distance, gems
  complete: false, // win/fail state reached
  player: { x: 0, y: 0, speed: 0 }, // x/z for 3D games
  entities: 0, // live entity count
  renderer: null, // Three.js only: { calls, triangles } from renderer.info.render
  pending: 0, // streamed worlds: chunks/jobs not yet live near the player; 0 = what they see and stand on is ready
};

// Mutations — keep them real as the game evolves; silent no-op hooks
// make every downstream assertion lie
window.__GAME_TEST_HOOKS__ = {
  seed(n) {}, // reseed RNG AND restart/regenerate the run — see below
  setState(name) {}, // jump to a named state: 'active-play', 'fail', 'boss'
  //   → returns { state: name } once applied (sync or Promise); throws on unknown names
  setPausedForScreenshot(paused) {},
  setReducedMotion(enabled) {}, // kill shake/flashes/impact frames; keep shapes, telegraphs, washes
  hideDebugUi() {},
};
```

**`setState(name)` acknowledges.** It returns `{ state: name }` — synchronously or via a Promise — only after the state is applied, and throws for a state it doesn't know. `vg playtest run` awaits it and asserts the ack matches; a hook that returns `void` still works (the ack is optional), but an ack naming a different state, a thrown error, or a no-op that never changes the diagnostics fails the run. In a streamed world "applied" includes loaded: ack once `pending` is 0, or wait on it before you capture.

**A jump is not a journey.** `setState('boss')` proves the boss works, not that the player can get there. For every named state, keep one journey test that enters it the way a player does, with real input from the state before it, and log position, mode and `pending` every frame. It fails on a frame-to-frame position jump the speed can't explain, a mode change with no input or event behind it, or arriving while `pending` > 0. These are the bugs a set-up scene hides: a floor whose collision isn't live yet, a ship that snaps between two poses in a transition.

**Visual hooks must apply their changes while paused, without needing a gameplay tick.** `setPausedForScreenshot`, `setReducedMotion` and `hideDebugUi` are called on a frozen scene; a hook that only takes effect on the next update never takes effect. The capture order is in `canvas-determinism.md` § Screenshots.

Rule: JSON-serializable primitives only, never raw engine objects — `vg playtest eval … --json` has to serialize whatever you return. If gameplay randomness bypasses the seeded RNG, the metrics are noise.

**`seed(n)` must restart, not just reseed.** By the time a playtest can call it, the game has already run frames (and possibly generated the level) with unseeded RNG. The contract: `seed(n)` reseeds the RNG **and** restarts/regenerates the run from that seed, so everything measured is deterministic. If a restart is expensive, seed before boot instead — read a `?seed=` query param at init, which is the one boot-time path `vg playtest run` knows how to drive (it reloads with the param set and records `seedApplied: "boot-param"`).

## Shipping the Hooks

`vg playtest run` drives the built `dist` and deployed URLs, on this machine and on Vibedgames' servers (a cloud run adds `?test=1` to the URL itself), so the hooks ship with the game. One rule covers it:

- `__GAME_TEST_HOOKS__`, and any other code that changes the game for a test, is published only behind `import.meta.env.DEV || ?test=1` (`isPlaytestRequested()` from `@vibedgames/playtest`). `__GAME_DIAGNOSTICS__` is read-only and may ship ungated.
- A test session is a throwaway: it never writes saves, progress or unlocks, never joins online play, and resets on reload.
- No other URL parameter grants items or skips progress.

## Playing by Hand

`vg playtest run` plays the game for you. To prove one exact route, drive it yourself: the daemon keeps the page alive between commands.

```sh
vg playtest open "http://localhost:5173?test=1&seed=42"
# Wait for the CONTRACT first, not for frames — a game sitting on its menu
# never advances a frame until seed()/setState() has started a run.
vg playtest wait --fn "window.__GAME_TEST_HOOKS__ !== undefined"
vg playtest eval "window.__GAME_TEST_HOOKS__.seed(42)"
vg playtest wait --fn "(window.__GAME_DIAGNOSTICS__?.frame ?? 0) > 10"
vg playtest keydown KeyD
vg playtest wait 1500
vg playtest keyup KeyD
vg playtest eval "window.__GAME_DIAGNOSTICS__" --json
vg playtest errors
```

Judge it on state, never on the picture alone: `frame` rose, `player` moved by more than an idle wobble, `score` rose after the game's core verb, and `vg playtest errors` is empty. Read `player` during the hold, not only after it, or a round trip such as a jump reads as no motion. A game that steers with the mouse needs pointer moves, not held keys.

When raw keys can't express the verb — placing a tower, choosing a card, triggering a wave — add a game-specific hook (`forceWave()`, `placeTower(x, y)`) to `__GAME_TEST_HOOKS__` and call it via `vg playtest eval`.

Assert the fail state too: play recklessly into hazards, see the game end, and see retry restore play. A game that can't be failed has no pressure; a fail state that can't be retried is a release blocker.

Where the player moves freely over 3D ground, also run the bot in [walk-level.md](../modules/walk-level.md), which lists the spots where they stop, slow down, fall or can't go. Look at each one for a reason the player can see.

## Driving Keys by Hand

`vg playtest keydown <code>` / `keyup <code>` hold and release one key, with `code` and `keyCode` filled in (`KeyD` arrives as `code: "KeyD"`, `keyCode: 68`). `press` is a discrete tap, so it can't hold. `vg playtest run` dispatches keys inside the page instead, so every key of a chord lands in the same frame; the one tradeoff is `isTrusted: false`, which matters only for games that check it.

Always release what you hold — a dangling keydown stays stuck in the game and poisons the next run against the same daemon.

**Hold ≥ 80 ms.** A down and up in the same tick (Playwright `press()`, two back-to-back `eval`s) can fall between rAF samples, and edge-triggered input (Phaser `JustDown`) never sees it. Keep the key down for at least 80 ms. Schedule combo taps by wall-clock inside one `eval` (a `setTimeout` chain dispatching `KeyboardEvent`s with `code` and `keyCode` set), not one `vg playtest` call per key — the round-trip latency becomes the tempo, and it varies.

## Headless WebGL Footguns

The renderer check before any frame-rate claim, black WebGPU captures, GPU contention between concurrent runs, virtual time and screenshot stalls: `canvas-determinism.md` § Headless Footguns. Phone emulation: `cli-cheatsheet.md` § Environment and Emulation.

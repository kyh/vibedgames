# Scripted Playtest: Prove the Game Plays, Not Just Renders

A smoke check proves the game renders; a bot playtest proves it _plays_. The bot drives real scripted input and measures **progression** — objective movement, player responsiveness, stuck runs, error-free runtime. A game that renders beautifully but can't be progressed by a scripted sweep is not ready. Engine-agnostic: works for Phaser and Three.js alike.

## The Diagnostics Contract

The bot needs machine-readable game state. Expose two globals:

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

**`setState(name)` acknowledges.** It returns `{ state: name }` — synchronously or via a Promise — only after the state is applied, and throws for a state it doesn't know. The bot awaits it and asserts the ack matches; a hook that returns `void` still works (the ack is optional), but an ack naming a different state, a thrown error, or a no-op that never changes the diagnostics fails the run. In a streamed world "applied" includes loaded: ack once `pending` is 0, or wait on it before you capture.

**A jump is not a journey.** `setState('boss')` proves the boss works, not that the player can get there. For every named state, keep one journey test that enters it the way a player does, with real input from the state before it, and log position, mode and `pending` every frame. It fails on a frame-to-frame position jump the speed can't explain, a mode change with no input or event behind it, or arriving while `pending` > 0. These are the bugs a set-up scene hides: a floor whose collision isn't live yet, a ship that snaps between two poses in a transition.

**Visual hooks must apply their changes while paused, without needing a gameplay tick.** `setPausedForScreenshot`, `setReducedMotion` and `hideDebugUi` are called on a frozen scene; a hook that only takes effect on the next update never takes effect. The capture order is in `canvas-determinism.md` § Screenshots.

Rule: JSON-serializable primitives only, never raw engine objects — `vg playtest eval … --json` has to serialize whatever you return. If gameplay randomness bypasses the seeded RNG, bot metrics are noise.

**`seed(n)` must restart, not just reseed.** By the time the bot can call it, the game has already run frames (and possibly generated the level) with unseeded RNG. The contract: `seed(n)` reseeds the RNG **and** restarts/regenerates the run from that seed, so everything the bot measures is deterministic. If a restart is expensive, seed before boot instead — read a `?seed=` query param at init, which is the one boot-time path the bot knows how to drive (it reloads with the param set and records `seedApplied: "boot-param"`).

## Shipping the Hooks

`vg playtest run` and `vg playtest scripted` drive the built `dist` and deployed URLs, on this machine and on Vibedgames' servers (a cloud run adds `?test=1` to the URL itself), so the hooks ship with the game. One rule covers it:

- `__GAME_TEST_HOOKS__`, and any other code that changes the game for a test, is published only behind `import.meta.env.DEV || ?test=1` (`isPlaytestRequested()` from `@vibedgames/playtest`). `__GAME_DIAGNOSTICS__` is read-only and may ship ungated.
- A test session is a throwaway: it never writes saves, progress or unlocks, never joins online play, and resets on reload.
- No other URL parameter grants items or skips progress.

## Running It

Run from the project root:

```sh
vg playtest scripted --url 'http://localhost:5173/?test=1'
vg playtest scripted --url 'https://my-game.vibedgames.com/?test=1' --seed 42      # a deployed game
vg playtest scripted --url 'http://localhost:5173/?test=1' --script ./sweep.json
```

| Flag                    | Meaning                                                                          |
| ----------------------- | -------------------------------------------------------------------------------- |
| `--url <url>`           | Where the game is served (mutually exclusive with `--game`)                      |
| `--game <slug>`         | Playtest the deployed game (follows `VG_API_URL`)                                |
| `--seed <n>`            | Seed passed to `__GAME_TEST_HOOKS__.seed()` (default `12345`)                    |
| `--script <path>`       | JSON array of `{ keys?, pointer?, ms }` steps — each needs `keys` or a `pointer` |
| `--expect-progress`     | Assert the objective advances (see below)                                        |
| `--reaction-delay <ms>` | Idle gap after each step — models a slower player                                |
| `--headed`              | Show the browser (needed for WebGPU capture on Linux/Windows)                    |
| `--keep-open`           | Leave the page open afterwards so you can inspect it                             |

Exit `0` = the game plays, `1` = it doesn't (the JSON report names which check failed), `2` = the harness itself failed (no browser, game never booted).

## Metrics and What They Mean

- `framesAdvanced > 100` — the loop survived the run. A stall is a crash or frozen loop. A machine with no GPU draws a few frames a second, so there the bar is half of `pageFrames`, what the page itself drew (never under 10), and each step is held up to four times longer, until the page has drawn 10 frames for each of its seconds. A warning names `stoppedAtStep` when the game's `frame` stops for good partway: a run that ended, or a crash.
- `maxStepDisplacement > 5` — input mapping is alive: the furthest the player got from where a single step started. Near-zero under held input means broken input (or a mouse-driven game given a keyboard script). `distanceTravelled` is reported alongside it as total path length, but is not the gate — path sums every sampled wobble, so an idle bob could drift past a threshold on a game whose input is entirely dead.
- `scoreAfter > scoreBefore` + `stepOfFirstScore` — the objective is reachable, and how fast a naive player finds it. This is an assertion **only under `--expect-progress`**; otherwise it lands in `warnings`. Pass that flag once your script actually performs the game's scoring verb. A generic sweep knows nothing about how a given game scores, and a harness that fails healthy games teaches its reader to ignore the verdict.
- `stuckSteps` / `longestStuckRun` — steps where frames advanced, the step **asked the player to move**, and nothing came of it. Only the longest _consecutive_ run fails (above 2), because one dead step is a key the game doesn't bind while several in a row is a player wedged in geometry. A step asks the player to move if it holds WASD/arrows or a `pointer`; override with `"expectMotion": true | false` when a game moves on some other key.

  Motion is measured as **peak displacement during the hold**, not net displacement at the end of it — otherwise every round trip reads as zero, and a jump that works perfectly is reported as a stuck player.

- `consoleErrors` / `pageErrors` — both are arrays, and both must be empty for the full run.

## Writing a Good Input Script

A script proves one route. Where the player moves freely over 3D ground, also run the bot in [walk-level.md](../modules/walk-level.md), which lists the spots where they stop, slow down, fall or can't go. Look at each one for a reason the player can see.

The default sweep holds each direction plus a jump. Replace it with the game's core verb:

```json
[
  { "keys": ["ArrowUp"], "ms": 2000 },
  { "keys": ["ArrowUp", "Space"], "ms": 800 },
  { "keys": ["ArrowRight"], "ms": 1500 }
]
```

Key names are [KeyboardEvent codes](https://developer.mozilla.org/en-US/docs/Web/API/KeyboardEvent/code), and simultaneous keys in one step are held together — that's how you express "run and jump". The script maps `Key<A-Z>`, `Digit<0-9>`, the arrows, and the common named keys (`Space`, `Enter`, `Escape`, `Tab`, `Backspace`, `Delete`, `Shift*`, `Control*`, `Alt*`, and the punctuation codes). Anything else exits 2 naming the unsupported code — add it to `NAMED_KEYS` in the script rather than guessing a substitute.

**A keyboard sweep proves nothing about a game that steers with the mouse.** Aim-and-thrust shooters, twin-stick games and point-to-move games will report `distanceTravelled` near zero under WASD and look broken when they are fine. Use `pointer` steps, in viewport fractions so the script survives a resize:

```json
[
  { "pointer": { "x": 0.8, "y": 0.3, "down": true }, "ms": 1500 },
  { "pointer": { "x": 0.2, "y": 0.7, "down": true }, "ms": 1500 }
]
```

`down` holds the primary button for the step (firing, dragging); omit it to only move the cursor. A step may carry both `keys` and `pointer` — that's "strafe while aiming". Each step's cursor position is held for its whole duration, which is what makes an aim-and-thrust ship actually travel.

When raw keys can't express the verb — placing a tower, choosing a card, triggering a wave — add a game-specific hook (`forceWave()`, `placeTower(x, y)`) to `__GAME_TEST_HOOKS__` and call it via `vg playtest eval`. A bot that can't perform the core verb measures nothing.

A script is a fixed sweep. For a playtester that chooses its inputs from the game state as it plays — and so can tell you whether the objective is findable, not just reachable — see [autonomous-playtest.md](autonomous-playtest.md) (`vg playtest run`). It drives keys and pointer, tracks motion and boots the game the same way this script does.

## Difficulty and Fairness Runs

For games with fail states, run the bot twice and compare:

```sh
vg playtest scripted --url 'http://localhost:5173/?test=1' --reaction-delay 0
vg playtest scripted --url 'http://localhost:5173/?test=1' --reaction-delay 300
```

- Delayed bot does as well as the fast one → difficulty pressure is decorative.
- Even the fast script can't survive the first threat → the opening is unfair.

Report both runs whenever difficulty tuning is in scope.

Also assert the fail state itself: a "reckless" script that seeks hazards should trigger the fail state, and retry should restore play. A game that can't be failed has no pressure; a fail state that can't be retried is a release blocker.

## Manual Bot Steps

The script is just a loop over `vg playtest` calls. When you need something it doesn't cover, drive it by hand — the daemon keeps the page alive between commands:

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

## Driving Keys by Hand

`vg playtest keydown <code>` / `keyup <code>` hold and release one key, with `code` and `keyCode` filled in (`KeyD` arrives as `code: "KeyD"`, `keyCode: 68`). `press` is a discrete tap, so it can't hold. `vg playtest scripted` and `vg playtest run` dispatch keys inside the page instead, so every key of a chord lands in the same frame; the one tradeoff is `isTrusted: false`, which matters only for games that check it.

Always release what you hold — a dangling keydown stays stuck in the game and poisons the next run against the same daemon.

**Hold ≥ 80 ms.** A down and up in the same tick (Playwright `press()`, two back-to-back `eval`s) can fall between rAF samples, and edge-triggered input (Phaser `JustDown`) never sees it. The script's steps are seconds-long holds; a hand-driven tap keeps the key down for at least 80 ms. Schedule combo taps by wall-clock inside one `eval` (a `setTimeout` chain dispatching `KeyboardEvent`s with `code` and `keyCode` set), not one `vg playtest` call per key — the round-trip latency becomes the tempo, and it varies.

## Headless WebGL Footguns

The renderer check before any frame-rate claim, black WebGPU captures, GPU contention between concurrent runs, virtual time and screenshot stalls: `canvas-determinism.md` § Headless Footguns. Phone emulation: `cli-cheatsheet.md` § Environment and Emulation.

# `vg playtest` Cheatsheet

With a verb, every argument passes through to [agent-browser](https://github.com/vercel-labs/agent-browser). `vg playtest skills get core --full` is the authoritative surface and `vg playtest <verb> --help` explains one verb; this is the game-shaped subset. With no verb, a model plays the game.

## Mental Model

- A **daemon** holds the browser open between invocations. Commands are separate processes; the page is not. It shuts down after an idle timeout, or on `vg playtest close`.
- **Refs (`@e1`, `@e2`) are per-snapshot.** Take a snapshot, act on its refs, and re-snapshot after anything that changes the page. A stale ref is the single most common mistake.
- **Headless by default**, on the real GPU (check the renderer string — SwiftShader means pictures count, timings don't). `--headed` for WebGPU capture on Linux/Windows.
- **`--json` on read commands** when the output will be parsed rather than read.

## Open and Navigate

```sh
vg playtest open http://localhost:5173
vg playtest open "http://localhost:5173?test=1&seed=42"
vg playtest open --game my-game            # the deployed game
vg playtest open --game                    # slug from ./vibedgames.json
vg playtest open http://localhost:5173 --headed
vg playtest reload
vg playtest close
```

For a run where a model plays the game and reports (needs the diagnostics contract and, ideally, a `__GAME_PLAYTEST__` manifest — see `references/autonomous-playtest.md`):

```sh
vg playtest --url 'http://localhost:5173/?test=1' --goal "what wins, what kills, which way is progress"
vg playtest --game my-game --json
```

After a verb that takes a URL, `--game` expands to the game's URL, for multi-URL verbs too:

```sh
vg playtest --session p1 open --game my-game
vg playtest diff url --game my-game --game my-game-v2 --screenshot
```

The host follows `VG_API_URL`, so pointing the CLI at staging playtests staging rather than production.

## Wait for Readiness

```sh
vg playtest wait --fn "(window.__GAME_DIAGNOSTICS__?.frame ?? 0) > 10"
vg playtest wait --fn "window.__GAME_DIAGNOSTICS__?.complete === true"
vg playtest wait --load networkidle
vg playtest wait --text "Game Over"
vg playtest wait 500                        # last resort; prefer a condition
```

## See the Page

```sh
vg playtest snapshot                        # full accessibility tree with @eN refs
vg playtest snapshot -i                     # interactive elements only
vg playtest snapshot -i --urls              # include link targets
vg playtest snapshot -s "#hud" -c           # scoped + compact
vg playtest screenshot /tmp/frame.png
vg playtest screenshot --full               # includes off-screen content
vg playtest screenshot --annotate           # overlays [N] labels matching @eN
```

Canvas games have almost no accessibility tree — `snapshot` covers menus and HUD overlays, `eval` covers gameplay. Use both.

## Act

```sh
vg playtest click @e2
vg playtest fill @e3 "player-name"
vg playtest press Enter                     # a discrete tap
vg playtest keydown KeyD                    # hold a key (KeyboardEvent code)…
vg playtest keyup KeyD                      # …and release it
vg playtest mouse move 640 360
vg playtest mouse down left
vg playtest scroll down 300
```

Holding keys by hand (hold time, releasing, chords): `diagnostics-contract.md` § Driving Keys by Hand.

## Read Game State

```sh
vg playtest eval "window.__GAME_DIAGNOSTICS__" --json
vg playtest eval "window.__GAME_DIAGNOSTICS__.score" --json
vg playtest eval "window.__GAME_TEST_HOOKS__.setState('boss')"
vg playtest get text @e1
vg playtest is visible @e4
```

## Evidence When Something Fails

Gather in this order — it's roughly cheapest-to-most-specific:

```sh
vg playtest errors                          # uncaught exceptions
vg playtest console --json                  # console messages (filter to error yourself)
vg playtest network requests --filter api   # non-2xx, missing assets
vg playtest screenshot /tmp/failure.png
vg playtest eval "window.__GAME_DIAGNOSTICS__" --json
```

`console --clear` and `errors --clear` before a run so what you read afterwards belongs to that run.

## Compare

```sh
vg playtest diff screenshot --baseline /tmp/before.png -o /tmp/diff.png
vg playtest diff screenshot --baseline /tmp/before.png -t 0.2
vg playtest diff snapshot --baseline /tmp/before.txt
vg playtest diff url https://a.vibedgames.com https://b.vibedgames.com --screenshot
```

## Batch

One invocation, one result array — good for a fixed opening sequence:

```sh
vg playtest batch \
  "open http://localhost:5173?test=1" \
  "wait --fn '(window.__GAME_DIAGNOSTICS__?.frame ?? 0) > 10'" \
  "eval 'window.__GAME_DIAGNOSTICS__' --json" \
  "screenshot /tmp/boot.png"

vg playtest batch --bail "open http://localhost:5173" "click @e1"
```

## Environment and Emulation

```sh
vg playtest set viewport 1280 720           # lock before any baseline
vg playtest set viewport 390 844 3          # phone-sized layout, DPR 3 — still a desktop pointer
vg playtest set device "iPhone 15"          # viewport, UA and touch; re-open after it
vg playtest set media dark
vg playtest set offline on
```

**A phone check is `set device`, then a fresh `open`.** `set device "<name>"` (`iPhone 15`, `Pixel 9`, `iPad`…; an unknown name prints the supported list) sets viewport, DPR, user-agent and touch; touch events exist only after the next navigation, so open the game again after it. Games gate their touch UI on `matchMedia('(pointer: coarse)')`, so assert it before believing any mobile result:

```sh
vg playtest set device "iPhone 15"
vg playtest open http://localhost:5173
vg playtest eval "({ coarse: matchMedia('(pointer: coarse)').matches, touch: navigator.maxTouchPoints })" --json
# expect { coarse: true, touch: 5 }; anything else is the desktop build
```

Traps that silently corrupt mobile readings:

- **`set viewport` after `set device` drops touch** (`coarse: false`, `maxTouchPoints: 0`), even after a re-open, and there is no landscape device. Re-run `set device` to get touch back, and check `coarse` again after any viewport change.
- **`env(safe-area-inset-*)` reads 0 in emulation.** A missing `env()` is checkable statically; a notch collision is not observable here — never claim you saw one.

## Sessions

Sessions isolate browser state (tabs, cookies, storage):

```sh
vg playtest --session p1 open http://localhost:5173
vg playtest --session p2 open http://localhost:5173
vg playtest --session p1 eval "window.__GAME_DIAGNOSTICS__" --json
vg playtest session list
```

Two concurrent sessions are isolated: `p1` and `p2` each held their own page state against the same URL at the same time. So a two-client multiplayer check is possible, with two caveats:

- Confirm both clients met before trusting a finding: `__VG_NET__.clients()` on each page gives its room and status (`multiplayer` skill → Local dev loop, step 4).
- Concurrent WebGL sessions contend for the GPU (~8 run fine), so any _timing_ measured under contention is noise. Assert on state; take load/perf numbers serially in a fresh session — `canvas-determinism.md` § Headless Footguns.

## Install and Diagnostics

```sh
vg playtest install                         # re-provision the browser
vg playtest install --with-deps             # Linux system libraries
vg playtest doctor                          # check the setup
vg playtest doctor --webgpu                 # verify the WebGPU capture pipeline
```

`vg playtest` installs the browser on first use, so `install` is only needed to repair or to add Linux system deps.

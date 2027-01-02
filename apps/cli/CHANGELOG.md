# Changelog

## 0.19.0 — 2027-01-02

- **Breaking:** every flag takes dashes, as commands do: `--model_url` is `--model-url`, `--image_urls` is `--image-urls`. The old spelling is refused with the new one named. MCP tools keep underscores (`model_url`)
- **Breaking:** every JSON field takes underscores: `vg games browse --json` has `play_url` and `cover_url`, `vg fork --json` has `forked_from`, and `vg report issue --json` has `issue_url`. The API's fields changed too, so `vg deploy`, `vg credits` and local file uploads need this version
- **Breaking:** `vg model` holds every one-step job on a model file. From `vg blender`: `rig`, `add-animations`, `bake`, `decimate`, `measure` and `project-texture`. From `vg asset`: `inspect-model` is `vg model inspect`, `optimize` is `vg model optimize` and `texture-compress` is `vg model compress-textures`. `vg blender render --model-url` is `vg model render`, and `vg blender export --model-url` is `vg model convert`. `vg blender` keeps live scenes, and `vg asset` keeps sprites, images, audio and video
- **Breaking:** one name per idea: `vg model optimize` takes `--height-meters`, `--length-meters`, `--turn-degrees` and `--triangles` (were `--height`, `--size`, `--yaw-degrees` and `--target-triangles`), `vg generate 3d` takes `--triangles` (was `--target_polycount`), `vg generate music` and `video` take `--duration-seconds`, and a picture's pixels are always `--size`
- **Breaking:** `vg asset render-model` is `vg asset render-threejs`, and `vg asset manifest-export-json` is gone. `manifest-check` looks for `assets_index.json` before a Lua manifest
- `vg job status <job_id> --cancel` stops a Blender, model, asset or playtest job. It bills only the time the job ran
- the sprite and image commands always run on this machine, where they need nothing installed: `--where cloud` is gone from them. Their MCP tools take a typed field for each setting in place of `args`
- the API's calls are named for their commands: `vg model rig` is `model.rig` and `vg blender preview` is `blender.preview`. Cloud runs need this version
- **Breaking:** `vg playtest canvas` and `vg playtest scripted` are gone; `vg playtest run` is the one playtest. It fails at once on a blank screen or an uncaught error, before the model plays
- `vg playtest run --out shot.png` saves a picture of the game as play starts
- `vg playtest run` no longer fails a working game on a slow machine, such as Vibedgames' servers: it compares the game's frames with the page's, and each decision waits for a slow page to draw before the next
- `vg playtest run` stops without a verdict, exit 2, when a game draws under two frames a second: heavy 3D needs a computer with a graphics card
- `vg model project-texture` shades cloth on the model's own folds instead of painting a second set beside them, and keeps a side picture's marks off the cheeks
- `vg model project-texture` lets the front picture alone paint what it sees well, so a pocket or a stain no longer shows twice, and keeps curls and nostrils off a face with a moustache
- `vg blender parts` adds flared hats, rimmed buttons and long locks of hair, and `vg model measure --fit` moves a hat only as a whole

## 0.18.0 — 2027-01-02

- **Breaking:** `vg check` is gone: `vg check canvas` is `vg playtest canvas` and `vg check scripted-playtest` is `vg playtest scripted`
- removed: `vg check net`, a test for our own games; the multiplayer skill reads `window.__VG_NET__` from two `vg playtest` sessions instead
- `vg blender project-texture` paints faces sharper, in one piece and with the eyes where the picture has them, and keeps seams, trim and dark cloth true
- `vg blender rig` keeps legs under skirts and sleeves and aprons whole, and a body that falls on its back lies flat
- `vg blender measure` lists where a model differs from its pictures, and `--fit` bends the model to match them; `vg blender parts` makes hair from strands, whole ears and folds where the pictures draw them
- `vg games list --json` has each game's `cover_url`

## 0.17.0 — 2027-01-01

- **Breaking:** overlapping skills merged, 49 to 44: `storytelling` and `cinematography` are `cinematics`; `model-prompting` is in `ai-models` (was `model-catalog`), `motion-design` in `game-ui`, `character-rigging` in `gameplay-animation` (was `procedural-animation`) and `pixel-snapper` in `pixel-art`. Their guides moved over whole
- **Breaking:** 11 skills renamed so skills of one kind are named alike, in the words studios use (`look` is `art-direction`, `animation` is `sprite-animation`, `design-lenses` is `game-design-review`). `vg skills` lists them, and `vg update` swaps the installed ones
- **Breaking:** `vg asset inspect` is `vg asset inspect-model`, `aseprite-inspect` is `inspect-aseprite`, `video-probe` is `inspect-video` and `process-sheet` is `slice-spritesheet`
- **Breaking:** `vg blender low-poly` is `vg blender decimate`, `repaint` is `project-texture` and `look` is `preview`
- **Breaking:** `vg asset inspect-image` replaces `sizes`, `sheet-probe`, `check-spritesheet` and `scale-image size`, and prints text or `--json`: `sizes --csv` is gone; `vg asset pixel-snapper --cols --rows` replaces `pixel-snapper-sheet`
- `vg asset rebuild-object generate-threejs-factory` cleans the factory it writes; the `normalize-factory` command is gone
- `vg blender measure` lays a grid in metres over pictures of a subject and checks a model against them, `vg blender parts` writes helpers that build from those sizes, and `project-texture --by_part` paints part by part
- `vg blender rig` reads a model's named parts without `--parts_url` while it still has them, and keeps arms apart from a wide body
- removed: `vg asset recover-component-frames`, `size-contract` and `build-sequence-gif`, which no skill used

## 0.16.0 — 2026-12-31

- `vg blender rig` gives a character without a skeleton one, and animates it: walk, run, attacks and more in place, hands that close around a weapon, `--preview` pictures of every clip
- `vg references search` and `get` cover three kinds: `prefab` (was effect), `capture` (was clip) and the new `model`, a 3D model saved as a file
- removed: `vg references add`, which failed in 0.15.0; it was for the library's admins, who now use a script in the repo
- removed: `vg generate animate-3d`; use `vg blender rig`

## 0.15.0 — 2026-12-31

- `vg references search` and `get`: a library of effects to copy into three.js and Phaser games, and clips of games to study frame by frame; no login needed. `add` is for its admins
- `vg blender low-poly` cuts a GLB's triangles and rebakes its textures, rig kept
- `vg blender repaint` paints a GLB from pictures of it; `--only_changes` paints just what you edited in a `vg blender render --engine paint` picture
- `vg blender render` takes `left` and `right` views
- `vg asset sprite-prompt` can repair one frame of a board (`--frame`, `--wrong`) and colour a walk's legs (`--paint-legs`); `vg asset process-sheet --patch board.png --patch-frames 4,6` swaps in the repaired frames
- `vg generate image` defaults to GPT Image 2.6
- `vg generate 3d` takes several views of the subject
- uploads live on vibedgames.com for 30 days, up to 100 MB (was 50)

## 0.14.0 — 2026-12-29

- `vg animation` checks and films a game's motion through its open Animation Lab viewer (`@vibedgames/animation-lab`): `list`, `describe`, `analyze`, `test`, `inspect`, `frame`, `capture`, `record`, `baseline`, `compare`, `guidance`
- `vg report issue` files a public bug report about Vibedgames itself; works signed out
- `vg blender export` lists the materials a GLB can't hold in `result.lost_materials`, and `--bake_size` bakes them into textures
- `vg blender bake --maps` also takes `base_color`, `roughness` and `metallic`
- fix: local `vg blender` turntables and MP4 renders work on Blender 5

## 0.13.1 — 2026-12-24

- fix: `vg login` keeps waiting for approval, more slowly, when a request fails or the server errors, instead of ending
- fix: `vg login` never polls a code that has already expired
- fix: a saved login goes only to the server it was made on. With `VG_API_URL` pointing elsewhere, set `VG_TOKEN` or run `vg login` there
- a blank environment variable counts as unset, except `VG_TOKEN`: blank signs the command out

## 0.13.0 — 2026-12-20

- `vg check net` simulates loss (`--loss`, default 2%: a message held 200 ms, in order) and traces what each page drew for the other player through `__GAME_DIAGNOSTICS__.net`: latency, distance off its path, uneven, frozen and missing frames (`--max-frozen`, `--max-uneven`, `--max-missing`). Jitter is now symmetric (80 ± 40 ms is 40–120 ms), and a body that never moved is not judged smooth

## 0.12.0 — 2026-12-16

- `vg blender` edits persistent cloud Blender scenes: `session` (create, list, resume, fork, restore, delete), `execute-code`, `get-scene-info`, `look`, `import-asset` (Poly Haven models, HDRIs, textures), `search-assets`, `render`, `export`, `bake`, `add-animations`
- `vg blender render --model_url` makes a turntable; `vg blender export --model_url` converts FBX/OBJ to GLB
- `vg job status <id>` follows any job: generations and recipes. `vg generate status` and `vg asset status` still work as hidden aliases
- `vg blender` names the conflict when given both `--session_id` and `--model_url`

## 0.11.0 — 2026-12-15

- **Breaking:** `vg factory` removed. Install `@vibedgames/factory` separately and run `vg-factory start`
- **Breaking:** plain `vg init` installs the CLI only; `vg init --skills` installs skills locally. `--agent`/`--global` and updates of existing installs unchanged. A failed global install warns and suggests `npx vibedgames`
- `vg skills <name> --file <path>` reads a skill's linked reference files
- `vg new` scaffolds updated to current tools and review guidance
- `vg distribute ios` and `android` now bundle the game in Swift and Kotlin WebViews.
- `vg logout` warns when Vibedgames didn't end the login, so only this computer forgot it
- `vg playtest` needs agent-browser 0.45.0 or newer and upgrades an older install on first run

## 0.10.4 — 2026-12-02

- `vg init` / `vg update` install skills from vibedgames.com's Agent Skills index (`/.well-known/agent-skills`), checking each download's digest, instead of the GitHub mirror. `VG_SKILLS_SOURCE` now takes a directory of skills or an index URL
- MCP tools renamed to match the commands (`games_list`, `games_delete`, …) and the API's `games` router
- `vg deploy --source` vendors private workspace dependencies

## 0.10.3 — 2026-12-01

- `vg generate run … --field <path>` no longer sends `field` to the model as an input

## 0.10.2 — 2026-11-30

- `vg asset rebuild-object <step>`: the image-to-threejs pipeline (img2threejs 1.5.1, vendored) ships in the CLI; no more `git clone`. `next <spec>` names the next step
- Internal: scripts and tests run on plain Node

## 0.10.1 — 2026-11-29

- `vg asset <tool> --help` and `vg check <tool> --help`: the tool's description and the options it accepts, in place of "No help available."

## 0.10.0 — 2026-11-29

- `vg asset <tool>`: the skills' asset scripts as commands — `pack-spritesheet`, `process-sheet`, `chroma-clean`, `pixel-snapper`, `sheet-qc`, `tilemap-editor`, `render-model` and the rest
- `vg check <tool>`: playtest, canvas and net checks
- `vg generate image|video|3d|animate-3d|music|sound|speech|remove-background`: one command per asset type, on the server's default models
- Web host is `www.vibedgames.com`

## 0.9.0 — 2026-11-17

- `vg distribute`: package a build per platform — `itch`, `newgrounds`, `crazygames`, `poki`, `gamedistribution`, `youtube`, `web` (portal zips, audited against each portal's limits; `--preview` serves them as the portal does, with a stand-in YouTube SDK), `ios` / `android` (Capacitor shells generated from `vibedgames.json`), `targets`
- `vg login`: OAuth device flow; tokens refresh, `vg logout` revokes. Logins from older versions keep working until their session ends
- `vg deploy`: one bundle upload, published in a second call; the live game keeps serving until then
- `vg deployments` list / delete; `vg skills` reads the bundled skills
- All uploads and downloads go through vibedgames.com

## 0.8.1 — 2026-10-11

- `vg update` (and the daily background update) keeps an installed factory current

## 0.8.0 — 2026-10-10

- `vg factory`: installs `@vibedgames/factory`, one pure-JS package run with Node, in place of the per-platform binaries

## 0.7.0 — 2026-10-10

- `vg new`: scaffold from templates bundled with the CLI
- `vg init` / `vg update`: install skills without the skills CLI
- `vg config`: saved settings; Codex preference sticks
- `vg generate`: Codex provider opt-in
- Re-sync removes a dropped skill's fallback copies
- Ships as one bundled package: no install warnings; musl factory builds
- Plugins: six merged into one `vibedgames` plugin
- Open signup; credits sold through Stripe, codes redeemed in Settings
- Backwards-compatibility code dropped

## 0.6.3 — 2026-09-26

- `vg init` installs skills from `kyh/vibedgames-plugins`, a plugins-only mirror — seconds instead of minutes, since `skills add` fetches the repo once per skill.
- Dependency updates.

## 0.6.2 — 2026-09-19

- **`vg generate` image edits through Codex work.** With a reference image, `codex exec`'s variadic `-i` swallowed the prompt and every edit run failed; the prompt now follows `--`.
- A requested size (`--width/--height`, `--image_size`) is a target on the Codex path: asked for exact pixels, Codex stopped to ask permission to resize and the run ended with no file.
- The Codex store fallback finds images again — Codex files them per session, one folder down.
- The playtest skill's references are now `scripted-playtest.md` and `autonomous-playtest.md`; the CLI's "no diagnostics contract" error points at the new name.

## 0.6.1 — 2026-09-18

- `vg playtest run --pin-move <name>` — hold one move for the whole run and never call the model: deterministic, free reflex tuning, same report.
- A reflex can return `stuck: true`; its still windows then count as stuck, so an all-reflex game gets the same withdrawal and wedge check as held keys.
- A reflex that returns `null` now releases what it held (it used to leave the last frame's keys down).
- A pointer held down while it moves is dispatched as a drag — one press, moves, one release — and pointer moves carry `movementX`/`movementY`, so relative-look games steer.

## 0.6.0 — 2026-09-18

- **`vg playtest run` — a model plays your game and reports how it went.** The loop runs inside the game's page: several times a second it reads `window.__GAME_DIAGNOSTICS__`, asks a decision-only model which movement to hold and which actions to take, and dispatches them as real held input. Nothing to configure beyond `vg login`; not metered. `--url` / `--game`, `--goal`, `--controls <wasd|arrows|file>`, `--ticks`, `--tick-ms`, `--expect-progress`, `--min-displacement`, `--json` / `--field`. Exit `0` it plays, `1` it doesn't (the report says why), `2` the harness failed.
- Games describe their controls in `window.__GAME_PLAYTEST__` (`goal`, `move`, `actions`, optional per-frame `reflex`, `minDisplacement` for world-unit games) — typed and validated by the new `@vibedgames/playtest` package, or set by hand.
- The report carries `decisions` (moves, actions, mean confidence, the model's own 0–1 `progress` read), `decisionsPerSecond`, `model` (calls, tokens, latency) and a per-decision `timeline`.
- Every other `vg playtest …` still passes straight through to the browser binary.

## 0.5.1 — 2026-09-10

- **OpenAI image models run through your own Codex plan by default.** With no `--provider` set, `vg generate run openai/gpt-image-*` uses a locally installed `codex` CLI (nothing billed to Vibedgames) when the run is synchronous and its references are local files; a stderr line says so. Other endpoints are untouched — Codex cannot run Flux, video or audio. `--provider vibedgames` or `VG_GENERATE_PROVIDER=vibedgames` pins the catalog.

## 0.5.0 — 2026-08-25

- **The CLI now speaks oRPC to `/api/orpc`.** No command surface changes. Older installs pointing at the retired endpoint get an upgrade prompt from the server — run `npm i -g vibedgames@latest` (the daily auto-update applies it on its own within ~24h).

## 0.4.1 — 2026-08-17

- **Unknown flags are rejected instead of ignored.** citty parses an undeclared flag and drops it, so `vg deploy ./dist --slugg wrong` deployed to the _default_ slug and exited 0 — a human spots the wrong URL, an agent reads success and carries on. Commands with a closed flag set now exit 2 with `unrecognized arguments`, matching the skill scripts. `vg generate run` stays permissive (it forwards arbitrary model params), as do the `playtest`/`factory` passthroughs.
- `vg deploy` and `vg whoami` gained `--json`/`--field`. Deploy is the command whose URL an agent most needs to capture, and it was the one without them.
- `vg playtest` scopes its browser session to the project instead of sharing one machine-wide. Two agents playtesting at once were driving the same browser — one saw the other's page in its screenshots, and `playtest close --all` closed both.
- `vg init` streams progress instead of running silently for minutes; the buffered output made a working install indistinguishable from a hang.
- `vg new --help` lists every engine preset. `--engine react-r3f` worked and was documented elsewhere, but help advertised only phaser/threejs/none.
- `vg generate run --download name.png` warns when the bytes it received are a different format than the extension implies — the PNG-only asset scripts otherwise failed several commands later with no way back to the cause.

## 0.4.0 — 2026-08-15

- **`vg playtest` — drive a real browser to prove a game actually plays.** Smoke checks, scripted bot playtests, softlock detection, canvas/WebGL determinism, screenshots and visual diffs, on top of `agent-browser`. Replaces the Playwright skill: the bot measures that the loop survived, input reaches the player, the objective is reachable and nothing wedged, and exits non-zero naming the check that failed.

- **`--field <path>` on every command that emits JSON** (`generate run/status/models/schema/pricing/docs/upload`, `credits`, `fork`). Prints one value from the result, bare, so `$(vg generate upload x.png --field url)` needs no JSON processor — `jq` is no longer a prerequisite for following the generate skill. Paths are dotted, accept `images[0]` or `images.0`, and count negative indices from the end; an unresolvable path exits non-zero instead of printing an empty line.
- Skill recipes that chained `vg generate run --json | jq -r '.audio.url'` now read `--field result.audio.url`. The old form was reading the wrong level: the CLI nests the model's output under `result`, so those examples returned nothing.
- `vg init` and `vg update` self-update with the package manager that installed the CLI — npm, pnpm, yarn or bun, detected from the install path — instead of always `npm install -g`. On a pnpm/bun/yarn install the old behaviour either failed outright or wrote a second copy into a different global prefix, so `vg --version` never moved. When the manager isn't on PATH, both now print the exact command to run.
- The tilemap editor is a browser UI (`asset-tilemap-editor.mjs --edit`) rather than a Tkinter window: same map format and keys, nothing to install. It serves one page over loopback behind a per-run token, and refuses to read or write outside the working directory.
- Skill scripts no longer need Python. The asset-pipeline, animated-spritesheets, pixel-snapper, aseprite and skill-creator skills run on `node` alone, against a bundled dependency-free `scripts/_lib/asset-tools.mjs`.
- **A misspelled option is an error, not a silent default.** The skill scripts used to accept any `--flag` and quietly ignore the ones they never read, so `pixel-snapper.mjs --k-colours 4` ran on the default palette and exited 0. Each script now declares its whole option surface and anything outside it exits 2 with `unrecognized arguments`, the way the Python originals did.
- `--help` and `-h` work on every skill script, printing what the script does. They were accepted and then ignored on all but one, so asking a script for help answered with whichever required argument was missing.
- Usage errors exit 2 and runtime failures exit 1 across the skill scripts, restoring the split the Python originals had.
- A corrupt PNG is refused rather than decoded into whatever the file implies: truncated pixel data used to produce an image nobody wrote, and a corrupt header could raise an allocation failure instead of a message.

## 0.3.1 — 2026-07-29

- **`vg deploy` no longer uploads a source archive by default.** The archive is readable by any logged-in user, so shipping it is a publish — it is now opt-in via `--source`. Deploys that relied on the old default stop being forkable; re-deploy with `--source` to restore it. `--no-source` still parses and is still a no-op against the new default.
- `vg` bin is now executable — `tsc` emitted `dist/index.js` at 0644 despite the shebang, so a linked/installed `vg` could fail with `permission denied`
- `tsbuildinfo` moved out of `dist/` to `.cache/` — it shipped inside the 0.3.0 tarball
- `vg init` docs corrected: it drives `npx skills add`, no longer writes `.claude/skills` directly
- per-user generation credit system behind `vg generate` / `vg credits`

## 0.3.0 — 2026-07-09

- `vg factory` — the autonomous game factory as an optional plugin: installs the `@vibedgames/factory-<platform>` binary on first use and passes all args through (full TUI dashboard, claude/codex runners)
- `vg deploy` prefers `dist/` from a project root and warns on unbuilt roots (checks dist/build/out)
- `vg generate --provider codex` — delegate image generation to the Codex CLI; hardened codex output matching/failure handling
- dropped `vg keys` commands — API keys are provisioned via the web UI
- tightened error handling for revoke, whoami, and apikey index

## 0.2.0 — 2026-06-12

- `vg` auto-update — CLI checks for and applies newer published versions
- game-craft skill suite (gamedev canon: game-feel, level-design, vfx, balance, etc.)
- media router renamed to `generate` (matches `vg generate`)
- bundled example games rebuilt idiomatically, signature controls intact

## 0.1.0 — 2026-06-04

- **`vg media` is now `vg generate`** — the asset-generation surface (run/status/models/schema/pricing/docs/upload) moved under `vg generate`. Update any scripts/skills calling `vg media`.
- Model endpoint IDs are passed through verbatim (e.g. `fal-ai/flux/dev`); the CLI does no id rewriting.

## 0.0.6 — 2026-06-03

- Source archives now rewrite `workspace:`/`catalog:` dependency specs to the concrete installed versions (like `pnpm publish`), so a forked monorepo project — including the bundled example games — `npm install`s standalone. No-op for normal projects.

## 0.0.5 — 2026-06-03

- `vg deploy` now uploads a forkable **source archive** by default (tar.gz of the project root, respecting `.gitignore` + a hard exclude list that always drops `node_modules`, build output, and secrets like `.env*`/`*.key`/`id_*`). Use `--no-source` to skip.
- `vg fork <slug> [target]` — download another project's source, extract it, and re-slug it to build on top. `--json` for agents, `--force` to replace a target dir.

## 0.0.4 — 2026-06-03

- `vg new` scaffolder — pull an official engine template (phaser, threejs) or a minimal canvas starter
- one-command local DB setup + headless dev auth (`VG_TOKEN` overrides the saved login)
- `vg media` surface (run/status/models/schema/pricing/docs/upload) hardened: prints result URLs, exits non-zero on download failure, collision-safe `--download`, path-traversal + HTTPS guards on fal CDN, POSIX `--` terminator and `--key=value` argv support
- local R2 isolation so local deploys don't depend on prod bucket state

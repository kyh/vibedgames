# Vibedgames (CLI)

Start with the [Vibedgames plugin or MCP server](https://www.vibedgames.com/install/mcp) for game design, assets, hosted playtesting and deployment. Use the CLI for local work such as scaffolding a project, driving a browser or packaging a build. Commands support structured output for coding agents.

## Optional local setup

Use `npx vibedgames <command>` for a single command. To keep `vg` on PATH, run the following once.

```sh
npm i -g vibedgames
```

## Commands

Every command and its MCP tool. A tool is named for its command, with `_` for spaces and hyphens, and does the same thing. A tool runs on Vibedgames' servers, so it takes a URL where the command takes a local file; the sprite and image tools take the command's flags in `args`. `vg <command> --help` lists the flags. Tools of one kind are named alike: `inspect-model`, `inspect-image`, `inspect-video`.

A dash means the command has no tool:

- **It works on this machine:** a browser, project files or saved settings (`new`, `init`, `update`, `config`, `login`, `logout`, `completions`, `distribute`, `animation`, `check net`, `playtest`, `blender parts`, `asset tilemap-editor`).
- **It is a pipeline of many steps:** `asset rebuild-object`, each step run from a shell on the project's files.
- **It runs a model you name:** `generate run`, `models`, `schema` and `docs`. App directories refuse a tool that runs operations it does not list, so each `generate_*` tool runs one default model.
- **It sells credit:** `credits buy` and `credits redeem`. App directories ban that.

### Generate

Game art and audio on default models. `vg generate run` takes any other model.

| Command                         | MCP tool                     | What it does                                                            |
| ------------------------------- | ---------------------------- | ----------------------------------------------------------------------- |
| `vg generate image`             | `generate_image`             | Make images from a prompt, or edit and combine pictures                 |
| `vg generate video`             | `generate_video`             | Make a clip from a prompt, or animate an image                          |
| `vg generate 3d`                | `generate_3d`                | Make a textured 3D model (GLB) from a prompt or pictures of the subject |
| `vg generate music`             | `generate_music`             | Compose music                                                           |
| `vg generate sound`             | `generate_sound`             | Make a sound effect from a description                                  |
| `vg generate speech`            | `generate_speech`            | Speak a line of text                                                    |
| `vg generate remove-background` | `generate_remove_background` | Cut the subject out of an image                                         |
| `vg generate upload`            | `generate_upload`            | Upload a file and get a URL the other commands take                     |
| `vg generate pricing`           | `generate_pricing`           | Show a model's price                                                    |
| `vg generate run`               | —                            | Run any model by its endpoint id                                        |
| `vg generate models`            | —                            | Search the models                                                       |
| `vg generate schema`            | —                            | Show a model's inputs and outputs                                       |
| `vg generate docs`              | —                            | Search the models' documentation                                        |

### Blender

Private cloud scenes, plus one-step jobs on a model file.

| Command                      | MCP tool                  | What it does                                                      |
| ---------------------------- | ------------------------- | ----------------------------------------------------------------- |
| `vg blender session`         | `blender_session`         | Create, list, resume, fork, restore or delete a scene             |
| `vg blender execute-code`    | `blender_execute_code`    | Run Python in the scene                                           |
| `vg blender get-scene-info`  | `blender_get_scene_info`  | List the scene's objects, materials and animations                |
| `vg blender preview`         | `blender_preview`         | Take pictures of the scene from several angles                    |
| `vg blender search-assets`   | `blender_search_assets`   | Search Poly Haven for models, textures and HDRIs                  |
| `vg blender import-asset`    | `blender_import_asset`    | Bring in a model, an image or a Poly Haven asset                  |
| `vg blender render`          | `blender_render`          | Render a scene or a model file as an image or a turntable video   |
| `vg blender export`          | `blender_export`          | Export the scene, or convert an FBX or OBJ to GLB                 |
| `vg blender measure`         | `blender_measure`         | Lay a grid in metres over pictures, or check a model against them |
| `vg blender parts`           | —                         | Write the helpers that build a model from measured parts          |
| `vg blender decimate`        | `blender_decimate`        | Make a lighter copy that keeps the look                           |
| `vg blender bake`            | `blender_bake`            | Bake a detailed model's maps onto a game-ready one                |
| `vg blender project-texture` | `blender_project_texture` | Paint pictures back onto a model                                  |
| `vg blender rig`             | `blender_rig`             | Give a character a skeleton and animate it                        |
| `vg blender add-animations`  | `blender_add_animations`  | Add animations to a rigged character                              |

### 3D models

| Command                     | MCP tool                 | What it does                                                           |
| --------------------------- | ------------------------ | ---------------------------------------------------------------------- |
| `vg asset inspect-model`    | `asset_inspect_model`    | Report a GLB's triangles, size, textures, skeleton and clips           |
| `vg asset optimize`         | `asset_optimize`         | Fix a GLB's scale, facing and pivot, cut its triangles and compress it |
| `vg asset texture-compress` | `asset_texture_compress` | Resize and recompress a GLB's textures                                 |
| `vg asset render-model`     | `asset_render_model`     | Take review pictures of a three.js model written as code               |
| `vg asset rebuild-object`   | —                        | Rebuild an object from a picture as three.js code, one step at a time  |

### Sprites and images

Image tools read PNG; `inspect-aseprite` reads `.aseprite` files, and the manifest tools read Lua or JSON.

| Command                         | MCP tool                     | What it does                                                                                                      |
| ------------------------------- | ---------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `vg asset sprite-presets`       | `asset_sprite_presets`       | List the animation presets: frames, timing and poses                                                              |
| `vg asset sprite-prompt`        | `asset_sprite_prompt`        | Write the prompt for a sprite or a pose board, or to repair one frame                                             |
| `vg asset slice-spritesheet`    | `asset_slice_spritesheet`    | Cut a pose board into clean, aligned frames, a sheet and a GIF. `--recover` finds poses that drifted off the grid |
| `vg asset normalize-canvas`     | `asset_normalize_canvas`     | Put frames on one canvas size with a shared baseline                                                              |
| `vg asset pack-spritesheet`     | `asset_pack_spritesheet`     | Pack frames into a sheet and its JSON                                                                             |
| `vg asset inspect-image`        | `asset_inspect_image`        | List image sizes. With `--frame WxH`, also a sheet's filled cells and faulty frames                               |
| `vg asset sprite-baseline`      | `asset_sprite_baseline`      | Measure or fix where feet and centres sit in a sheet's cells                                                      |
| `vg asset pixel-snapper`        | `asset_pixel_snapper`        | Snap an image to its true pixel grid, or a sheet with `--cols` and `--rows`                                       |
| `vg asset chroma-clean`         | `asset_chroma_clean`         | Key out a flat coloured background                                                                                |
| `vg asset scale-image`          | `asset_scale_image`          | Upscale pixel art by a whole number, or resize a picture smoothly                                                 |
| `vg asset align-framing`        | `asset_align_framing`        | Match a render's framing to a reference, or crop a region                                                         |
| `vg asset compare-reference`    | `asset_compare_reference`    | Put a reference and a capture side by side                                                                        |
| `vg asset inspect-aseprite`     | `asset_inspect_aseprite`     | Read an Aseprite file as JSON                                                                                     |
| `vg asset manifest-check`       | `asset_manifest_check`       | Check an asset manifest against the files on disk                                                                 |
| `vg asset manifest-export-json` | `asset_manifest_export_json` | Convert a Lua asset manifest to JSON                                                                              |
| `vg asset tilemap-editor`       | —                            | Edit a tilemap in the browser                                                                                     |

### Audio and video

| Command                    | MCP tool                | What it does                                           |
| -------------------------- | ----------------------- | ------------------------------------------------------ |
| `vg asset audio-master`    | `asset_audio_master`    | Trim, level and encode an audio take                   |
| `vg asset video-to-sheet`  | `asset_video_to_sheet`  | Turn a video into a sprite sheet                       |
| `vg asset frames-to-video` | `asset_frames_to_video` | Turn frames into a video                               |
| `vg asset inspect-video`   | `asset_inspect_video`   | Inspect a video frame by frame: cuts, silences, stills |
| `vg asset trailer-render`  | `asset_trailer_render`  | Cut and mix a trailer                                  |

### Build and test

| Command                | MCP tool            | What it does                                                                     |
| ---------------------- | ------------------- | -------------------------------------------------------------------------------- |
| `vg new`               | —                   | Start a Phaser game, or three.js, React Three Fiber or no engine with `--engine` |
| `vg skills`            | `skills`            | List the game-studio skills, or read one                                         |
| `vg references search` | `references_search` | Search prefabs, 3D models and captures of games                                  |
| `vg references get`    | `references_get`    | Copy a prefab or a model into the game, or open a capture                        |
| `vg check`             | `check`             | Run a headless check on a build: `canvas` or `scripted-playtest`                 |
| `vg check net`         | —                   | Measure the lag and jitter two players see                                       |
| `vg playtest run`      | `playtest_run`      | Have a model play the game and report                                            |
| `vg playtest`          | —                   | Drive a browser by hand: `open`, `click`, `press`, `screenshot` and more         |
| `vg animation`         | —                   | Check and film clips in the game's Animation Lab viewer                          |
| `vg job status`        | `job_status`        | Follow a long-running job, fetch its result or cancel it                         |

### Ship

| Command           | MCP tool       | What it does                                             |
| ----------------- | -------------- | -------------------------------------------------------- |
| `vg deploy`       | `deploy`       | Publish a build at `{slug}.vibedgames.com`               |
| `vg games list`   | `games_list`   | List your games                                          |
| `vg games browse` | `games_browse` | Browse everyone's games                                  |
| `vg games delete` | `games_delete` | Delete one of your games for good                        |
| `vg games source` | `games_source` | List or download a game's source as last deployed        |
| `vg games update` | `games_update` | Rename a game, or make its source remixable or private   |
| `vg fork`         | `fork`         | Fork a remixable game's source into a new game of yours  |
| `vg distribute`   | —              | Package a build for itch.io, Poki, iOS, Android and more |

### Account and setup

| Command             | MCP tool       | What it does                                        |
| ------------------- | -------------- | --------------------------------------------------- |
| `vg whoami`         | `whoami`       | Show the signed-in account                          |
| `vg credits`        | `credits`      | Show your credit balance and recent usage           |
| `vg credits redeem` | —              | Redeem a credit code                                |
| `vg credits buy`    | —              | Start a card payment for credit                     |
| `vg report issue`   | `report_issue` | Report a bug in Vibedgames as a public GitHub issue |
| `vg login`          | —              | Sign in through the browser                         |
| `vg logout`         | —              | Sign out                                            |
| `vg init`           | —              | Install `vg`, and the skills with `--skills`        |
| `vg update`         | —              | Update `vg` and the installed skills                |
| `vg config`         | —              | Show and change saved settings                      |
| `vg completions`    | —              | Print shell completions                             |

### Examples

```sh
vg new my-game --engine threejs      # phaser (default), threejs, react-r3f or none
vg new my-game --template owner/repo # a GitHub template instead (owner/repo[/sub/dir][#ref])
vg references search explosion --kind prefab --engine three
vg references get <id>               # code to src/prefabs, a model to public/models
vg generate image --prompt 'a mossy stone golem, side view' --download art/golem.png
vg generate run <model> --async      # returns at once; follow it with vg job status <model> <id>
vg blender session --action create --name Village
vg blender execute-code --session_id <id> --code 'bpy.ops.mesh.primitive_cube_add()'
vg blender preview --session_id <id> --out previews/
vg blender render --model_url model.glb --frames 60 --out spin.mp4
vg asset inspect-image hero.png --frame 64x64
vg job status <job_id>               # a Blender, asset, playtest or check job
vg config set generate.provider codex
vg deploy                            # the game's folder; reads vibedgames.json or --slug
vg games delete <slug> --yes
```

## Conventions for agents

- **Output.** Every command that returns data takes `--json` (or `VG_JSON_OUTPUT=1`)
  and `--field <path>`. Data goes to stdout; progress, warnings and errors go to
  stderr. Colour is off unless stdout is a terminal (`FORCE_COLOR` turns it back on).
- **Exit codes.** `0` success, `1` failure (not logged in, the API refused, a
  file is missing, input the API rejects), `2` bad usage: an unknown flag, or a
  confirmation an agent has to pass explicitly (`--yes`).
- **No prompts without a TTY.** Anything destructive refuses with exit 2 and
  names the flag to pass instead of waiting for input.
- **One name everywhere.** Each command that reaches the server calls the same API
  procedure as its MCP tool: `vg games list`, `games_list` and `games.list`. Blender
  and asset jobs are under `asset`: `vg blender session` is `asset.blenderSession`. The full API is at [`/openapi.json`](https://www.vibedgames.com/openapi.json).

## Local first, cloud when needed

Blender scene commands use private cloud sessions. For direct file conversion, rendering, baking and animation merging, `vg blender` shares the local and cloud runners.

For `vg playtest run` and `vg check scripted-playtest`, `--where auto` drives
a local browser. Model play requires `vg login` or `VG_TOKEN` even with a local
browser. Use `--where cloud` to upload a build for a hosted browser run.

For `vg asset <tool>` and `vg check canvas`, `--where auto` runs locally when
the required tools are available (ffmpeg, Blender, the project's Playwright, …)
and otherwise in a Vibedgames container, billed by the second against your
credits. Use `--where local` to prevent fallback. The Python tools run on
Pyodide bundled into the CLI (`uv` on PATH is a faster path), and glTF inspect,
optimize and same-rig `add-animations` are plain JS that runs anywhere, free.
A cloud run returns a `job_id`; `vg job status <job_id>` follows it, and the
CLI writes the job's output files back here. Cloud playtests pack the built
folder (`--build`, `dist/` by default) and run it in a hosted browser.

Most commands support `--json` for machine-readable output, and `--field <path>`
to print one value out of it — `vg generate upload x.png --field url` prints the
bare URL, ready for `$(...)` capture, so no JSON processor is needed. The path is
dotted, takes `images[0]` or `images.0`, and counts negative indices from the
end; a path that doesn't resolve is an error rather than an empty line.

`vg init` installs the CLI alone. If you already have `vg` on PATH, skip this step.

`vg init --skills` downloads the skills from vibedgames.com's Agent Skills index
(`/.well-known/agent-skills/index.json`, each download checked against its digest) and installs one copy
of each in `.agents/skills/`, which Codex, Cursor and most other agents read
directly; Claude Code (and agents with a skills dir of their own) gets a symlink
per skill. Both `--agent` and `--global` imply `--skills`. `--agent` narrows or widens the set (`'*'` for every supported agent),
`--global` targets your home directory instead of the project. Re-running it, or
`vg update`, refreshes the skills and removes any dropped upstream. Nothing but
the download leaves your machine. `VG_SKILLS_SOURCE` points it at a local directory
of skills (one `<name>/SKILL.md` per skill) or another index URL instead. `vg update`
refreshes the project installation if present, otherwise the home installation.
Use `vg update --global` to select the home installation explicitly. Outside CI,
the CLI checks for a new CLI version at most once a day and refreshes installed
skills when it finds one. Disable this with `vg config set update.auto false`.

Both self-update with whichever package manager installed the CLI, detected
from its install path (npm, pnpm, yarn or bun) — installing with a different
one would write a second copy into a prefix your shell may not be looking at.
If that manager isn't on PATH, the CLI prints the exact command to run instead
of failing with a bare exit code.

The server holds the provider API keys. Use `vg generate` to submit a generation and `vg job status <endpoint_id> <request_id>` to follow it. The MCP equivalents are the typed `generate_*` tools and `job_status`. For a Blender, asset or playtest job, pass just its `job_id` to the status command.

## Using with a coding agent

Use the Vibedgames plugin or MCP skills when connected. Otherwise, read `vg skills game-playbook` and follow links with `vg skills <name> --file <path>`. Both commands read from the public skill catalog without creating local skill directories. For offline use or agent discovery from disk, run `vg init --skills` and restart the agent.

## How deploy works

1. Picks the build output (`dist`/`build`/`out`) when the directory is a project root
2. Walks the directory, checks the caps and that `index.html` exists, and packs it into one
   `.tgz` bundle
3. Calls `games.deploy` with `bundle: true` (and the project's source archive) — stages a deployment
   beside the live one and gets a signed `/api/upload` URL for the bundle
4. PUTs the bundle there
5. Calls `games.deploy` again with `publish: true` — the server unpacks the bundle and the game
   switches to the new deployment at `{slug}.vibedgames.com`; until then the old one keeps serving

Each publish also commits the project (the directory holding `vibedgames.json`,
minus ignored and secret files) to the game's own Git history on Vibedgames,
which `vg games source` reads and `vg fork` copies. A new game is remixable:
anyone can read and fork its source. `--no-remixable` (or
`vg games update <slug> --no-remixable`) keeps it to you.

## Auth

`vg login` is OAuth device authorization (RFC 8628): the CLI prints a code,
opens `/device` in the browser, and polls until the person approves it there.
The access token and its refresh token are stored at `~/.config/vg/auth.json`
and refreshed as needed; `vg logout` revokes them, as does Disconnect under
Settings → Connected apps.
`VG_TOKEN` overrides it (for CI and headless agents) and `VG_API_URL` points the
CLI at a non-production API. A saved login is only ever sent to the server it
was made on, so another server needs `VG_TOKEN` or its own `vg login`.

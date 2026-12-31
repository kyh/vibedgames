# Vibedgames (CLI)

Start with the [Vibedgames plugin or MCP server](https://www.vibedgames.com/install/mcp) for game design, assets, hosted playtesting and deployment. Use the CLI for local work such as scaffolding a project, driving a browser or packaging a build. Commands support structured output for coding agents.

## Optional local setup

Use `npx vibedgames <command>` for a single command. To keep `vg` on PATH, run the following once.

```sh
npm i -g vibedgames
```

## Commands

```sh
vg new <slug>                    # scaffold a Phaser 4 + Vite + TS game
vg new <slug> --engine threejs   # scaffold a Three.js + Vite + TS starter
vg new <slug> --engine react-r3f # scaffold a React + R3F + drei + Vite + TS starter
vg new <slug> --engine none      # minimal Vite + TS + canvas
vg new <slug> --template owner/repo  # a third-party GitHub template instead (owner/repo[/sub/dir][#ref])
vg new <slug> --here             # scaffold into the current directory
vg init [--skills] [--global] [--agent …]   # install vg with optional offline skills
vg update                        # update the CLI and installed skills to latest
vg config [list|get|set|unset]   # saved settings, e.g. vg config set generate.provider codex
vg login              # authenticate via browser
vg logout             # clear credentials
vg whoami             # show current user
vg deploy [dir]       # deploy a game directory (reads vibedgames.json or --slug)
vg games list         # your games and their live deployments
vg games delete <slug> --yes   # delete one of your games, permanently
vg games browse [query] [--category shooter|battle|driving|sports|co-op|webcam] [--tag 3d|multiplayer]  # the games on Vibedgames (no login)
vg games source <slug> [--out dir]   # a game's source as last deployed (yours, or any remixable game)
vg games update <slug> [--name] [--remixable|--no-remixable]   # rename a game or share its source
vg references search [query] [--kind prefab|model|capture] [--engine three|phaser] [--tag impact]  # prefabs (ready-made code, such as effects) and 3D models to copy into a game, captures of games to study (no login)
vg references get <id> [--out <dir>]  # copy a prefab's source to src/prefabs or a model to public/models, and its frames to art/references
vg references add <path...>  # add screenshots, recordings, or folders of prefabs and models, to the library in private (admins)
vg fork <slug> [target]  # fork a remixable game's source into a new game of yours
vg skills [name] [--file <path>]  # list skills or read a skill or reference online
vg credits            # credit balance + recent usage
vg completions <bash|zsh|fish>   # print shell completions

vg generate run <model> [params]   # run a generative model (waits for result)
vg generate models [query]        # search/list available models
vg generate schema <model>        # fetch a model's input/output schema
vg generate pricing <model>       # fetch pricing for a model
vg job status <model> <id>   # check an async request (--result, --cancel)
vg generate upload <file>         # upload an asset, get a URL
vg generate docs <query>          # search generative-model documentation
vg generate image|video|3d|music|sound|speech|remove-background  # on default models

vg blender session --action create --name Village
vg blender execute-code --session_id <id> --code 'bpy.ops.mesh.primitive_cube_add()'
vg blender look --session_id <id> --out previews/
vg blender export --session_id <id> --out model.glb
vg blender render --model_url model.glb --frames 60 --out spin.mp4
vg asset <tool>       # sprite, sheet, model and audio tools (`vg asset --help`)
vg job status <job_id>  # follow a hosted asset, playtest or check job
vg check <tool>       # headless checks: canvas, net, scripted-playtest
vg animation <command> # check and capture clips in a game's open Animation Lab viewer
vg playtest <args…>   # drive a real browser; `vg playtest run` has a model play
vg distribute <target>  # package for a portal, iOS or Android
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
- **One command per operation.** Replace spaces and hyphens with underscores to get the MCP tool name. The CLI and MCP share the API procedures below.

| `vg` command                                            | MCP tool                                 | API procedure                                                                                |
| ------------------------------------------------------- | ---------------------------------------- | -------------------------------------------------------------------------------------------- |
| `vg deploy`                                             | `deploy`                                 | `games.deploy`                                                                               |
| `vg games list`                                         | `games_list`                             | `games.list`                                                                                 |
| `vg games delete`                                       | `games_delete`                           | `games.delete`                                                                               |
| `vg games browse`                                       | `games_browse`                           | `games.browse`                                                                               |
| `vg games source`                                       | `games_source`                           | `games.source`                                                                               |
| `vg games update`                                       | `games_update`                           | `games.update`                                                                               |
| `vg references search\|get`                             | `references_<same>`                      | `references.search`, `references.get`                                                        |
| `vg references add`                                     | (none: a local file, admins only)        | `references.addCapture`, `references.addPrefab`, `references.addModel`, `references.process` |
| `vg fork`                                               | `fork`                                   | `games.fork`                                                                                 |
| `vg generate run`, `vg generate models\|schema\|docs`   | (none, see below)                        | `generate.<same>`                                                                            |
| `vg generate <pricing\|upload>`                         | `generate_<same>`                        | `generate.<same>`                                                                            |
| `vg generate <image\|video\|3d\|…>`                     | `generate_<same>` (`-` as `_`)           | `generate.image`, `generate.model3d`, …                                                      |
| `vg job status`                                         | `job_status`                             | `asset.status` or `generate.status`                                                          |
| `vg blender <command>`                                  | `blender_<command>`                      | `asset.blenderSession`, `asset.blenderLook`, …                                               |
| `vg blender render`                                     | `blender_render`                         | `asset.blenderRender` for scenes, `asset.render` for files                                   |
| `vg blender export`                                     | `blender_export`                         | `asset.blenderExport` for scenes, `asset.fbxToGlb` for files                                 |
| `vg blender bake`, `vg blender add-animations`          | `blender_bake`, `blender_add_animations` | `asset.bake`, `asset.addAnimations`                                                          |
| `vg blender low-poly`, `vg blender repaint`             | `blender_low_poly`, `blender_repaint`    | `asset.lowPoly`, `asset.repaint`                                                             |
| `vg blender rig`                                        | `blender_rig`                            | `asset.rig`                                                                                  |
| `vg asset inspect\|optimize`                            | `asset_<same>`                           | `asset.<same>`                                                                               |
| `vg asset <recipe>` (`video-to-sheet`, …)               | `asset_<recipe>` (`-` as `_`)            | `asset.videoToSheet`, …                                                                      |
| `vg asset <tool> --where cloud` (`pack-spritesheet`, …) | `asset_<tool>` (`-` as `_`)              | `asset.packSpritesheet`, …                                                                   |
| `vg playtest run`                                       | `playtest_run`                           | `playtest.run`                                                                               |
| `vg check canvas\|scripted-playtest`                    | `check`                                  | `playtest.check`                                                                             |
| `vg credits`                                            | `credits` (balance only)                 | `credits.me`                                                                                 |
| `vg report issue`                                       | `report_issue`                           | `report.issue`                                                                               |
| `vg skills [name] [--file <path>]`                      | `skills`                                 | (`/.well-known/agent-skills`)                                                                |
| `vg whoami`                                             | `whoami`                                 | `auth.me`                                                                                    |

Local-only commands (`new`, `init`, `update`, `config`, `login`, `logout`,
`distribute`, `completions`, `vg animation`, `vg asset tilemap-editor`, the interactive `vg playtest`
primitives and `vg check net`) have no tool. Neither do `vg credits buy` and `redeem` (app
directories ban selling credit), nor `vg generate run` (any model by endpoint id), the
model search behind it and `vg asset rebuild-object`'s pipeline steps: MCP directories refuse a
tool that runs operations it does not list, so MCP gets one tool per default model and per
`vg asset` tool instead.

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

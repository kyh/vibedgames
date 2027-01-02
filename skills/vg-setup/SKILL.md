---
name: vg-setup
description: "Connect to Vibedgames through the plugin or MCP, choose tools for a game-building task, and set up the optional CLI for local work. Use when tools are missing, sign-in fails or a job says there is no credit."
---

# Set up Vibedgames

Use the Vibedgames plugin or MCP tools when connected. Read the `game-playbook` skill first. The `skills` tool and `skill://` resources are available without signing in. If the agent needs a connection, use the [setup guide](https://www.vibedgames.com/install/mcp).

Use the tools your connection exposes. Look for `games_browse` for examples, `references_search` for prefabs (finished code, such as effects), 3D models and captures of games to study, `generate_*` for art and audio, `asset_*` for processing, `playtest_*` for hosted tests, and `deploy` for publishing. Check each input schema. Connected tools can request OAuth directly. If a tool is missing and you have a shell, use the CLI below.

`playtest` requires a build that publishes `window.__GAME_DIAGNOSTICS__` and `window.__GAME_TEST_HOOKS__` under `?test=1`. It fails a blank screen or an error at once, then has a model play. See the `playtest` skill for the archive upload and manual input checks.

The npm packages a game itself imports (`@vibedgames/multiplayer`, `gamepad`, `playtest`, `animation-lab`) need no account: `game-playbook` → "Libraries a game installs".

Continue below for local tasks such as `vg new`, interactive browser controls and `vg distribute`, or when the agent only has a shell.

## 1. Find the CLI

```sh
command -v vg
```

- **Found:** use `vg` as written in the skills.
- **Not found:** don't stop to install it. Run every `vg …` command as
  `npx -y vibedgames@latest …` instead: same flags, same output, same exit
  codes. Each shell call starts fresh, so write the full `npx` form every
  time; an alias won't carry over.

`npm install -g vibedgames` puts a real `vg` on PATH. Only run it if the user
wants that. `vg init --skills` attempts a global CLI install or update too,
and adds project skills for Cursor, Codex and other agents. Use `vg skills <name>`
to read one skill without installing it.

## 2. Check sign-in

Only commands that reach Vibedgames need an account: `deploy`, `fork`, `games list`, `games delete`,
`generate` (except runs the `codex` provider handles locally; `--async` runs and
URL references fall back to Vibedgames), `credits`, `vg playtest` when a model plays, `whoami`,
and any `vg asset` run that goes to the cloud (`--where cloud`, or
`auto` when a tool it needs isn't installed).
`vg games browse`, `vg references search|get`, `vg report issue`, `vg new` and the browser steps of `vg playtest` (`open`, `click`, `screenshot`) work without an account. The first
`vg playtest` installs `agent-browser` globally (`npm install -g`) and a
browser for it; tell the user before running it the first time.

Every `vg …` here means `npx -y vibedgames@latest …` when step 1 found no `vg`.

```sh
vg whoami --json   # {"email","id","name"} when signed in; exits 1 when not
```

## 3. Sign in (only when needed; the human does it once)

Choose one:

- **API key (best for headless or CI):** the user creates a key at
  https://www.vibedgames.com/settings and sets `VG_TOKEN` in the environment.
  `VG_TOKEN` overrides any saved login. You can't create the key for them.
- **Device code:** run `vg login` **in the background**, since it waits up to
  10 minutes for approval. It prints an 8-character code and an approval URL
  (`https://www.vibedgames.com/device?user_code=…`), and tries to open a browser.
  Give the user the code and that URL; the browser won't open in a remote or
  headless shell. Continue once it prints `Logged in successfully`. If it says
  `Code expired`, run it again. `Login was denied` means the user said no, so
  ask before you try again. A `vg` older than this flow can't log in, so if
  `vg login` fails, run `npx -y vibedgames@latest login`.

Then re-run `vg whoami --json` to confirm.

Never ask the user to paste a token into the chat, and never write one into
game code. A deployed game is public, so anyone could copy a token from it.

## 4. Report a bug in Vibedgames

When a tool or command is broken in a way only a code change can fix (it keeps failing on valid input, returns a wrong result or contradicts its own description), file it once with `report_issue`, or from a shell:

```sh
vg report issue --title "asset optimize drops the second UV set" \
  --tool_name "asset optimize" \
  --problem "The output GLB has no TEXCOORD_1, so its lightmap is lost." \
  --call "vg asset optimize room.glb --out room.min.glb" --field issueUrl
```

It opens a **public** GitHub issue: leave out names, emails, keys, private URLs and the user's own content. It needs no login, so a broken sign-in can be reported too, and takes five an hour. Don't report bugs in the user's game, bad arguments, a declined sign-in or missing credit. Then tell the user what broke, give them the issue's URL and carry on.

## 5. Credit for generation and cloud jobs

Hosted generation and cloud processing spend account credit. New accounts start at $0. Use `--where local` on supported processing commands to prevent a paid cloud fallback.
`vg deploy`, hosting and multiplayer are free. To check credit:
`vg credits --json`.

---
name: vg-setup
description: "Connect to Vibedgames through the plugin or MCP, choose tools for a game-building task, and set up the optional CLI for local work."
---

# Connect to Vibedgames

Use the Vibedgames plugin or MCP tools when connected. Read the `game-playbook` skill first. The `skills` tool and `skill://` resources are available without signing in. If the agent needs a connection, use the [setup guide](https://www.vibedgames.com/install/mcp).

Use `games_browse` for examples, `generate_*` for art and audio, `asset_*` for processing, `playtest_run` and `check` for hosted tests, and `deploy` for publishing. A connected tool can request OAuth when it needs an account. Skip CLI setup and CLI login for these tasks.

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
wants that. `vg init --skills` also adds the skills to a project for Cursor, Codex and
other agents.

## 2. Check sign-in

Only commands that reach Vibedgames need an account: `deploy`, `fork`,
`generate` (except runs the `codex` provider handles locally; `--async` runs and
URL references fall back to Vibedgames), `credits`, `playtest run`, `whoami`,
and any `vg asset` or `vg check` run that goes to the cloud (`--where cloud`, or
`auto` when a tool it needs isn't installed).
`vg new` and plain `vg playtest` work without an account. The first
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

## 4. Credit (generation only)

`vg generate` and cloud runs spend account credit, and new accounts start at $0.
`vg deploy`, hosting and multiplayer are free. To check credit:
`vg credits --json`.

# Vibedgames Zero

The zero-prompt game maker: give it one line, or a Steam wishlist link and no idea at all, and a studio of agents designs, builds, playtests and keeps improving a browser game.

Install the studio separately from the base CLI. You need Node 24 or later, Git and a signed-in Codex CLI, or Claude Code for Anthropic models.

```sh
npm install -g vibedgames  # skip if vg is already on PATH
vg login
npx @vibedgames/zero start neon-drift --idea "A downhill night race through a flooded city" --max-cycles 1
```

The first successful turn creates a concept and reference board. Open `~/vibedgames/neon-drift/.vgzero/preview.html` to inspect the pitch, attributed screenshots and any clips. Agents run on `openai/gpt-6.3-astra` through Codex. Use `--model anthropic/claude-opus-5.6` to run on Claude Code. Resume with `npx @vibedgames/zero start neon-drift` to continue through production and ongoing iteration. The cycle limit counts total specialist attempts, including retries. Publishing requires approval by default.

Zero ships the [sample catalog](../../games) and role prompts. Each time it starts, it runs `vg init --skills` in the game's `.vgzero/` folder, which installs or updates the [Vibedgames skills](../../skills) and `vg` itself. Git ignores that folder, and the project's own skills are left alone. Each specialist reads its [assigned skills](./src/skills.ts) before it works, and Zero says so when one was not opened. If the install fails, agents use the copies already there, or read them with `vg skills <name>`.

The creative director uses browser captures or local references. Zero checks local media paths and renders the board from `board.json`. Keep the files together. The gameplay designer and visual director hand off `spec.md` and `visual.md` to production. Existing workspaces resume their saved phase. The producer can commission new creative or visual work later.

For a persistent `vgz` command, install or update with `npm install -g @vibedgames/zero@latest`. Run `vgz approve <slug>` to approve one deployment.

Each agent operates in the shape of Vercel's [Eve](https://vercel.com/blog/introducing-eve):

- **A durable, checkpointed loop.** Every turn is written to disk (`.vgzero/`),
  so an agent survives crashes, restarts, and individual context windows and
  resumes exactly where it stopped.
- **Clean-context subagents.** Each phase spawns a fresh headless Claude Code or Codex
  session — a specialist (producer / creative director / gameplay designer / visual director / engineer / artist / adversarial playtester /
  shipper) that starts with a clean context window and the full toolbelt.
  Everything it needs to know lives on disk, not in memory.
- **Filesystem-first definitions.** A subagent is a directory of markdown under
  [`agents/`](./agents): its name and place in the tree _is_ its definition.
  Edit the markdown (prompt or emoji) to redefine a subagent — no code change.
- **Per-turn observability.** Every turn appends one span to
  `.vgzero/trace.jsonl` (role, phase, cost, duration, outcome) — an append-only,
  machine-readable trail you can replay, audit, or monitor.
- **Human-in-the-loop.** Production deploys are gated on your approval; the agent
  keeps improving the game locally and never publishes without you.
- **Sandboxed workspace.** The agent works only inside its game workspace, and
  runs each subagent's tools there.

The agent does not reimplement any game knowledge. It drives the **Vibedgames
skills** and the **`vg` CLI** through its subagents.

You run it with **pnpm scripts** from `apps/zero/` (or with `-F @vibedgames/zero`
from the repo root):

```
pnpm start                   # open the dashboard — set up a new game on the setup screen
pnpm start --dir ~/games/my-proto    # adopt & evolve whatever project lives in that folder
pnpm start   neon-slasher --idea "a top-down neon slasher where every hit shakes the screen"
# …builds, generates art, iterates forever — but does NOT publish until you approve…
pnpm status  neon-slasher    # peek at progress
pnpm approve-game neon-slasher    # publish the current build to neon-slasher.vibedgames.com
pnpm stop    neon-slasher    # graceful stop (or just Ctrl-C / the S key)
```

### Interactive dashboard (TUI)

In a terminal, `pnpm start` opens the interactive dashboard
([tui](https://github.com/vercel-labs/tui)). Run it **with no arguments**
and it lands on the **setup screen**:

- **FOLDER** — optional: where the game lives. Point it at a directory that
  already contains a project and the agent **builds upon what's there** (the
  hint under the field confirms detection). Empty or omitted → a game from
  scratch.
- **START FROM** — `←`/`→` switches between describing the game and a Steam
  wishlist.
- **INSTRUCTIONS** — what should it build? Optional when the folder already has
  a project.
- **WISHLIST LINK** — shown in place of INSTRUCTIONS when you start from a Steam
  wishlist. See [Starting from a Steam wishlist](#starting-from-a-steam-wishlist).

The creative director names the game once it has chosen a concept. Until then
the game is `untitled-…`, or its folder's name. Agents run on GPT-6.3 Astra.
To use another model, open the dashboard with it: `vgz --model anthropic/claude-opus-5.6`.

`TAB`/`↑↓` move between fields, `ENTER` starts, `ESC` quits. From the command
line, `pnpm start <slug>` resumes a game and `pnpm start --dir <folder>`
adopts one directly — both skip the setup screen.

The dashboard shows run status + spend, a phase/cycle/deploy strip, the
scrollable **ACTIVITY** feed of what the current subagent is doing, the
director's **BACKLOG** (on terminals ≥ 96 cols), and the current turn with
elapsed time. Left alone, the loop just keeps going — the hotkeys steer it at
runtime without stopping it:

- **`i`** — **steer**: type a directive ("focus on mobile controls") — it's
  injected into every subagent task until you change it (empty clears it)
- **`p`** — pause after the current step / resume
- **`s`** — stop after the current step · **`⇧S`** — stop at the next release
  point (a ship, or a ship-ready build)
- **`a`** — approve one deployment (same as `pnpm approve-game <slug>`)
- **`enter`** — resume a stopped agent from its saved phase
- **`↑↓` / `PgUp`** — scroll the activity feed
- **`q` / Ctrl-C** — stop, then exit; press again while stopping to force quit

### The orchestrator (new, opt in)

```sh
vgz start neon-drift --idea "A downhill night race" --orchestrator
```

Without `--orchestrator`, agents take turns in the fixed order this file describes. With it, one
agent, Zero, runs the studio, and you see one long conversation with it:

- **Zero decides who works next.** It has a [playbook](./agents/orchestrator/playbook.md) with the
  usual order, and may skip, repeat or reorder its steps. It builds nothing itself.
- **Threads work at the same time.** Each is one agent with one goal, a session it resumes and its
  own Git worktree, and may use subagents. `--threads` sets how many run at once (3 by default).
  Until the first playtest, only one at a time changes the game.
- **It needs nothing from you.** Write whenever you like: `TAB` opens a thread, and what you type
  goes to whoever is on screen. From another terminal, use `vgz tell <slug> "make it darker"`.
- **Code, not an agent, guards the game.** Work lands one thread at a time, and only when
  `typecheck` and `build` pass on it merged with the game. A build is offered for publishing only
  when a playtester gave it 4 out of 5 or more in every part, with no blockers. `^P` or
  `vgz approve` publishes it once. If the last playtest failed, that publishes the current build
  anyway. Before the first playtest, nothing can be published.

The conversation, threads and scores are in `.vgzero/zero.db` (SQLite). What agents know is in
Markdown: the design documents, and one file per topic in `.vgzero/memory/`. Worktrees are in
`~/.cache/vg/zero/worktrees/`. A game inside a larger Git repository gets none, so only one thread
changes it at a time.

A game started this way stays this way, so a resume needs no flag. `--interval`,
`--checkpoint-wait` and the steering key belong to the fixed order only.

### Checkpoints (the agent asks for feedback)

At real milestones — first playable, a big feature, a release — the director
writes `.vgzero/checkpoint.md`, and the loop **holds with a countdown**
(`--checkpoint-wait`, default 120s): the dashboard shows what it wants you to
test and what it's asking. Press `ENTER` to continue now, `i` to respond (your
directive answers it and continues), `s` to stop — or say nothing and it keeps
going on its own.

### Built-in quality ratchet

The loop can't run forever on the agents' word alone, so the harness enforces:

- **Quality gate** — after engineering phases the orchestrator itself runs the
  workspace's `typecheck` + `build` scripts and refuses to advance on red (the
  phase retries with the failure in the journal).
- **Git ratchet** — every successful phase is a commit in the game workspace
  (`.vgzero/` stays out of history), so a phase that made things worse is a
  `git revert`, not a hope the next agent notices.
- **Journal compaction** — `journal.md` is kept bounded (newest 40 entries);
  older history lives in the git log.
- **Failure forensics + resume** — a failed turn journals what it left on disk
  (uncommitted diff summary) and the next attempt **resumes the dead session**
  (`--resume`, once per failure chain) instead of re-deriving the work; a
  failed resume falls back to a fresh session.
- **Rate-limit stand-down** — a provider usage/rate-limit failure doesn't burn
  the retry budget: the loop parses the reset time from the message when
  present ("resets 7:40am (America/Los_Angeles)") and sleeps through it.
- **No nested repos** — a workspace inside an existing git repository (e.g. a
  game dir in a monorepo) never gets `git init`; the phase ratchet stands down
  and history belongs to the enclosing repo.

### Operator notifications

Events that block on a human — a build awaiting deploy approval, a checkpoint,
a rate-limit stall, a phase skipped after repeated failures — post a
notification: macOS native by default, or set `ZERO_NOTIFY` to any shell
command (it runs with `ZERO_NOTIFY_TITLE` / `ZERO_NOTIFY_MESSAGE` in the
environment — point it at ntfy, a Slack webhook, etc.).

When stdout isn't a TTY (CI, piped logs) — or with `--no-tui` — Zero
streams the same events as plain log lines instead (there it needs
a slug to resume, or something to build from up front: `--idea`, `--wishlist`,
`--context` or `--dir`).

### Deploys need your approval

By default **nothing goes live without you.** The agent builds, playtests, and
keeps improving the game locally; when it reaches a release point it does **not**
publish — it just records that a build is ready. Run `pnpm approve-game <slug>`
and the agent ships the **current** build (after the in-flight step finishes,
so what goes live is the build you approved, not a newer one). Approval grants
**one** deployment; the next release needs fresh approval. Pass `--auto-deploy`
on `start` to opt into continuous, unattended deploys instead.

A build also has to pass its playtest. While QA has a blocker or major issue open,
Zero holds the release, with or without `--auto-deploy`, and the Director plans the fixes.
Your own approval overrides that: it publishes the current build anyway.

Deploys also require an authenticated `vg` CLI: when `vg` isn't logged in the
ship step is **skipped** (journaled, loop keeps iterating) rather than burning
a turn on a failing deploy — run `vg login` (or set `VG_TOKEN`) any time and
the next release point ships.

### Choosing where the game lives + building on existing files

The game's project directory defaults to `apps/zero/.workspaces/<slug>/`
(gitignored). Pass `--dir <path>` to put it anywhere you like — e.g.
`pnpm start my-game --idea "…" --dir ~/games/my-game`. (`stop`, `status`, and `approve` take the same `--dir`.)

If `--dir` points at a directory that **already contains a project**, the agent
**builds upon it** instead of scaffolding fresh: it reads the existing source,
adopts the stack/engine, makes it deployable, and evolves it. `--idea` is
optional in that case.

```bash
pnpm start my-proto --dir ~/code/my-proto   # adopt & evolve an existing game
```

### Giving it context

Pass `--context` to steer the build with more than a one-liner. It accepts:

- **literal text** — `--context "co-op only, controller-first, synthwave palette"`
- **a file** — `--context ./design-brief.md` (read inline)
- **a directory** — `--context ./references` (the agent gets read access and builds upon it)

The brief is written to `<dir>/.vgzero/context.md` and every subagent reads it
first. With `--context`, `--idea` is optional.

### Starting from a Steam wishlist

Pass a wishlist link in place of an idea, on the setup screen or on the command line:

```bash
pnpm start --wishlist https://store.steampowered.com/wishlist/id/<name>
```

Zero reads the wishlist and picks **one game at random**. That game inspires yours: the
agents follow its style, and are free to change the mechanics and the look. The pick is saved
with your game, so a resume works from the same one. DLC, soundtracks, adult games and games
with no screenshots are never picked.

The picked game's pitch, tags, key art, screenshots (up to 10) and full trailers with sound (up to 3) go to
`~/.cache/vg/zero/steam/<appid>/` (or under `$XDG_CACHE_HOME`). Every agent gets that folder,
and every game Zero makes on the computer shares it, so a game is downloaded once. Delete a folder to
download it again. The agents are told to describe the style in words, and never to ship the
files or pass them to `vg generate`.

Trailers are saved at up to 720p, about 20 to 40 MB each. Prompts only point agents at the
files, and each agent opens them its own way.

The wishlist has to be public: set **Game details** to Public in your
[privacy settings](https://steamcommunity.com/my/edit/settings). If the wishlist can't be used,
the setup screen comes back and says why.

## How it works

A single Node process runs the agent's **durable phase machine**. Each phase
invokes one subagent as a fresh headless Claude Code or Codex session with a role-specific
system prompt (loaded from [`agents/`](./agents)), the full toolbelt, the
published skills, and the `vg` CLI available:

| Phase      | Subagent                  | Does                                                                  |
| ---------- | ------------------------- | --------------------------------------------------------------------- |
| `concept`  | 💡 Creative director      | Compares directions and captures references for the preview           |
| `spec`     | 🧭 Gameplay designer      | Writes the design document, milestones and proofs in `spec.md`        |
| `visual`   | 🎥 Visual director        | Specifies framing, motion, UI and asset requirements in `visual.md`   |
| `scaffold` | 🛠️ Engineer               | `vg new` the engine (phaser/threejs) + install                        |
| `assets`   | 🎨 Artist                 | `vg generate` the first art set (sprites, VFX, bg)                    |
| `build`    | 🛠️ Engineer               | Core loop + mandatory craft pass                                      |
| `playtest` | 🔎 Adversarial playtester | Tests edge cases and files reproducible findings                      |
| `ship`     | 🚀 Shipper                | Only with your approval: `vg deploy ./dist` → `{slug}.vibedgames.com` |

After the first release decision, even if publication is deferred, it enters the **forever loop**, where the Director runs the
game like a product owner — triaging a typed backlog (bug / feature / gameplay /
balance / content / polish / art), fixing ship-stoppers first, then picking the
highest-impact work for the game's current maturity so it keeps _growing_, not
just glistening:

```
plan (🎬 Director triages the backlog & assigns the next item) → work (creative | visual | designer | engineer | artist | QA) → playtest → ship → plan → …
```

### Subagent definitions (filesystem-first)

Each subagent is defined by files on disk, not constants in code:

```
agents/
  charter.md            # shared system prompt, prepended to every subagent
  director/AGENT.md     # role prompt + frontmatter (emoji)
  creative/AGENT.md
  visual/AGENT.md
  designer/AGENT.md
  engineer/AGENT.md
  artist/AGENT.md
  qa/AGENT.md
  shipper/AGENT.md
```

Each `AGENT.md` opens with YAML-ish frontmatter and then the role prompt:

```md
---
emoji: 🛠️
---

ROLE: Game Engineer …
```

Every subagent runs with the full toolbelt — the charter and role prompt steer
what each one does. To retune a role, edit its prompt; no code change needed.

### Coordination + durable memory: the shared `.vgzero/`

Subagents never talk directly — they coordinate through files in
`<workspace>/.vgzero/`, which is also the agent's durable memory (so the loop
survives restarts and individual context windows):

- `state.json` — orchestrator-owned phase / cycle / iteration / deploy URL (the checkpoint)
- `spec.md` — the game design (designer)
- `backlog.json` — prioritized work, `[{id,title,detail,role,priority,status}]` (director)
- `context.md` — optional operator brief / reference (from `--context`), read first by every subagent
- `slug` — the name the creative director gave the game
- `next.json` — the current assignment `{role, type, task}` (director → work phase)
- `playtest.md` — QA findings
- `verdict.json` — whether the last playtest cleared the build for release, `{release, reason}`
- `journal.md` — append-only history every subagent writes to
- `trace.jsonl` — one span per turn (role, phase, cost, duration, outcome) — the agent's observability trail
- `STOP` — sentinel; `pnpm stop` writes it, the loop halts after the current step
- `APPROVE` — one-shot deploy approval; `pnpm approve-game` writes it, the next ship consumes it

The game itself is scaffolded directly into the game directory (default
`apps/zero/.workspaces/<slug>/`, gitignored; override with `--dir`).

### Observability: replaying a run

`.vgzero/trace.jsonl` records one JSON span per turn. Tail it live or slice it
after the fact:

```bash
tail -f apps/zero/.workspaces/<slug>/.vgzero/trace.jsonl
# total spend by role:
cat .vgzero/trace.jsonl | jq -s 'group_by(.role) | map({role: .[0].role, cost: (map(.costUsd // 0) | add)})'
```

## Prerequisites

1. **Node ≥ 24** — the scripts run the TypeScript sources directly. (Installed, Zero runs its native build, so it needs no particular Node.)
2. **A coding-agent CLI** logged in on your machine. OpenAI models, the
   default, run on the **Codex CLI** (`codex` on `PATH`, or `CODEX_BIN`; shells out to
   `codex exec --json` per phase). Anthropic models run on **Claude Code**
   (`claude -p`; `CLAUDE_BIN` to override). Same contract
   either way: one fresh clean-context session per phase, streamed into the
   dashboard. Checked at start; a missing binary fails fast. Codex reports
   token usage but not dollars, so spend shows as tokens on Codex and dollars on Claude Code.
3. Run `pnpm dogfood` at the repo root to link the development CLI. In this checkout, agents read `skills/` directly and nothing is installed.
4. Use `vg login` for generation and deployment.

### Building the package

From `apps/zero`, run `pnpm build:npm` to stage the package in `dist/npm/zero`. Install that directory with `npm install -g ./dist/npm/zero` to test locally. Games default to `apps/zero/.workspaces/<slug>` in this checkout and `~/vibedgames/<slug>` elsewhere.

Zero publishes as six npm packages: one native executable per platform,
and `@vibedgames/zero`, which depends on all of them as optional
dependencies, so npm installs only the one for the machine it runs on.

- `pnpm build:native [platform…]` compiles `src/index.ts` with
  [scriptc](https://scriptc.dev) into `dist/native/zero-<platform>/`, a
  ready-to-publish `@vibedgames/zero-<platform>` package holding
  `bin/vgz` with agent prompts and the sample catalog. The platforms are
  `darwin-arm64`, `darwin-x64`, `linux-arm64`, `linux-x64` (static musl, so any
  distro) and `win32-x64` (`scripts/platforms.ts`). scriptc links every target
  from one machine with [zig](https://ziglang.org) 0.16, so it needs zig on PATH;
  `--host` builds the current machine's own with its own linker instead. The
  compiler and its runtime packs install once into `.cache/`, outside the
  workspace's dependencies.
- `pnpm build:npm` stages `@vibedgames/zero` in `dist/npm/zero/`: its
  bin, `bin/vgz.js`, runs this platform's native build, and falls back
  to the JavaScript build beside it (`bin/vgz-node.js`, Node ≥ 24) where
  none is installed.

A native build needs no Node, so Zero runs on whatever Node `vg` runs
on, starts in milliseconds and uses a few MB. What scriptc cannot compile is
kept out of the source: no default imports (`src/node-path.ts` holds the one
for `node:path`), no `Intl` (only two of the five targets carry ICU), and no
dependency that runs in a Node island (citty and consola did, so `src/cli.ts`
and `src/log.ts` replace them).

### Publishing

A pushed tag `@vibedgames/zero@<version>` publishes, from
`.github/workflows/publish.yml` over npm trusted publishing (no token,
provenance attached). On a macOS runner it runs `pnpm build:native` (zig 0.16,
the one scriptc 0.5's runtime packs are built with: 0.15 fails the musl link
and 0.14 the Windows one) and `pnpm build:npm`, runs the darwin-arm64 binary,
then publishes the platform packages before `@vibedgames/zero`, since it
names them. `.github/workflows/zero-native.yml` cross-compiles every
platform the same way on a pull request that touches Zero, so a release
meets no surprise. To publish a version:

1. Bump `version` in `package.json` (the platform packages take it at build)
   and merge it to `main`.
2. `git tag -a @vibedgames/zero@<version> -m @vibedgames/zero@<version>`
   on that commit, and push the tag alone.

## Run

Each script runs the TypeScript sources on plain `node` (Node ≥ 24), with no
build step. From `apps/zero/`:

```bash
pnpm start <slug> --idea "<one-line idea>"
```

From the repo root, target the package with `-F`:

```bash
pnpm -F @vibedgames/zero start <slug> --idea "<one-line idea>"
```

The `start`, `stop`, `status`, and `approve-game` scripts each run
`node src/index.ts <cmd>` (`approve-game` runs `approve`: pnpm 12's builtin
`pnpm approve` would shadow a script named `approve`); everything after the
script name (the slug and any flags) is passed straight through. `pnpm typecheck` runs `tsrs --noEmit`.

### `start` options

| Flag                | Default                | Meaning                                                                                                                                                                                                  |
| ------------------- | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--idea`            | —                      | Seed idea. Optional with `--wishlist`, `--context`, or when `--dir` has a project.                                                                                                                       |
| `--wishlist`        | —                      | Steam wishlist link, in place of `--idea`. One random game from it is the inspiration.                                                                                                                   |
| `--context`         | —                      | Extra brief: literal text, a file (read inline), or a directory (referenced).                                                                                                                            |
| `--model`           | `openai/gpt-6.3-astra` | Model for every agent, by its [AI Gateway name](https://vercel.com/ai-gateway/models): `openai/gpt-6.3-astra`, `anthropic/claude-opus-5.6`. OpenAI models run on Codex, Anthropic models on Claude Code. |
| `--codex-roles`     | —                      | Comma-separated roles routed to codex even when `--model` is an Anthropic one (e.g. `engineer`) — bulk build work on a cheaper runner, judgment roles stay on claude.                                    |
| `--codex-model`     | `openai/gpt-5.6-sol`   | Model for `--codex-roles` turns.                                                                                                                                                                         |
| `--max-cycles`      | `0` (forever)          | Stop after N subagent runs (lifetime count, persisted).                                                                                                                                                  |
| `--checkpoint-wait` | `120`                  | Seconds an agent checkpoint waits for feedback before auto-continuing (0 = skip).                                                                                                                        |
| `--max-turns`       | `40`                   | Per-subagent agentic turn ceiling, on Claude Code only: Codex has none, so it is refused there. `--session-timeout` bounds both.                                                                         |
| `--idle-timeout`    | `45`                   | Kill a subagent that emits no output for this many minutes (0 disables).                                                                                                                                 |
| `--session-timeout` | `120`                  | Absolute cap on a single subagent session, in minutes (0 disables).                                                                                                                                      |
| `--interval`        | `0`                    | ms to pause between subagent runs.                                                                                                                                                                       |
| `--auto-deploy`     | off                    | Deploy automatically. Default OFF — deploys wait for `pnpm approve-game <slug>`.                                                                                                                         |
| `--skip-ship`       | off                    | Never prepare a release at all (use while testing).                                                                                                                                                      |
| `--dir`             | `~/vibedgames/<slug>`  | Project directory. In this checkout the default is `apps/zero/.workspaces/<slug>`.                                                                                                                       |
| `--guarded`         | off                    | Do **not** auto-approve tools — for debugging only; breaks autonomy.                                                                                                                                     |
| `--no-tui`          | off                    | Plain streamed logs instead of the interactive dashboard (automatic when not a TTY).                                                                                                                     |

Re-running `pnpm start <slug>` **resumes** from the saved phase.

### Other commands

```bash
pnpm approve-game <slug>   # grant one deployment of the current build
pnpm status  <slug>   # show phase / shipped / live URL / pending approval (--json for machine output)
pnpm stop    <slug>   # graceful stop after the current step
```

## ⚠️ Safety & cost

For unattended autonomy the agent runs each subagent with
`--dangerously-skip-permissions` (disable with `--guarded`, but then it will
block waiting for approvals and is no longer autonomous). That means subagents
run shell/file tools and **`vg generate` (costs money)** without asking.

- **Deploys are gated by default** — nothing publishes to production until you
  run `pnpm approve-game <slug>`. Only `--auto-deploy` lets the loop publish on
  its own (it writes to production R2 and serves a live game).
- Use `--max-cycles` while you're trying it out; `--skip-ship` if you never want
  it to even prepare a release.
- Watch the streamed output; stop anytime with `Ctrl-C` or `pnpm stop <slug>`.
- `status --json` is machine-readable for monitoring; `.vgzero/trace.jsonl` is
  the per-turn trail.
- Approximate spend is tracked in `state.json` (`totalCostUsd`).

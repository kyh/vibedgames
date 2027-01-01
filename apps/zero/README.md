# Vibedgames Zero

The zero-prompt game maker: give it one line, or a Steam wishlist link and no idea at all, and a studio of agents designs, builds, playtests and keeps improving a browser game. You can leave it alone from start to finish, or steer it whenever you like.

Install the studio separately from the base CLI. You need Node 24 or later, Git and a signed-in Codex CLI, or Claude Code for Anthropic models.

```sh
npm install -g vibedgames  # Zero installs it too, but the login below needs it
vg login
npx @vibedgames/zero start neon-drift --idea "A downhill night race through a flooded city" --max-cycles 1
```

The first agent creates a concept and reference board. Open `~/vibedgames/neon-drift/.vgzero/preview.html` to inspect the pitch, attributed screenshots and any clips. Agents run on `openai/gpt-6.3-astra` through Codex. Use `--model anthropic/claude-opus-5.6` to run on Claude Code. Resume with `npx @vibedgames/zero start neon-drift` to continue through production and ongoing iteration. The cycle limit counts agent turns, including retries. Publishing requires approval by default.

Zero ships the [sample catalog](../../games) and role prompts. Each time it starts, it runs `vg init --skills` in the game's `.vgzero/` folder, which installs or updates the [Vibedgames skills](../../skills) and `vg` itself, through `npx` if `vg` is not there yet. Git ignores that folder, and the project's own skills are left alone. Each specialist reads its [assigned skills](./src/skills.ts) before it works, is reminded of them on later turns, and Zero says so when one was not opened. If an update fails, agents use the copies already there. Zero does not start a game without skills.

Agents work in hidden, silent browsers. Zero makes sure of it for `vg playtest` and for Node scripts that agents write, and tells them to do the same with any other. They film the game with its sound (`vgz film`) and, on Codex plans that have its video tool, watch the film. That tool uploads the film to OpenAI. It is the only one of your Codex apps that agents get.

The creative director uses browser captures or local references. Zero checks local media paths and renders the board from `board.json`. Keep the files together. The gameplay designer and visual director hand off `spec.md` and `visual.md` to production. Zero can commission new creative or visual work later.

For a persistent `vgz` command, install or update with `npm install -g @vibedgames/zero@latest`. Run `vgz approve <slug>` to approve one deployment.

One agent, Zero, runs the studio, and the rest do the work:

- **Zero decides who works next.** It has a [playbook](./agents/orchestrator/playbook.md) with the
  order that has worked, and may skip, repeat or reorder its steps for this game. It builds nothing
  itself, and never waits for you.
- **Agents work at the same time.** Each has a thread: one goal, a Claude Code or Codex session that
  it resumes, and its own Git worktree. It may start subagents. `--threads` sets how many run at once
  (4 by default). Until the first engineer reports, no other engineer starts.
- **Code guards the game, not an agent.** Work lands one thread at a time, and only when `typecheck`
  and `build` pass on it merged with the game. A build goes live only after four critics who
  see it for the first time each gave it 8 out of 10 or more in every part, with no blockers.
- **You approve what is published.** Work goes on while a build waits for you.
- **Everything is on disk.** A game survives crashes and restarts, and goes on where it stopped.

Zero does not reimplement any game knowledge. It drives the **Vibedgames
skills** and the **`vg` CLI** through its agents.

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
the game is `untitled-…`, or its folder's name. Agents run on GPT-6.3 Astra
with ultra thinking, or the most your Codex plan has.
To use another model, open the dashboard with it: `vgz --model anthropic/claude-opus-5.6`.

`TAB`/`↑↓` move between fields, `ENTER` starts, `ESC` quits. From the command
line, `pnpm start <slug>` resumes a game and `pnpm start --dir <folder>`
adopts one directly — both skip the setup screen.

The dashboard shows run status + spend, a phase/cycle/deploy strip, the
scrollable **ACTIVITY** feed with what Zero says and what each agent is doing,
the **THREADS** (on terminals ≥ 96 cols), and who is working now with elapsed
time. Left alone, the studio just keeps going. The hotkeys steer it without
stopping it:

- **`i`** — **steer**: type a directive ("focus on mobile controls"). Zero acts
  on it at once, and every agent is told it until you change it (empty clears it)
- **`p`** — start no more turns / go on
- **`s`** — stop once the agents finish their turns · **`⇧S`** — stop at the next
  release point (a release, or a build ready for one)
- **`a`** — approve one deployment (same as `pnpm approve-game <slug>`)
- **`enter`** — resume a stopped game
- **`↑↓` / `PgUp`** — scroll the activity feed
- **`q` / Ctrl-C** — stop, then exit; press again while stopping to force quit

### Built-in quality ratchet

The studio can't run forever on the agents' word alone, so code enforces:

- **Quality gate** — an agent's work lands only after `typecheck` + `build` pass
  on it merged with the game. On red, or on a conflict, the same agent gets it
  back with the output.
- **Review** — four new critics judge each build side by side, against games people
  pay for. One plays it cold, one puts its pictures unlabelled among screenshots of
  shipped games, one measures feel and sound, and one tries to break it or win
  without looking. All four have to let it through. Zero can't overrule them, and
  they never judge the same build twice.
- **Git history** — everything that landed is a commit in the game
  (`.vgzero/` stays out of history), so a change that made things worse is a
  `git revert`.
- **Resume** — a turn that was cut off goes on in the same session, up to four
  times. Then the thread fails, and Zero decides what to do about it.
- **Rate-limit stand-down** — on a usage or rate limit, Zero reads the reset time
  from the message when there is one and starts nothing until then.
- **No nested repos** — a game inside a larger Git repository (e.g. a game dir in
  a monorepo) gets no `git init`, branches, worktrees or commits. There, only one
  thread changes the game at a time.

### Operator notifications

A build awaiting deploy approval, a rate limit and a Zero that keeps failing to
start post a notification: macOS native by default, or set `ZERO_NOTIFY` to any shell
command (it runs with `ZERO_NOTIFY_TITLE` / `ZERO_NOTIFY_MESSAGE` in the
environment — point it at ntfy, a Slack webhook, etc.).

When stdout isn't a TTY (CI, piped logs) — or with `--no-tui` — Zero
streams the same events as plain log lines instead (there it needs
a slug to resume, or something to build from up front: `--idea`, `--wishlist`,
`--context` or `--dir`).

### Deploys need your approval

By default **nothing goes live without you.** When a build passes its review,
Zero says it is ready and goes on improving the game. Approve it with `a` or
`pnpm approve-game <slug>`, and **that** build is published, even if the game has
changed since. Approve earlier, and the next build that passes is published.
Approval grants **one** deployment. Pass `--auto-deploy` on `start` to publish
every build that passes, unattended.

If you like a build that did not pass, approve twice: the second time publishes
the current build as it is. That needs at least one critic's verdict.

Deploys also require an authenticated `vg` CLI: when `vg` isn't logged in the
build waits and work goes on — run `vg login` (or set `VG_TOKEN`) any time and it
is published within five minutes.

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

The brief is written to `<dir>/.vgzero/context.md` and every agent reads it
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

A single process runs the studio. It starts Zero as a fresh headless Claude Code
or Codex session whenever an agent reports, something goes wrong, you steer, or
everything has gone quiet. Zero reads what happened, starts or messages threads,
and ends its turn. The process runs those threads, checks and lands their work,
and decides what may be published.

| Role       | Agent                     | Does                                                                     |
| ---------- | ------------------------- | ------------------------------------------------------------------------ |
| `creative` | 💡 Creative director      | Compares directions, names the game, collects the shipped games to match |
| `designer` | 🧭 Gameplay designer      | Writes the design document, milestones and proofs in `spec.md`           |
| `visual`   | 🎥 Visual director        | Specifies framing, motion, UI and asset requirements in `visual.md`      |
| `artist`   | 🎨 Artist                 | `vg generate` the art (sprites, VFX, backgrounds)                        |
| `skeptic`  | 🧐 Skeptic                | Reads the plan before it is built, and says what will keep it ordinary   |
| `sound`    | 🎧 Sound designer         | Music, effects, ambience and the mix                                     |
| `engineer` | 🛠️ Engineer               | Scaffolds the game, builds the core loop, features, feel and fixes       |
| `player`   | 🕹️ Critic: the player     | Plays it cold: the first 30 seconds, the core, the fifth run             |
| `look`     | 🖼️ Critic: the picture    | Puts its captures unlabelled among shipped games', still and moving      |
| `feel`     | 🥊 Critic: feel and sound | Times every input frame by frame, records and measures the sound         |
| `qa`       | 🔎 Critic: the breaker    | Tries to break it, and to win without looking                            |
| `shipper`  | 🚀 Shipper                | Only with your approval: `vg deploy ./dist` → `{slug}.vibedgames.com`    |

The playbook starts with a concept. An engineer builds its main action as a plain toy while the spec is
written and then the look, and a skeptic plays it and picks the plan apart. Then the same engineer builds the whole game with plain stand-ins. From there two or three threads work at a time, each on
its own files. A review comes once a full run has its real art and sound, then
fixes until it passes, and more rounds after that. There is no last step.

### Agent definitions (filesystem-first)

Each agent is defined by files on disk, not constants in code:

```
agents/
  orchestrator/AGENT.md     # what Zero itself is told
  orchestrator/playbook.md  # the order of work it starts from
  charter.md                # shared system prompt, prepended to every other agent
  creative/AGENT.md         # role prompt + frontmatter (emoji)
  visual/AGENT.md
  designer/AGENT.md
  engineer/AGENT.md
  artist/AGENT.md
  critics.md                # shared by the four critics
  player/AGENT.md
  look/AGENT.md
  feel/AGENT.md
  qa/AGENT.md
  skeptic/AGENT.md
  sound/AGENT.md
  shipper/AGENT.md
```

A role's `AGENT.md` opens with YAML-ish frontmatter and then the role prompt:

```md
---
emoji: 🛠️
---

ROLE: Game Engineer …
```

Every agent runs with the full toolbelt — the charter and role prompt steer
what each one does. To retune a role, edit its prompt; no code change needed.

### Coordination + durable memory: the shared `.vgzero/`

Agents don't talk to each other. They report to Zero, and share
`<workspace>/.vgzero/`, which every worktree links to:

- `zero.db` — SQLite: what was said, the threads, the critics' scores and one row per
  turn. Many agents write it at once
- `state.json` — the game's settings, name, spend and live URL
- `concept.md`, `board.json`, `spec.md`, `visual.md`, `playtest.md` — the design
  documents, each with one owner
- `refs/`, `review/` — screenshots of the shipped games to match, and what the critics captured
- `memory/` — what the studio learned, one Markdown file per topic or role
- `context.md` — optional operator brief / reference (from `--context`)
- `directive.md` — what you last steered, until you change it
- `slug` — the name the creative director gave the game
- `bin/vgz` — the command agents use to start threads, report scores and save memory
- `STOP`, `APPROVE` — sentinels that `pnpm stop` and `pnpm approve-game` write

Worktrees are in `~/.cache/vg/zero/worktrees/`. Zero removes one when its thread
is resolved, and keeps the branch if it holds work that never landed.

The game itself is scaffolded directly into the game directory (default
`apps/zero/.workspaces/<slug>/`, gitignored; override with `--dir`).

### Observability: replaying a run

Every turn is a row in the `turns` table (thread, role, start, end, outcome, cost
and tokens):

```bash
# total spend by role:
sqlite3 .vgzero/zero.db "SELECT role, COUNT(*), SUM(cost), SUM(tokens) FROM turns GROUP BY role"
```

## Prerequisites

1. **Node ≥ 24** — the scripts run the TypeScript sources directly. (Installed, Zero runs its native build, so it needs no particular Node.)
2. **A coding-agent CLI** logged in on your machine. OpenAI models, the
   default, run on the **Codex CLI** (`codex` on `PATH`, or `CODEX_BIN`; shells out to
   `codex exec --json` per turn). Anthropic models run on **Claude Code**
   (`claude -p`; `CLAUDE_BIN` to override). Same contract
   either way: one session per thread, streamed into the dashboard. Checked at start; a missing binary fails fast. Codex reports
   token usage but not dollars, and leaves out what its subagents used, so spend shows as tokens on Codex and dollars on Claude Code.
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
provenance attached). `.github/workflows/zero-build.yml` runs
`pnpm build:native` for each platform at the same time, on Linux runners (zig
0.16, the one scriptc 0.5's runtime packs are built with: 0.15 fails the musl
link and 0.14 the Windows one). A Mac runs the darwin-arm64 binary, then the
platform packages are published before `@vibedgames/zero`, since it names them.
`.github/workflows/zero-native.yml` builds through the same workflow on a pull
request that touches Zero, so a release meets no surprise. To publish a
version:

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

| Flag                | Default                | Meaning                                                                                                                                                                                                                                                                         |
| ------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--idea`            | —                      | Seed idea. Optional with `--wishlist`, `--context`, or when `--dir` has a project.                                                                                                                                                                                              |
| `--wishlist`        | —                      | Steam wishlist link, in place of `--idea`. One random game from it is the inspiration.                                                                                                                                                                                          |
| `--context`         | —                      | Extra brief: literal text, a file (read inline), or a directory (referenced).                                                                                                                                                                                                   |
| `--model`           | `openai/gpt-6.3-astra` | Model for every agent, by its [AI Gateway name](https://vercel.com/ai-gateway/models): `openai/gpt-6.3-astra`, `anthropic/claude-opus-5.6`. OpenAI models run on Codex, Anthropic models on Claude Code.                                                                        |
| `--codex-roles`     | —                      | Comma-separated roles routed to codex even when `--model` is an Anthropic one (e.g. `engineer`) — bulk build work on a cheaper runner, judgment roles stay on claude.                                                                                                           |
| `--effort`          | `ultra`                | How hard agents on Codex think: `low`, `medium`, `high`, `xhigh`, `max` or `ultra`. Without that level on your plan or model, the highest below it. Zero itself uses `max` in place of `ultra`, because it hands out work through threads. Lower is faster and uses less quota. |
| `--codex-model`     | `openai/gpt-6.3-astra` | Model for `--codex-roles` turns.                                                                                                                                                                                                                                                |
| `--max-cycles`      | `0` (forever)          | Stop after N agent turns (lifetime count, persisted).                                                                                                                                                                                                                           |
| `--threads`         | `4`                    | How many agents work at once.                                                                                                                                                                                                                                                   |
| `--max-turns`       | `40`                   | Per-session agentic turn ceiling, on Claude Code only: Codex has none, so it is refused there. `--session-timeout` bounds both.                                                                                                                                                 |
| `--idle-timeout`    | `45`                   | Kill an agent that emits no output for this many minutes (0 disables).                                                                                                                                                                                                          |
| `--session-timeout` | `120`                  | Absolute cap on a single session, in minutes (0 disables).                                                                                                                                                                                                                      |
| `--auto-deploy`     | off                    | Deploy automatically. Default OFF — deploys wait for `pnpm approve-game <slug>`.                                                                                                                                                                                                |
| `--skip-ship`       | off                    | Never prepare a release at all (use while testing).                                                                                                                                                                                                                             |
| `--dir`             | `~/vibedgames/<slug>`  | Project directory. In this checkout the default is `apps/zero/.workspaces/<slug>`.                                                                                                                                                                                              |
| `--guarded`         | off                    | Do **not** auto-approve tools — for debugging only; breaks autonomy.                                                                                                                                                                                                            |
| `--no-tui`          | off                    | Plain streamed logs instead of the interactive dashboard (automatic when not a TTY).                                                                                                                                                                                            |

Re-running `pnpm start <slug>` **resumes** where the game stopped.

### Other commands

```bash
pnpm approve-game <slug>   # grant one deployment; twice publishes the current build as it is
pnpm status  <slug>   # show threads / shipped / live URL / pending approval (--json for machine output)
pnpm stop    <slug>   # graceful stop: agents finish their turns, then Zero says where the game stands
```

## ⚠️ Safety & cost

For unattended autonomy Zero runs each agent with
`--dangerously-skip-permissions` (disable with `--guarded`, but then it will
block waiting for approvals and is no longer autonomous). That means agents
run shell/file tools and **`vg generate` (costs money)** without asking.

- **Agents can't reach your own connections.** Zero starts Codex without your apps, plugins, MCP
  servers, computer use and memories, apart from OpenAI's own video tool, and Claude Code without your MCP servers and connectors. Your
  settings don't change.
- **Deploys are gated by default** — nothing publishes to production until you
  run `pnpm approve-game <slug>`. Only `--auto-deploy` lets Zero publish on
  its own (it writes to production R2 and serves a live game).
- Several agents at once spend faster than one. `--threads 1` runs them one at a time.
- Use `--max-cycles` while you're trying it out; `--skip-ship` if you never want
  it to even prepare a release.
- Watch the streamed output; stop anytime with `Ctrl-C` or `pnpm stop <slug>`.
- `status --json` is machine-readable for monitoring; `.vgzero/zero.db` has every
  turn.
- Approximate spend is tracked in `state.json` (`totalCostUsd`).

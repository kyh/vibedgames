# Changelog

## Unreleased

- feat: `--orchestrator` runs a game as one conversation. Zero decides which agent works next, up to three work at the same time in their own Git worktrees, and you can write to Zero or to any of them while they work. Without the flag, nothing changes
- feat: `vgz tell <slug> "…"` writes to a game's orchestrator from another terminal

## 0.4.0 — 2026-12-30

- **Breaking:** Vibedgames Factory is now Vibedgames Zero, the zero-prompt game maker. The package is `@vibedgames/zero`, not `@vibedgames/factory`, and the command is `vgz`, not `vgf`
- **Breaking:** a game's working folder is `.vgzero/`, not `.vgfactory/`. A game started before the rename has its folder moved the next time you run a command on it
- **Breaking:** set `ZERO_NOTIFY`, not `FACTORY_NOTIFY`; your command gets `ZERO_NOTIFY_TITLE` and `ZERO_NOTIFY_MESSAGE`

## 0.3.1 — 2026-12-26

- fix: a build that failed its playtest is no longer offered for release, or published by `--auto-deploy`. The playtester records a verdict, and your own approval overrides it
- fix: `vgf --version` prints the version instead of starting a game

## 0.3.0 — 2026-12-25

- feat: start a game from a Steam wishlist link, on the setup screen or with `--wishlist`. One random game from it is the inspiration, and its screenshots and full trailers, with sound, are shared by every factory on the computer
- the creative director names a new game. The setup screen has no SLUG field, and a name that is already live or in use is refused
- **Breaking:** the command is `vgf`, not `vg-factory`
- **Breaking:** `--model` takes AI Gateway names, such as `openai/gpt-6.3-astra`. The provider picks the CLI, so `--runner` is gone
- **Breaking:** agents run on `openai/gpt-6.3-astra` through Codex by default. The setup screen has no MODEL field, and `vgf --model <name>` opens it for another model
- the Vibedgames skills are installed or updated in the game's `.vgfactory/` folder at each start, by `vg init --skills`. Each role reads its own before it works, and the factory says so when one was not opened
- spend on Codex shows as tokens, and `--max-turns` is refused there, since Codex has no such limit

## 0.2.1 — 2026-12-24

- fix: approving a build that is ready for its first release publishes that build. The next turn could change it first
- fix: an approval waits for a Vibedgames login instead of being used up without one
- a blank `CLAUDE_BIN`, `CODEX_BIN` or `FACTORY_NOTIFY` counts as unset

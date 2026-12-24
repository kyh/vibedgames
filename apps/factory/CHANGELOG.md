# Changelog

## Unreleased

- feat: start a game from a Steam wishlist link, on the setup screen or with `--wishlist`. One random game from it is the inspiration, and its screenshots and clips are shared by every factory on the computer
- the creative director names a new game. The setup screen has no SLUG field, and a name that is already live or in use is refused
- **Breaking:** the command is `vgf`, not `vg-factory`
- **Breaking:** `--model` takes AI Gateway names, such as `openai/gpt-6.3-astra`. The provider picks the CLI, so `--runner` is gone
- agents run on the latest Opus by default. The setup screen has no MODEL field, and `vgf --model <name>` opens it for another model

## 0.2.1 — 2026-12-24

- fix: approving a build that is ready for its first release publishes that build. The next turn could change it first
- fix: an approval waits for a Vibedgames login instead of being used up without one
- a blank `CLAUDE_BIN`, `CODEX_BIN` or `FACTORY_NOTIFY` counts as unset

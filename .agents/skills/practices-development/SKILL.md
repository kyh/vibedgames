---
name: practices-development
description: How this repo expects work to be done and proved (which tooling lives with the developer, which lives in the repo, and what counts as proof a change works). Use before verifying a change end to end, writing a PR's evidence, or adding agent tooling to the repo.
---

# Development practices

How this repo does it, and where each choice is documented. This file is a pointer: install steps, flags and usage live at the linked source, which stays current. Read them there; don't copy them here.

- **Read the linked page before you build.** The link is the source of truth, not the row. If upstream has moved on, follow upstream and update the row.
- **Change the row with the code.** Adopting, dropping or changing a convention changes its row in the same commit.
- **No row without a link.** Where upstream is silent, the row points at the file the choice rests on.

## The repo's tooling and the developer's

| Practice                                                                                                                                                                                                                                                                     | Where                                                           | Upstream                                                      |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------- |
| The repo commits only what every contributor needs: the `practices-*` skills, the game skills it ships to end users, its own scripts and agent settings. Workflow skills are each developer's choice: install them at user level, never into `.agents/skills/` or `skills/`. | `.agents/skills/`, `skills/`, `.claude/skills/` (links to both) | [skills CLI](https://github.com/vercel-labs/skills)           |
| Recommended: Matt Pocock's engineering skills, for planning, TDD, debugging and review. Install per its README, at user level.                                                                                                                                               | user level                                                      | [mattpocock/skills](https://github.com/mattpocock/skills)     |
| Explore the running app or a game by hand with `vg playtest`, which passes through to agent-browser and installs it on first use; any browser agent works. Exploring finds a problem; a `pnpm prove` flow proves the fix.                                                    | `apps/cli/src/commands/playtest.ts`                             | [agent-browser](https://github.com/vercel-labs/agent-browser) |

## What counts as proof

Each check answers a different question; a PR passes the ones its change reaches. What each one runs is in its script, not here.

| Practice                                                                                                                                                                                                                                                                           | Where                                                                    | Upstream                                                                                      |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| `pnpm verify` passes before every push: the static CI gate.                                                                                                                                                                                                                        | `package.json` `verify`, `.github/workflows/ci.yml`                      | [Turborepo: running tasks](https://turborepo.dev/docs/crafting-your-repository/running-tasks) |
| `pnpm smoke` passes against a running `pnpm dev:web`: the runtime CI gate, over HTTP with no browser.                                                                                                                                                                              | `scripts/smoke.ts`, `.github/workflows/ci.yml`                           | [Node.js: fetch](https://nodejs.org/api/globals.html#fetch)                                   |
| A change a user can see on the web app is proved with `pnpm prove <flow>`, and the PR cites `.evidence/<flow>/`. No flow covers it: add one. It is evidence, not a gate, so CI does not run it.                                                                                    | `scripts/prove/`                                                         | [Playwright Library](https://playwright.dev/docs/library)                                     |
| A flow proves itself on this machine alone: prove refuses any target but loopback, its browser reaches only the app it drives (never a hosted game or a live party room), and what a flow makes is undone even when the flow or another undo fails.                                | `scripts/prove/browser.ts`, `scripts/prove/cleanup.ts`                   | [Playwright: mock APIs](https://playwright.dev/docs/network)                                  |
| A game is proved by its own `test` script and `vg check` / `vg playtest`; prove's `tetris` flow holds only that a bundled game boots and plays from its dev server. The party, games and media Workers have no flow: their tests are the gate, and the PR says what went undriven. | `games/*/package.json`, `skills/playtest`, `AGENTS.md` (Platform matrix) | [agent-browser](https://github.com/vercel-labs/agent-browser)                                 |

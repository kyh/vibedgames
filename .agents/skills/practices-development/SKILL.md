---
name: practices-development
description: How this repo expects work to be done and proved (which tooling lives with the developer, which lives in the repo, and what counts as proof a change works). Use before signing in or calling the API headlessly, verifying a change end to end, writing a PR's evidence, or adding agent tooling to the repo.
---

# Development practices

How this repo does it, and where each choice is documented. This file is a pointer: install steps, flags and usage live at the linked source, which stays current. Read them there; don't copy them here.

- **Read the linked page before you build.** The link is the source of truth, not the row. If upstream has moved on, follow upstream and update the row.
- **Change the row with the code.** Adopting, dropping or changing a convention changes its row in the same commit.
- **No row without a link.** Where upstream is silent, the row points at the file the choice rests on.

[`references/driving-the-app.md`](references/driving-the-app.md) has the commands: signing in headlessly (CLI, oRPC, REST, MCP, a cookie), what smoke covers, the e2e flows, `vg playtest` on the web app, and the walks that cover every mutation. Read it before driving the web app or its API.

## The repo's tooling and the developer's

| Practice                                                                                                                                                                                                                                                                     | Where                                                           | Upstream                                                      |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------- |
| The repo commits only what every contributor needs: the `practices-*` skills, the game skills it ships to end users, its own scripts and agent settings. Workflow skills are each developer's choice: install them at user level, never into `.agents/skills/` or `skills/`. | `.agents/skills/`, `skills/`, `.claude/skills/` (links to both) | [skills CLI](https://github.com/vercel-labs/skills)           |
| Recommended: Matt Pocock's engineering skills, for planning, TDD, debugging and review. Install per its README, at user level.                                                                                                                                               | user level                                                      | [mattpocock/skills](https://github.com/mattpocock/skills)     |
| The browser agent for exploring by hand is the product's own: `vg playtest`, a passthrough to agent-browser that installs it. Exploring finds a problem; a `pnpm e2e` flow tests a web app fix.                                                                              | `apps/cli/src/commands/playtest.ts`                             | [agent-browser](https://github.com/vercel-labs/agent-browser) |

## What counts as proof

There are three kinds of test, the same in every kyh repo:

- **Unit** (`pnpm test`, part of `pnpm verify`): plain `node --test` on the code itself, with no app running. CI runs it.
- **Smoke** (`pnpm smoke`): a plain Node script that calls the running app over HTTP, with no browser. CI runs it.
- **End-to-end** (`pnpm e2e`): Playwright drives the running app in a browser and saves screenshots. It is run by hand, never in CI.

Each answers a different question; a PR passes the ones its change reaches.

| Practice                                                                                                                                                                                                                         | Where                                               | Upstream                                                                                      |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `pnpm verify` passes before every push: the static CI gate.                                                                                                                                                                      | `package.json` `verify`, `.github/workflows/ci.yml` | [Turborepo: running tasks](https://turborepo.com/docs/crafting-your-repository/running-tasks) |
| `pnpm smoke` passes against a running dev Worker: the runtime CI gate, over HTTP with no browser.                                                                                                                                | `scripts/smoke.ts`, `.github/workflows/ci.yml`      | [Node.js: fetch](https://nodejs.org/api/globals.html#fetch)                                   |
| A web app change a user can see is tested end to end with `pnpm e2e <flow>`, and the PR quotes what it saw. No flow covers it: add one. It runs locally, not in CI.                                                              | `scripts/e2e/`                                      | [Playwright Library](https://playwright.dev/docs/library)                                     |
| A game is proved with `vg playtest`, never a `pnpm e2e` flow. The CLI is run against `pnpm dev:web`. The surfaces "Platforms" in `AGENTS.md` marks partly get their tests and `pnpm build`, and the PR says what went unchecked. | `skills/playtest/SKILL.md`, `AGENTS.md` (Platforms) | [Playwright Library](https://playwright.dev/docs/library)                                     |

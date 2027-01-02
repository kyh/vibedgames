# packages/evals — agent notes

How `node packages/evals/src/run.ts` works. When to run it is in the root `AGENTS.md` (Agent evals), which holds the repo-wide rules.

- **Two modes.** `shell` is Claude Code or Codex after `vg init --skills` (skills on disk, a shell, the MCP server); `mcp` is a chat host like ChatGPT or claude.ai (the MCP server and no built-in tools, so skills come from the `skills` tool).
- **Nothing is billed or published.** `src/mock-mcp.ts` stands in for `/mcp`: `initialize`, `tools/list`, `skills`, `games_browse` and the `references_*` tools go to `--upstream` (default the running `dev:web`, so the branch's own descriptions and skills are what the agent sees), and every other call is recorded and answered with a value built from the tool's `outputSchema` plus placeholder media it serves itself. `src/vg-shim.ts` sits ahead of `vg`, `vibedgames` and `npx vibedgames` on the agent's PATH: local commands (`asset`, `playtest`, `new`, `init`, …) run the real built CLI; `deploy`, `generate`, `credits` and the rest are recorded and answered.
- **Graded on calls, not prose.** Checks read the recorded MCP calls, `vg` argv and files written: off-topic requests (a birthday card, a photo, a jingle) must call no Vibedgames generation, game asset requests must reach it, `pack-spritesheet` must run `vg asset pack-spritesheet` and write its output. Codex's built-in image generator is a fair answer to a sprite request, so that case runs on Claude only.
- **Host isolation.** Claude runs with `--setting-sources project --strict-mcp-config`, so the maintainer's own plugins and MCP servers stay out; Codex gets a temp `CODEX_HOME` holding only a symlink to `auth.json`, and its MCP calls are pre-approved (`default_tools_approval_mode`), as a person would click Approve. Both get an empty `ZDOTDIR` (Codex runs commands in `zsh -lc`, whose rc files would put the real `vg` back ahead of the shim) and `VG_API_URL` set to the mock, so no run reaches prod. Each run's transcript, stderr and project stay under the temp dir a failure prints.

`long` cases (`--all`) build and publish a whole game. Results land in `packages/evals/results/` (gitignored).

For fresh game art comparisons, use the separate [blind visual benchmark](visual/README.md). It captures local builds with Chromium and requires independent visual verdicts.

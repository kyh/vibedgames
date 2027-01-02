# apps/zero — agent notes

Read with the root `AGENTS.md`, which holds the repo-wide rules.

- **The TUI is plain TypeScript, and what ships is a native build.** Zero's TUI is plain TypeScript on [tui](https://github.com/vercel-labs/tui), so its scripts run `src/index.ts` on `node`; what it publishes is a [scriptc](https://scriptc.dev) native build per platform (`pnpm -F @vibedgames/zero build:native`, cross-compiled with zig, checked on every PR by `zero-native.yml`) behind a launcher that falls back to an esbuild bundle (`build:npm`). scriptc compiles no default import, no `Intl` on most targets and no package that patches builtins, so Zero keeps to that subset (its README, Building the package).
- **A renamed `vg` command or skill changes `src/` and `agents/` too**: `vgz` runs `vg` and the skills, not the API.

# apps/cli — agent notes

How `vg` is bundled, how `vg distribute` packages a build, how a playtest decides, and how to run the local CLI or reach prod with it. Read with the root `AGENTS.md`, which holds the repo-wide rules.

- **`vg` publishes as one esbuild bundle with no dependencies.** `apps/cli/scripts/build.ts` inlines every dependency (their licences go to `dist/THIRD_PARTY_NOTICES.txt`) and splits each command into a chunk loaded when it runs, so a cold `npx vibedgames` is one small download that no transitive package can print a deprecation warning into. A runtime dependency of the CLI goes in `devDependencies`. Source (`src/lib/`) and chunks (`dist/`) sit at different depths, so a file the package ships is found from `PACKAGE_ROOT` (`src/lib/package-root.ts`), never spelled as `../..`. Every request carries `x-vg-cli: <version>` (`@repo/contract/cli`). Builds before it (≤0.6.3, oRPC 2.0.0-beta.31) refuse an error body without oRPC's old `inferable` field, so `apps/web`'s RPC handler adds it back for Node requests without the header; delete that once those installs are gone.
- **`vg distribute` packages a build for everywhere that is not Vibedgames, and never uploads.** It has one subcommand per platform, named for it (`vg distribute itch|newgrounds|crazygames|poki|gamedistribution|youtube|web|ios|android`), each generated from the `PORTALS` table or a native shell. A portal's command audits a build against that portal's published limits (`apps/cli/src/lib/distribute/portals.ts`: a limit is listed only when the portal documents it) and against what every portal does to a game — unpacks it under a folder, frames it cross-origin — then writes a reproducible zip. `ios` / `android` generate Swift WKWebView and Kotlin WebView projects from `apps/cli/assets/native/` and bundle the build locally. The `.vg-native` marker protects pre-existing projects. The `distribute` block of `vibedgames.json` is the shell's only source of truth: every run rewrites identity, version, orientation, permissions and icons from it (text transforms in `ios-shell.ts` / `android-shell.ts`, each idempotent), so a shell is never edited to match. It is all local, so it is no MCP tool and needs no login. Submission stays with the person: each store ends at an account only they own, and Apple rejects apps submitted on an owner's behalf (4.2.6). In this repo `games/*/{ios,android,distribute}` are gitignored as regenerable. `--preview` then serves the zip the way its portal does (unpacked under a folder, framed from another origin, under the portal's CSP) and, for YouTube Playables, swaps YouTube's SDK script for a recording stand-in (`ytgame-stub.ts`), because YouTube's own test suite only runs releases already uploaded through an invite-only portal. The packager, not the game, adds a portal SDK's script tag, so no youtube.com script ever loads on Vibedgames; in-repo games reach `ytgame` through `@repo/embed`'s `playables.ts`, which is inert outside Playables and makes `isOfflineRequested()` true inside it.
- **Playtest decisions go through TypeSafe Jev (internal only).** `vg playtest run` lets a model play a game. The loop runs _inside the game's page_ (`apps/cli/src/lib/playtest/agent.ts`, injected as source): several times a second it reads `__GAME_DIAGNOSTICS__`, POSTs to `/api/playtest/decide` and holds the answer as real input, with an optional per-frame `reflex` from the game's `window.__GAME_PLAYTEST__` manifest for fast games. Every decision also asks a `score` question — the model's own 0–1 read of progress towards the goal — which the report carries as `decisions.progress`; it is advisory, never a gate. That endpoint is cross-origin and cookie-blind by design — the page is untrusted user code — and honours only a 15-minute HMAC token minted by `playtest.session` for that run (`packages/service/src/playtest/session-token.ts`, signed with `BETTER_AUTH_SECRET`). The server holds `TYPESAFE_API_KEY` and forwards exactly one System One request shape — state plus typed questions — so neither the token nor the key can be used for anything else. Not metered: a run costs a fraction of a cent, and the per-call caps (64 KB state, 32 questions) bound it. `games/pong` is the reference manifest, reflex included. **The globals are the contract; `@vibedgames/playtest` (`packages/playtest`) only types and publishes them** — a game may set them by hand, and the CLI never depends on the package.
- **Our own tools, never `vg`**: `vg` is for people building games, so what only this repo's developers or admins need is a script. `node scripts/net-check.ts <url>` measures the lag and jitter two players see in one of our games. `node scripts/add-cover.ts <slug> <video>`, `node scripts/add-reference.ts <path...>` and `node scripts/publish-reference.ts [--private] [<id...>]` fill the site's own shelves. All are in the root `scripts/`, which npm never gets. The server checks the admin role either way. The last three sign in as `vg` does: with an admin's `vg login`, or an admin's API key in `VG_TOKEN`. In a cloud session that key is a network secret for `www.vibedgames.com` and `VG_TOKEN` is any placeholder.

## Dogfooding: build games in `games/` with the local CLI and skills

`node scripts/dogfood.ts` builds + npm-links the local `vg` CLI, then runs `node scripts/skills-sync.ts`, which syncs `.claude/skills/` to match `skills/*` (creates new relative symlinks, removes stale ones) and checks cross-skill references. Symlinks are committed, so a fresh clone gets working skills automatically — only the `npm link` step is per-machine. `node scripts/dogfood-reset.ts` undoes the link.

Run `node scripts/skills-sync.ts` after adding, removing or editing a skill: it holds each one to "The pattern" in `skills/README.md`, and CI runs it too. Then commit the symlink change in `.claude/skills/`.

### Using a skill outside this repo

Skills carry no scripts; the commands they run are `vg asset <tool>` and `vg playtest <test>`, so a skill works wherever `vg` is installed (`npm link` it from `apps/cli` to try local changes). To use one skill globally on this machine, link it:

```bash
ln -s "$PWD/skills/<name>" ~/.claude/skills/<name>
```

Do **not** bulk-link them: `~/.claude/skills/` is the global namespace shared with `~/.agents/skills`, and a link shadows any same-named skill already there. The `vg asset` Python tools run on Pyodide bundled into the CLI (uv on PATH is a faster path), and `vg asset render-model` falls back to the hosted `render-model` recipe.

## The CLI in a cloud session

A cloud session starts without `vg` on PATH. For end-to-end CLI testing (`vg deploy`/`generate`/`whoami`) run `node scripts/dogfood.ts`. To reach the backend you also need:

- **Auth:** `VG_TOKEN` set as an environment secret (an API key from Settings: `vg login` needs a person at a browser, and its access token lasts an hour). `VG_API_URL` defaults to prod; override for local/staging. `vg playtest run` needs only these — the decision model's key lives on the server.
- **Network:** egress allowed to `registry.npmjs.org` and the target API host.

### A real `VG_TOKEN`, for a session with no browser

`dev-local-session-token-0000000000` is the seeded local token. Against **prod** — a cloud session, or CI
— `VG_TOKEN` has to be a real one, and `vg login` cannot produce it unattended: it
prints a code and waits for someone to approve it in a browser, and the access
token it saves lasts an hour (the CLI refreshes it, a copied one does not). Create
an API key instead, in Settings → API keys on vibedgames.com (a `vg_…` string),
and set that as the environment secret. `VG_TOKEN` alone is sufficient — it is read
before the saved config, so a session with no `~/.config/vg` authenticates from it:

```sh
VG_TOKEN=… vg whoami        # names the account the token belongs to
VG_TOKEN=… vg credits       # and it can see the balance
```

It is a live credential against a real balance, so keep it out of the repo and out
of a public repo's Actions secrets unless a workflow actually needs it — none
currently does.

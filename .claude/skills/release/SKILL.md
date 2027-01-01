---
name: release
description: 'Ship Vibedgames to any of its release channels, picked per run: the npm packages (`vibedgames` CLI, `@vibedgames/multiplayer`, `@vibedgames/gamepad`, `@vibedgames/playtest`, `@vibedgames/animation-lab`, `@vibedgames/zero`; CI publishes them on a tag), the OpenAI plugin zip (ChatGPT/Codex directory), the Claude directory connector, and the MCP Registry entry. Detects which channels changed since their last release and asks which to ship. Use when the user wants to release, publish, resubmit or ship a new version. Args optional: targets and bump, e.g. "release cli minor", "release openai", "release claude", "release npm patch", "release all".'
allowed-tools: Bash(*), Read, Edit, Write, AskUserQuestion
---

# Release

Ship one or more release channels. Each channel has its own version, change paths and tag, so they release independently.

## Targets

| Target          | What ships                                                 | Version lives in                            | Change paths                                                                                                             | Tag prefix                   |
| --------------- | ---------------------------------------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ---------------------------- |
| `cli`           | `vibedgames` on npm                                        | `apps/cli/package.json`                     | `apps/cli`                                                                                                               | `vibedgames@`                |
| `multiplayer`   | `@vibedgames/multiplayer` on npm                           | `packages/multiplayer/package.json`         | `packages/multiplayer`                                                                                                   | `@vibedgames/multiplayer@`   |
| `gamepad`       | `@vibedgames/gamepad` on npm                               | `packages/gamepad/package.json`             | `packages/gamepad`                                                                                                       | `@vibedgames/gamepad@`       |
| `animation-lab` | `@vibedgames/animation-lab` on npm                         | `packages/animation-lab/package.json`       | `packages/animation-lab`                                                                                                 | `@vibedgames/animation-lab@` |
| `playtest`      | `@vibedgames/playtest` on npm                              | `packages/playtest/package.json`            | `packages/playtest`                                                                                                      | `@vibedgames/playtest@`      |
| `zero`          | `@vibedgames/zero` + five platform packages on npm         | `apps/zero/package.json`                    | `apps/zero`                                                                                                              | `@vibedgames/zero@`          |
| `openai`        | zip for the ChatGPT/Codex plugin directory (manual upload) | `apps/openai-plugin/plugin.json` `version`  | `apps/openai-plugin`, `skills`                                                                                           | `openai-plugin@`             |
| `claude`        | Claude directory connector listing (manual form)           | none: `/mcp/claude` deploys with every push | `apps/web/src/lib/mcp*.ts`, `apps/web/src/content/claude-skill-edits.ts`, `apps/web/src/routes/*mcp.claude.ts`, `skills` | `claude-connector@<date>`    |
| `registry`      | MCP Registry entry (`mcp-publisher publish`)               | `server.json` `version`                     | `server.json`                                                                                                            | `mcp-registry@`              |

Aliases: `npm` = cli + multiplayer + gamepad + playtest + animation-lab + zero; `directories` = openai + claude; `all` = every target.

- Current branch: !`git rev-parse --abbrev-ref HEAD`
- Working tree: !`git status --short`

## Choosing what ships

1. Parse targets, bump (`patch` default) and `--force` from the message.
2. For every target (named or not), find its last tag and its changes:
   ```
   LAST=$(git tag --list '<tag-prefix>*' --sort=-v:refname | head -1)
   git log --oneline ${LAST:+$LAST..}HEAD -- <change-paths>
   ```
   No tag yet: treat the last 20 commits on those paths as the changes.
3. If the user named targets, release those (dropping unchanged ones unless `--force`, with a note). If they named none, ask with `AskUserQuestion` (multiSelect): one option per changed target, labelled with its commit count since its last tag, changed ones pre-recommended. Never guess.
4. Run each chosen target's section below. npm targets go first (they can fail on the registry); the directory targets end with the person uploading, so finish everything automatable before handing them the checklist.

Start every run with `pnpm verify` on a clean tree. A red gate stops the release.

## npm targets: process

CI publishes; this section prepares the release and pushes its tags. `.github/workflows/publish.yml` runs on a tag `<npm name>@<version>`: it checks the tag names a commit on main whose `package.json` carries that version, builds, and publishes over npm trusted publishing (no token, provenance attached). `@vibedgames/zero` compiles its five platforms at the same time on Linux runners (`zero-build.yml`), runs its darwin-arm64 binary on a Mac, then publishes the five `@vibedgames/zero-*` packages before itself. A version already on npm is skipped, so a failed run can be re-run.

### 1. Preflight

Run in parallel:

- `git status --porcelain` — if dirty in unrelated files, surface and ask whether to proceed.
- `git fetch origin main && git status -sb` — must be on `main`, level with `origin/main`. CI refuses a tag on a commit that is not on main.
- `npm view <pkg> version` for each candidate (`vibedgames`, `@vibedgames/multiplayer`, `@vibedgames/gamepad`, `@vibedgames/playtest`, `@vibedgames/animation-lab`, `@vibedgames/zero`) — current published.
- The release set is what "Choosing what ships" picked: a single changed package (e.g. only `@vibedgames/gamepad`) still ships. Stop only if _every_ candidate dropped (nothing to release).

### 2. Bump

Edit `version` in each remaining target's `package.json`. Keep semver. If the published `latest` is ahead of the local file (out-of-band publish), use the published version as the floor and bump from there. A prerelease version (`0.4.0-beta.1`) publishes under the `next` dist-tag.

### 3. Changelog

For each remaining target, prepend a new entry to `<pkg-path>/CHANGELOG.md` (create the file if missing). Source the bullets from `git log --pretty='- %s' ${LAST:+$LAST..}HEAD -- <pkg-path>`, dropping merge commits and the previous bump commits. Format:

```markdown
# Changelog

## <new-version> — <YYYY-MM-DD>

- <commit subject>
- <commit subject>
```

Keep bullets terse — sacrifice grammar for concision. Drop noise like "fix typo" or pure dependency bumps unless they're the whole release. If unsure, show the proposed entry to the user before writing.

### 4. Build check

`pnpm install`, then `pnpm turbo run build --filter=<pkg-name>` for each target (for `zero`, `pnpm -F @vibedgames/zero build:npm`; `zero-native.yml` already proved the native build on the PR), so a broken build stops here. CI builds again from the tag; nothing local ships.

### 5. Commit, push, tag

Single commit covering all bumps + changelogs, pushed to main, then one annotated tag per package. Chain with `&&` so a failed commit or push is never followed by a tag:

```
git add <pkg-path>/package.json <pkg-path>/CHANGELOG.md &&
git commit -m 'release: <pkg>@<version>[, <pkg>@<version>]' &&
git push origin main &&
git tag -a '<pkg-name>@<version>' -m '<pkg-name>@<version>'
```

For `@vibedgames/multiplayer` this means a tag literally named `@vibedgames/multiplayer@0.0.3` — git accepts `@` in tag names. Push **one tag per `git push`**: GitHub starts no run when more than three tags arrive in one push.

```
git push origin '<pkg-name>@<version>'
```

The push to main deploys whatever it touches (Workers through Cloudflare Workers Builds, games through `deploy-games.yml`) — fine, since releases are intentional shipping events. Mention it in the report.

### 6. Watch and verify

`gh run list --workflow publish.yml --limit 5`, then `gh run watch <id> --exit-status` for each tag's run. Once green, `npm view <pkg> dist-tags` must show the new version (for `zero`, also `npm view @vibedgames/zero-darwin-arm64@<version> version`, which a prerelease under `next` also answers). Registry can lag a few seconds; retry once after `sleep 5` before flagging.

A red run publishes nothing past its failure, but a native package's run may already have published some platform packages before it. If the cause is in CI or on npm (a missing trusted publisher), fix it and `gh run rerun <id>`; already-published packages are skipped, and the rerun builds from the same commit. If the cause is in the release commit, check `npm view <each package of that release>@<version> version` first: only if every one fails with `npm error code E404` and the failed run's log (`gh run view <id> --log`) shows no `npm publish` that succeeded may you delete the tag (`git push origin :refs/tags/<tag> && git tag -d <tag>`), fix on main, and tag the same version again. If any answers, that version is spent, since a retag would skip it and ship a mix of two commits' builds: fix on main and cut the next patch. Any other failure (a timeout, a 5xx) settles nothing: try again later.

A package npm has never seen can't be published by CI: a trusted publisher can only be set on a package that exists. The owner publishes a placeholder `0.0.0` of each new name by hand, runs the `npm trust` command below for each, and the first tag follows within two days, before the unused trust expires. `@vibedgames/zero` is six names.

`npm error code ENEEDAUTH` at Publish means the package's trusted publisher is missing or expired (a trust config no publish has used expires). Only the owner can re-create it, with 2FA: hand them `npx -y npm@latest trust github <name> --repo kyh/vibedgames --file publish.yml --allow-publish -y`, then `gh run rerun <id>`.

### npm rules

- Only CI publishes. Never `npm publish` from a machine: the packages trust `publish.yml` alone, and a local publish carries no provenance.
- A tag whose run published is final: never move or delete it. If the release was wrong, cut the next patch.
- Never `--force` push or amend prior release commits.
- Skipping is the default for packages with no path-scoped commits since their last tag. Pass `--force` to override.
- Bootstrap: if no prior tag exists for a package, treat all of its history as "the changes" — but cap the changelog bullets at the last 20 commits to keep it readable.

## `openai`: ChatGPT / Codex plugin directory

The directory takes a zip of `apps/openai-plugin/` (manifest + assets) with every skill in `skills/`. No API: the person uploads it.

A change to the MCP tools alone needs no zip: once it is deployed, the person opens the plugin's MCP server in the dashboard and selects **Rescan**, or OpenAI's daily scan picks it up ([managing tool updates](https://developers.openai.com/plugins/deploy/submission#manage-mcp-tool-updates)). A new tool stays unavailable until approved. When skills name new or renamed tools, deploy those tools before the zip is published.

1. Bump `version` in `apps/openai-plugin/plugin.json` (minor for new or removed skills, patch for edits). The directory refuses a version it already has. The floor is the dashboard's published version (platform.openai.com → Plugins), not the local file: it has run ahead of the repo before.
2. Rewrite `extensions["com.openai"].publication.release_notes`: one or two sentences, from `git log` on `skills` and `apps/openai-plugin` since the last `openai-plugin@` tag. Plain product language; no "fal" (see AGENTS.md: end-user surfaces never name it).
3. Check `review.test_cases` still name live tools: every `tools_triggered` must appear in `apps/web/src/lib/mcp-tools.ts`. A renamed tool fails review.
4. `pnpm plugin:openai` → `vibedgames-<version>.zip` at the repo root (gitignored). Confirm `unzip -l` shows `plugin.json` at the root and `skills/*/SKILL.md`, and nothing but Markdown, text, JSON, YAML and raster images (the directory rejects scripts).
5. Commit the manifest (`release: openai-plugin@<version>`), tag `openai-plugin@<version>`, push.
6. Hand off: platform.openai.com → Plugins → vibedgames → **Create draft from ZIP**, then wait for the draft's checks. **Submit for review** asks for six statements (terms, law, no money transfers, content rights, under-18 suitable, not aimed at under-13s) and an optional reviewer note: say what changed, that `/mcp` never sells or redeems credit, which tools need sign-in, and that a reviewer login is available. If a review is open, that login is `REVIEWER_EMAIL`/`REVIEWER_CODE` (production secrets); unset both once it closes.
7. An approved version sits at **Ready to publish** until someone clicks **Publish <version>** and confirms; until then the previous version stays live. Publishing is public: confirm with the person first.

## `claude`: Claude directory connector

Vibedgames is listed as an MCP connector (`https://www.vibedgames.com/mcp/claude`), not a plugin: the plugin was refused under directory policy 4B (AI media generation), so that address serves no tool that makes media with a model (`apps/web/src/lib/mcp-claude.ts`). It and its skills ship with every push to main, so there is nothing to build: a resubmission is the listing form.

1. Confirm production serves what the listing claims: `curl -s https://www.vibedgames.com/mcp/claude -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'` and list the tool names. `generate_upload` is the only `generate_*` there.
2. Diff that list against the last `claude-connector@` tag's notes (`git tag -n99 <tag>`): new, renamed and removed tools are what the form's description and the reviewer need to hear.
3. Draft the form fields into the session scratchpad (never the repo): description, tools changed, auth ("required when the server asks", OAuth with dynamic client registration), and that the connector generates no media.
4. Tag `claude-connector@<YYYY-MM-DD>` with the tool list as the annotation (`git tag -a … -F <file>`), push the tag.
5. Hand off: update the listing at claude.ai/directory/manage and resubmit.

## `registry`: MCP Registry

`server.json` is the registry entry for `/mcp` (`com.vibedgames/platform`), DNS-verified by a `v=MCPv1; k=ed25519; p=…` TXT record on `vibedgames.com`; the DNS key is kept outside the repo, at `~/.config/vibedgames/mcp-registry-ed25519.pem` on the maintainer's machine. Republish only when `server.json` metadata (title, description, icons, remotes) changed; `/mcp` itself ships with each deploy.

1. Bump `version` in `server.json` (the registry refuses a republished one).
2. `mcp-publisher publish`. A 401 means the login expired: `mcp-publisher login dns --domain vibedgames.com --private-key "$(openssl pkey -in ~/.config/vibedgames/mcp-registry-ed25519.pem -outform DER | tail -c 32 | xxd -p -c 64)"`, then publish again.
3. Commit `release: mcp-registry@<version>`, tag `mcp-registry@<version>`, push.

## Report

One block, every chosen target:

```
Released:  vibedgames@X.Y.Z (npm, tagged)
Built:     vibedgames-1.1.0.zip (tagged openai-plugin@1.1.0) — upload pending
Drafted:   Claude connector form → <scratchpad path> — submit pending
Skipped:   @vibedgames/gamepad (no changes since @vibedgames/gamepad@0.2.0)
Commit:    <sha> pushed to origin/main (Workers Builds deploys)
You do:    1. upload zip …  2. resubmit connector …
```

If anything failed, lead with it and the state it left (published? committed? tagged? pushed?).

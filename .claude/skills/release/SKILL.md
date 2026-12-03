---
name: release
description: 'Ship vibedgames to any of its release channels, picked per run: the npm packages (`vibedgames` CLI, `@vibedgames/multiplayer`, `@vibedgames/gamepad`, `@vibedgames/playtest`), the OpenAI plugin zip (ChatGPT/Codex directory), the Claude directory connector, and the MCP Registry entry. Detects which channels changed since their last release and asks which to ship. Use when the user wants to release, publish, resubmit or ship a new version. Args optional: targets and bump, e.g. "release cli minor", "release openai", "release claude", "release npm patch", "release all".'
allowed-tools: Bash(*), Read, Edit, Write, AskUserQuestion
---

# Release

Ship one or more release channels. Each channel has its own version, change paths and tag, so they release independently.

## Targets

| Target        | What ships                                                 | Version lives in                           | Change paths                         | Tag prefix                 |
| ------------- | ---------------------------------------------------------- | ------------------------------------------ | ------------------------------------ | -------------------------- |
| `cli`         | `vibedgames` on npm                                        | `apps/cli/package.json`                    | `apps/cli`                           | `vibedgames@`              |
| `multiplayer` | `@vibedgames/multiplayer` on npm                           | `packages/multiplayer/package.json`        | `packages/multiplayer`               | `@vibedgames/multiplayer@` |
| `gamepad`     | `@vibedgames/gamepad` on npm                               | `packages/gamepad/package.json`            | `packages/gamepad`                   | `@vibedgames/gamepad@`     |
| `playtest`    | `@vibedgames/playtest` on npm                              | `packages/playtest/package.json`           | `packages/playtest`                  | `@vibedgames/playtest@`    |
| `openai`      | zip for the ChatGPT/Codex plugin directory (manual upload) | `apps/openai-plugin/plugin.json` `version` | `apps/openai-plugin`, `skills`       | `openai-plugin@`           |
| `claude`      | Claude directory connector listing (manual form)           | none: `/mcp` deploys with every push       | `apps/web/src/lib/mcp*.ts`, `skills` | `claude-connector@<date>`  |
| `registry`    | MCP Registry entry (`mcp-publisher publish`)               | `server.json` `version`                    | `server.json`                        | `mcp-registry@`            |

Aliases: `npm` = cli + multiplayer + gamepad + playtest; `directories` = openai + claude; `all` = every target; `both` = cli + multiplayer (legacy).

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

### 1. Preflight

Run in parallel:

- `npm whoami` — must be `kaiyuhsu`. If not, stop and tell the user to `npm login`.
- `git status --porcelain` — if dirty in unrelated files, surface and ask whether to proceed.
- `npm view <pkg> version` for each candidate (`vibedgames`, `@vibedgames/multiplayer`, `@vibedgames/gamepad`, `@vibedgames/playtest`) — current published.
- For each candidate package, find its last release tag and check for changes:
  ```
  LAST=$(git tag --list '<tag-prefix>*' --sort=-v:refname | head -1)
  git log --oneline ${LAST:+$LAST..}HEAD -- <pkg-path>
  ```
  If the log is empty and `--force` was not passed, **drop that package from the release set** with a note. Release whatever remains — a single changed package (e.g. only `@vibedgames/gamepad`) still ships. Stop only if _every_ candidate drops (nothing to release).

### 2. Bump

Edit `version` in each remaining target's `package.json`. Keep semver. If the published `latest` is ahead of the local file (out-of-band publish), use the published version as the floor and bump from there.

### 3. Changelog

For each remaining target, prepend a new entry to `<pkg-path>/CHANGELOG.md` (create the file if missing). Source the bullets from `git log --pretty='- %s' ${LAST:+$LAST..}HEAD -- <pkg-path>`, dropping merge commits and the previous bump commits. Format:

```markdown
# Changelog

## <new-version> — <YYYY-MM-DD>

- <commit subject>
- <commit subject>
```

Keep bullets terse — sacrifice grammar for concision. Drop noise like "fix typo" or pure dependency bumps unless they're the whole release. If unsure, show the proposed entry to the user before writing.

### 4. Install + build

- `pnpm install` from repo root — defensive; deps may be unlinked after a pull.
- For each target, force a clean build:
  - `rm -rf <pkg-path>/dist <pkg-path>/.cache` (both — see tsBuildInfoFile note above)
  - `pnpm --filter <pkg-name> build`
- Verify `dist/` exists and is non-empty.

### 5. Publish

For each target, from its directory:

```
pnpm publish --access public --no-git-checks
```

- `--access public` is required.
- `--no-git-checks` because we commit + tag _after_ publish (so we don't tag a commit for a publish that failed).

### 6. Verify

`npm view <pkg> dist-tags` — confirm `latest` matches the new version. Registry can lag a few seconds; retry once after `sleep 5` if needed before flagging.

### 7. Commit, tag, push

Single commit covering all bumps + changelogs:

```
release: <pkg>@<version>[, <pkg>@<version>]
```

Stage the changed `package.json` and `CHANGELOG.md` files only. Then create one annotated tag per released package pointing at that commit:

```
git tag -a '<pkg-name>@<version>' -m '<pkg-name>@<version>'
```

For `@vibedgames/multiplayer` this means a tag literally named `@vibedgames/multiplayer@0.0.3` — git accepts `@` in tag names.

Then push commit + tags together:

```
git push --follow-tags origin <current-branch>
```

If on `main`, this triggers the GitHub Actions deploy — fine, since releases are intentional shipping events. Mention it in the report.

### npm rules

- Never run `cf deploy` here. This skill is npm-only. Worker deploys go through Cloudflare Workers Builds on push to main (which this skill _will_ trigger by pushing — that's fine for a release).
- Never `--force` push or amend prior release commits. If a publish half-succeeds (e.g. one of several packages), commit + tag + push what shipped, then handle the others separately.
- If `npm publish` fails with `EPUBLISHCONFLICT` (version already on registry), bump again rather than try to overwrite.
- Tags must be created **after** successful publish + verify, never before. A tag without a matching registry version is worse than no tag.
- Skipping is the default for packages with no path-scoped commits since their last tag. Pass `--force` to override.
- Bootstrap: if no prior tag exists for a package, treat all of its history as "the changes" — but cap the changelog bullets at the last 20 commits to keep it readable.

## `openai`: ChatGPT / Codex plugin directory

The directory takes a zip of `apps/openai-plugin/` (manifest + assets) with every skill in `skills/`. No API: the person uploads it.

1. Bump `version` in `apps/openai-plugin/plugin.json` (minor for new or removed skills, patch for edits). The directory refuses a version it already has. The floor is the dashboard's published version (platform.openai.com → Plugins), not the local file: it has run ahead of the repo before.
2. Rewrite `extensions["com.openai"].publication.release_notes`: one or two sentences, from `git log` on `skills` and `apps/openai-plugin` since the last `openai-plugin@` tag. Plain product language; no "fal" (see AGENTS.md: end-user surfaces never name it).
3. Check `review.test_cases` still name live tools: every `tools_triggered` must appear in `apps/web/src/lib/mcp-tools.ts`. A renamed tool fails review.
4. `pnpm plugin:openai` → `vibedgames-<version>.zip` at the repo root (gitignored). Confirm `unzip -l` shows `plugin.json` at the root and `skills/*/SKILL.md`, and nothing but Markdown, text, JSON, YAML and raster images (the directory rejects scripts).
5. Commit the manifest (`release: openai-plugin@<version>`), tag `openai-plugin@<version>`, push.
6. Hand off: platform.openai.com → Plugins → vibedgames → **Create draft from ZIP**, then wait for the draft's checks. **Submit for review** asks for six statements (terms, law, no money transfers, content rights, under-18 suitable, not aimed at under-13s) and an optional reviewer note: say what changed, that `/mcp` never sells or redeems credit, which tools need sign-in, and that a reviewer login is available. If a review is open, that login is `REVIEWER_EMAIL`/`REVIEWER_CODE` (production secrets); unset both once it closes.
7. An approved version sits at **Ready to publish** until someone clicks **Publish <version>** and confirms; until then the previous version stays live. Publishing is public: confirm with the person first.

## `claude`: Claude directory connector

vibedgames is listed as an MCP connector (`https://www.vibedgames.com/mcp`), not a plugin: the plugin was refused under directory policy 4B (AI media generation). `/mcp` and its skills ship with every push to main, so there is nothing to build: a resubmission is the listing form.

1. Confirm production serves what the listing claims: `curl -s https://www.vibedgames.com/mcp -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'` and list the tool names.
2. Diff that list against the last `claude-connector@` tag's notes (`git tag -n99 <tag>`): new, renamed and removed tools are what the form's description and the reviewer need to hear.
3. Draft the form fields into the session scratchpad (never the repo): description, tools changed, auth ("required when the server asks", OAuth with dynamic client registration), and the Additional-notes request for the 4B exception covering `generate_*`.
4. Tag `claude-connector@<YYYY-MM-DD>` with the tool list as the annotation (`git tag -a … -F <file>`), push the tag.
5. Hand off: update the listing at claude.ai/directory/manage and resubmit. If it is refused again over generation, the fallback is a `/mcp/claude` surface without `generate_*` — propose it, don't build it here.

## `registry`: MCP Registry

Only when `server.json` metadata (title, description, icons, remotes) changed; the server itself needs no republish.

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

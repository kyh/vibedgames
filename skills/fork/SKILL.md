---
name: fork
description: "Fork a deployed Vibedgames game's source to build on it, or make your own deploy forkable. Use when the person wants to remix a game or share their source."
---

# Fork a game

`vg deploy --source` ships the project **source** alongside the built bundle.
Once shipped, any logged-in user can pull it down, re-slug it, and build on it —
that is the remix loop. Source upload is **opt-in**: a plain `vg deploy` ships
the built bundle only.

## Fork an existing project

The connected `fork` tool takes the source `slug` and returns a temporary archive URL. Download and inspect the archive before installing dependencies. Choose a fresh slug for your copy. The CLI handles download, extraction and renaming for you.

```sh
vg fork <source-slug> [new-slug]
```

- `<source-slug>` — the project to fork (e.g. `kapow`).
- `[new-slug]` — directory + slug for your copy. Defaults to `<source-slug>-fork`.
- Downloads the source archive, extracts it into `./<new-slug>/`, and rewrites
  `vibedgames.json` + `package.json` to the new slug (clean slate — no link
  back to the original).
- `--json` emits `{ slug, dir, forkedFrom }` for agent parsing.
- `--force` overwrites an existing target directory.

Then build on it and redeploy under your own slug:

```sh
vg fork kapow my-kapow
cd my-kapow
npm install
npm run dev          # iterate
npm run build
vg deploy ./dist     # ships to my-kapow.vibedgames.com (bundle only)
```

`vg fork` requires login (`vg login`, or `VG_TOKEN` for headless/agent use; see the `set-up-vg` skill).
Most projects ship no source, and fork fails on those with a clear NOT_FOUND —
there's nothing to fork.

## Ship source so others can fork you

Source upload is **off by default**. The CLI needs a `vibedgames.json` at or above the deploy directory. Without it, even a deploy with `--slug` and `--source` skips the source upload. Check the source count and size in the output. Opt in per deploy:

```sh
vg deploy ./dist --source
```

Do this only when the user has asked to make the project forkable. Publishing
someone's source without them asking is not a default worth guessing at.

### What's in the source archive

The archive is the **project root** (the directory containing
`vibedgames.json`), gzipped, respecting `.gitignore` and a hard exclude list:

- always excluded: `node_modules`, `.git`, `dist`/`build`/`.next`/`.turbo`/`.cache`, logs
- excluded credential filenames include `.env`, `.env.*`, `*.key`, `*.pem`, `*.p12`, `*.pfx`, `id_rsa`, `id_dsa`, `id_ecdsa`, `id_ed25519`, `.npmrc` and `.git-credentials`. Check for secrets under other names before publishing
- plus exclusions from the project root’s `.gitignore` and `.vibedgamesignore`

`vg deploy` prints the file count + size of the source it's about to ship.

> **Source is a publish.** It's forkable by anyone, so never hardcode secrets,
> API keys, or tokens in committed source — read them from env at runtime and
> document the required vars in the README. The exclude list is a safety net,
> not a substitute for not committing secrets.

## Gotchas

- **Globally-unique slugs.** Your fork can't reuse the source's slug; `vg fork`
  re-slugs for you. Pick a fresh, available slug.
- **Monorepo games install standalone.** `vg deploy --source` packs a
  monorepo package so it installs on its own: `workspace:` / `catalog:` deps
  become the versions it was built against, and a private workspace package
  (one no registry serves) is copied into `vendor/<name>/` and depended on as
  `file:./vendor/<name>`. Install with npm, which links those folders; pnpm
  copies them under `node_modules`, where Node will not run their TypeScript.
- **Source size cap** is 100 MB (archived). Keep large generated assets in
  `.gitignore` if they push it past that; regenerate them with `vg generate`.

## Deploy

See the `deploy` skill for the full deploy flow. The short version:

```sh
vg deploy ./dist --slug <slug>            # live, bundle only
vg deploy ./dist --slug <slug> --source   # live + forkable
```

---
name: fork
description: "Remix a deployed Vibedgames game: read its source, fork it into your own game, or make your own game remixable."
---

# Remixing Vibedgames games

Every deploy commits the game's **source** to its own Git history on
Vibedgames. The source is private to its owner until the owner makes the game
**remixable**. Then anyone can read the source and fork it into a game of
their own: that is the remix loop.

## Fork a game

The connected `fork` tool takes the game's `slug` and a fresh `target` slug.
It creates your new game, copies the source the original last deployed into
it, and returns each file with a download URL. Download every file into a new
directory, keeping its `path`. Read the files before installing dependencies.

With the CLI, one command does all of that:

```sh
vg fork <slug> [target]
```

- `<slug>`: the game to fork, yours or any remixable game (e.g. `kapow`).
- `[target]`: slug of your new game and the directory it lands in. Defaults to `<slug>-fork`.
- Rewrites `vibedgames.json` and `package.json` to the new slug.
- `--json` emits `{ commit, dir, files, forkedFrom, slug }`.
- `--force` overwrites an existing target directory.

Then build on it and deploy under the new slug:

```sh
vg fork kapow my-kapow
cd my-kapow
npm install
npm run dev
npm run build
vg deploy ./dist     # ships to my-kapow.vibedgames.com
```

`vg fork` requires login (`vg login`, or `VG_TOKEN` for headless use; see the
`vg-setup` skill). The fork starts private and is not live until you deploy
it. It records which game it came from, but copies only the files, never the
original's older history.

A game that is private, or not deployed yet, answers NOT_FOUND. That does not
say which.

## Read a game's source

```sh
vg games source <slug>              # list files and sizes
vg games source <slug> --out ./src  # download them
```

The `games_source` tool returns the same list, each file with a download URL.
It needs no login for a remixable game. Your own private games need your
login.

## Make your game remixable

New games start private. Make one remixable only when the user asks:

```sh
vg deploy ./dist --remixable        # deploy and share in one step
vg games update <slug> --remixable  # share the last deploy's source
vg games update <slug> --no-remixable
```

The `deploy` tool takes `remixable: true` on its `publish: true` call, and `games_update` changes it later.
Once shared, anyone can fork the source as it was at the last deploy, and
their copy stays theirs even if you turn remixing off.

### What goes into the source

`vg deploy` commits the **project root** (the directory holding
`vibedgames.json`), respecting `.gitignore` and a hard exclude list:

- always excluded: `node_modules`, `.git`, `dist`/`build`/`.next`/`.turbo`/`.cache`, logs
- excluded credential filenames include `.env`, `.env.*`, `*.key`, `*.pem`, `*.p12`, `*.pfx`, `id_rsa`, `id_dsa`, `id_ecdsa`, `id_ed25519`, `.npmrc` and `.git-credentials`. Check for secrets under other names before you share
- plus exclusions from the project root's `.gitignore` and `.vibedgamesignore`

Without a `vibedgames.json`, or when the project is over the cap, `vg deploy`
says so and commits the built files instead. So does the `deploy` tool when
no `sourceArchive` is uploaded.

> **Remixable source is a publish.** Never hardcode secrets, API keys or
> tokens in source. Read them from env at runtime and document the variables
> in the README. The exclude list is a safety net, not a substitute.

## Gotchas

- **Globally unique slugs.** Your fork can't reuse the original's slug. Pick a fresh one.
- **Monorepo games install standalone.** `vg deploy` packs a monorepo package
  so it installs on its own: `workspace:` / `catalog:` deps become the
  versions it was built against, and a private workspace package (one no
  registry serves) is copied into `vendor/<name>/` and depended on as
  `file:./vendor/<name>`. Install with npm, which links those folders; pnpm
  copies them under `node_modules`, where Node will not run their TypeScript.
- **Source size cap** is 60 MB compressed for the project, and 30 MB for any
  one file. Keep large generated assets in `.gitignore`; regenerate them with
  `vg generate`.

## Deploy

See the `deploy` skill for the full deploy flow.

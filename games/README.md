# Games

Example games, built with the same `vg` CLI + skills a user's agent gets. They
are the platform's dogfood: every one is deployed at `{slug}.vibedgames.com`
and playable, and each has its own README with routes, options and controls.
They are also the platform's showcase and how players find it, so each is held to
AAA quality ([philosophy](../AGENTS.md#philosophy)).

| Game                                       | Engine              | Multiplayer    | Dev                           | Live                                |
| ------------------------------------------ | ------------------- | -------------- | ----------------------------- | ----------------------------------- |
| [Battle Arena](./battle-arena)             | Three.js            | online PvP     | `pnpm dev:battle-arena`       | `battle-arena.vibedgames.com`       |
| [Bonk Derby](./bonk-derby)                 | Three.js            | 8p car battle  | `pnpm dev:bonk-derby`         | `bonk-derby.vibedgames.com`         |
| [Crazy Waymo](./crazy-waymo)               | Three.js + Rapier   | shared room    | `pnpm dev:crazy-waymo`        | `crazy-waymo.vibedgames.com`        |
| [Farm](./farm)                             | Phaser 4            | shared farm    | `pnpm dev:farm`               | `farm.vibedgames.com`               |
| [Flappy Dragons](./flappy-dragons)         | Phaser 4            | shared room    | `pnpm dev:flappy-dragons`     | `flappy-dragons.vibedgames.com`     |
| [Flockfort](./flockfort)                   | Three.js            | 9p sheep/wolf  | `pnpm dev:flockfort`          | `flockfort.vibedgames.com`          |
| [Kapow!](./kapow)                          | Three.js            | 64p royale     | `pnpm dev:kapow`              | `kapow.vibedgames.com`              |
| [Lunerfall](./lunerfall)                   | Phaser 4            | co-op + versus | `pnpm dev:lunerfall`          | `lunerfall.vibedgames.com`          |
| [Ancients of Eldermoor](./moba)            | Phaser 4 + Three.js | online match   | `pnpm dev:moba`               | `moba.vibedgames.com`               |
| [Pacman](./pacman)                         | Three.js            | shared room    | `pnpm dev:pacman`             | `pacman.vibedgames.com`             |
| [Paper Rush](./paper-rush)                 | Three.js            | 3v3 with bots  | `pnpm dev:paper-rush`         | `paper-rush.vibedgames.com`         |
| [Pong](./pong)                             | Three.js            | 1v1            | `pnpm dev:pong`               | `pong.vibedgames.com`               |
| [Riftveil](./riftveil)                     | Three.js            | 8p spell arena | `pnpm dev:riftveil`           | `riftveil.vibedgames.com`           |
| [Riftveil Colosseum](./riftveil-colosseum) | Three.js            | 8p spell arena | `pnpm dev:riftveil-colosseum` | `riftveil-colosseum.vibedgames.com` |
| [Starfall](./starfall)                     | Phaser 4            | 32p arena      | `pnpm dev:starfall`           | `starfall.vibedgames.com`           |
| [Strikeforce](./strikeforce)               | Three.js            | DM + PvE       | `pnpm dev:strikeforce`        | `strikeforce.vibedgames.com`        |
| [Showdown](./showdown)                     | Three.js            | 8p royale      | `pnpm dev:showdown`           | `showdown.vibedgames.com`           |
| [Skyreavers](./skyreavers)                 | Three.js            | 4p co-op raid  | `pnpm dev:skyreavers`         | `skyreavers.vibedgames.com`         |
| [Tetris](./tetris)                         | Three.js            | —              | `pnpm dev:tetris`             | `tetris.vibedgames.com`             |
| [Turbo Tackle](./turbo-tackle)             | Three.js            | local 1v1      | `pnpm dev:turbo-tackle`       | `turbo-tackle.vibedgames.com`       |

Each `pnpm dev:<game>` serves on its own fixed port (see the game's README).
`pnpm dev` deliberately excludes games — run the one you're working on.

## Conventions

Every game is a standalone Vite app (`@repo/<name>`) with no platform code. The
`@vibedgames/*` packages are the ones any user's game installs from npm;
`@repo/embed` exists only in this repo:

- **`@vibedgames/multiplayer`** — host-authoritative rooms. A game's `dev`
  script sets `VITE_PARTY_HOST` to the local `pnpm dev:party`; running `vite`
  directly dials the live server. Games degrade to
  solo/bot play when the party server is unreachable (the client's
  `fallbackMs`, a local room of one); that fallback is part of the game, not an
  error path.
- **`@vibedgames/gamepad`** — touch overlay + physical controllers. Every touch
  stick comes from it, so a fix to how sticks feel reaches every game: give the
  package an option rather than writing a stick in a game. Every game ships a `src/controls.ts` manifest so the web app can render its controls.
- **`@vibedgames/animation-lab`** — the `?viewer=1` page in the games that use
  it: plays, checks and captures the game's own clips, driven by `vg animation`.
- **`@repo/embed`** — everything around the game that is the same in all of
  them: the bridge to the web app's player chrome (`game-started`,
  pause/resume), the pause menu, the title's mute button, saved settings, the
  WebGL notices and the trailer screen. Look there before writing
  any of it again ([README](../packages/embed/README.md)).

Every game starts muted, has a speaker on its title screen and in its pause
menu, and has no mute key. Escape pauses; there is no pause button on screen
during play.

Shared query-param conventions, where a game implements them:

| Param        | What                                                                   |
| ------------ | ---------------------------------------------------------------------- |
| `?trailer=1` | scripted, self-driving gameplay trailer (`&loop=1` replays, Esc exits) |
| `?viewer=1`  | character / animation viewer                                           |
| `?gallery=…` | asset gallery                                                          |
| `?editor=1`  | map editor                                                             |
| `?offline=1` | never dial the party server                                            |
| `?test=1`    | publish the playtest hooks, and never dial the party server            |

Games with a deterministic sim core also ship a headless harness under
`tools/` or `scripts/`, wired to `pnpm --filter @repo/<name> test` and picked
up by the repo-wide `pnpm test`.

## Deploying them

A push to `main` deploys the games it changed (`.github/workflows/deploy-games.yml`).
To deploy one by hand:

```sh
pnpm -F @repo/<name> build && vg deploy games/<name>
```

Platform workers deploy on push to `main` — never `cf deploy` locally.

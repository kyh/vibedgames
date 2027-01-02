# @repo/recipes

The one implementation of every recipe: the jobs that need ffmpeg, Blender or a
browser, plus the plain-JS glTF operations. The `vg` CLI runs it on the user's
machine; the [`apps/media`](../../apps/media) containers run the same code in the
cloud, so both answer the same.

Recipe inputs, time caps, images and required tools are declared once in
`RECIPES` (`@repo/contract/asset/recipe-schema`). This package only runs them.

## Layout

| Path                   | What                                                                                                            |
| ---------------------- | --------------------------------------------------------------------------------------------------------------- |
| `src/index.ts`         | `runRecipe(name, { params, files, out, tools })`: validates params, runs the handler, lists outputs             |
| `src/tools.ts`         | `findTools()` / `hasTools()`: which programs are installed here, for `--where auto`                             |
| `src/ffmpeg/`          | `audio-master`, `frames-to-video`, `texture-compress`, `trailer-render`, `inspect-video`, `video-to-sheet`      |
| `src/blender/`         | `add-animations`, `bake`, `fbx-to-glb`, `render`, `rig`, and the scene host: real `.py` modules on `prelude.py` |
| `src/browser/`         | `render-model`: renders a three.js factory in headless Chromium                                                 |
| `src/tool/`            | `tool`: runs any `vg asset <tool>` from the built CLI, for callers with no shell                                |
| `src/playtest/`        | `playtest-run`: serve a built game on loopback and run `vg playtest run`                                        |
| `src/gltf/` (`./gltf`) | inspect, normalize, simplify, compress and same-rig clip merge, in pure JS (gltf-transform + meshoptimizer)     |

`./gltf` is imported on its own by the web Worker and the CLI: it runs anywhere,
free, with nothing installed. Both bundles alias `ndarray-pixels` to
`src/gltf/no-pixels.ts`, because Workers refuse the `new Function` it loads with.

## Adding a recipe

1. Declare it in `RECIPES` (input schema with `*_url` / `*_urls` file fields,
   `title`, `description`, `capSeconds`, `image`, `tools`). That alone gives it
   the `asset.<camelCaseName>` procedure and its handler, `vg asset <name>` with
   its flags and cloud submit, the `asset_<name>` MCP tool and shell completion.
   Set `hosting` only when the procedure runs or bills it differently from a
   plain container job.
2. Add its handler to `HANDLERS` in `src/index.ts`.
3. If it needs a program, make sure the matching image in
   `apps/media/container/` has it.

## Test

```sh
pnpm -F @repo/recipes test
pnpm -F @repo/recipes lint:py   # ruff on the Blender scripts; CI runs it, nothing runs Blender in CI
```

## Clip library

`src/blender/rig_clips.json` holds the 164 clips `blender rig` plays, as turns of 22 bones at 30 fps. They come from two CC0 1.0 sources, the [Quaternius Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html) 1 and 2 (Standard) and [Mesh2Motion](https://mesh2motion.org), except `jump` and its three parts, which are made from keys. `idle`, `walk`, `run`, `jab`, `punch`, `hit`, `death` and `roll` are edited from theirs. Each clip's `hands` says how closed the left and the right hand are, evenly spaced over the clip, from 0 (the mesh's own hand) to 1 (a fist); `rig_hands.py` finds the fingers and plays it. `RIG_CLIPS` in `@repo/contract/asset/rig-clips` lists the names; `index.test.ts` holds the two together.

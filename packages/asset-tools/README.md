# @repo/asset-tools

The image and sprite-sheet logic behind `vg asset`. Internal: the published CLI bundles it, so a skill never ships a script and a user never installs one.

It is plain Node with its own PNG codec, no native image library. The recipes that need ffmpeg, Blender or a browser are in [`@repo/recipes`](../recipes).

| Folder        | What is in it                                                                                         |
| ------------- | ----------------------------------------------------------------------------------------------------- |
| `src/image/`  | PNG and GIF encoding, resampling, drawing, colour parsing, image diffs                                |
| `src/sprite/` | Pose-board prompts, slicing a sheet into frames, chroma key, pixel snapping, normalizing, packing, QC |
| `src/asset/`  | Aseprite files, tilemaps and the tilemap server, asset manifests, image and sheet reports             |
| `src/skill/`  | Normalizing a generated Three.js prop factory                                                         |

The commands themselves, with their flags and help text, are in [`apps/cli`](../../apps/cli). Run the tests with `pnpm --filter @repo/asset-tools test`.

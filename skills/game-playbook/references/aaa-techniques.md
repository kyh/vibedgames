# What makes a browser game look and play like a big one

Eleven techniques behind games made by agents that people take for a studio's, and the skill that has each one. Read this when you plan a 3D game, choose the ones the game needs, and give each an owner. No game needs all eleven, but every one left out should be a decision.

## Start with the picture

The clips that make people stop share these. Plan them before any model:

- **The hero from behind or beside, about a third of the frame tall**, with a silhouette you know when it is black.
- **Something far larger than the hero** in the same shot: a giant, a tower, a ship, a storm.
- **One strong light through haze**, and two colours against each other, such as teal and orange.
- **Three layers of depth, each with something that moves**: grass or debris near, the fight in the middle, birds, smoke or lightning far off.
- **Ground that is worn or wet** and catches the light.
- **Cloth, hair, dust and sparks always in motion**, also when nobody does anything.
- **Almost no interface** on top.

## The eleven

Open the file in the second column before you write anything: most hold code that has been run, to copy. A technique counts when the third column is true, not when its code is in the game.

| Technique                                   | Where                                                                                                                              | It works when                                                                                                           |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| 1. Specialists and one integrator           | `production` → Many agents in one game                                                                                             | Every model, effect and sound has one owner, and one agent edits the scene                                              |
| 2. Models from code                         | `blender` → `modules/building-kit.md` (buildings), `modules/melt.md` (organic)                                                     | One number changes the whole street, and neighbours don't read as copies                                                |
| 3. Light meshes with the heavy one's detail | `blender` → `modules/clean-mesh.md`; `ai-models` → `references/3d.md`                                                              | It is inside the budget for its kind, and beside the heavy one at play distance you can't tell them apart               |
| 4. Materials with wear and dirt             | `blender` → `modules/worn.md`, `modules/panel-seams.md`                                                                            | No surface has one roughness, and edges are worn where hands and feet go                                                |
| 5. Rigs, planted feet, swinging cloth       | `3d-action` → `modules/limb-ik.md`, `references/characters.md`; `blender` → `modules/rig-check.md`                                 | Feet, skates and paws stay on ground that slopes, steps, tilts or moves, and nothing tears in the most extreme pose     |
| 6. Light, haze, reflections, one grade      | `art-style` → `modules/realism.md` (WebGL) or `modules/webgpu-frame.md`; bounced light: `art-direction` → `references/lighting.md` | Switch a pass off and you miss it. Shadows have colour, and hold a readable character                                   |
| 7. Physics, and buildings that fall         | `threejs` → `references/physics.md`; `3d-action` → `modules/destruction.md`                                                        | Take out the base and everything above comes down, and enemies walk through the hole                                    |
| 8. Steady frames                            | `threejs` → `modules/scatter.md`; `ship-ready` → `references/performance.md`                                                       | The slowest 1% of frames in the busiest fight stay under 16.7 ms on the weakest device you promise                      |
| 9. Sound with a place                       | `audio` → `modules/spatial-mix.md`                                                                                                 | With eyes shut you can point at the enemy, and hear when it steps behind a wall                                         |
| 10. Small files, quick loading              | `threejs` → `modules/asset-loader.md`; `ship-ready` → `references/loading.md`                                                      | The bytes before the menu are inside the budget, and memory returns after leaving an area                               |
| 11. Bots that play it                       | `playtest` → `modules/walk-level.md`, `references/diagnostics-contract.md`                                                         | On every level, open ground too, a bot reaches every objective, and every place it got stuck has a screenshot and a fix |

## The first shot: read these, in this order

The eleven rows lead to about twenty files. For the first finished shot of a realistic game, seven do, and each other one comes when its moment does.

1. `art-style` → `references/realistic.md`, with `modules/realism.md`: sky, light, surfaces, haze.
2. `threejs` → `modules/summary.md`: walking, colliding, smoothing.
3. `blender` → `modules/building-kit.md`, or `modules/melt.md` for anything organic: the world.
4. `ai-models` → `references/3d.md`: the hero, with a rig and clips.
5. `threejs` → `modules/scatter.md`: what lies on the ground.
6. `vfx` → `references/threejs.md`: the one big effect.
7. `audio` → `modules/spatial-mix.md`: how it sounds from where you stand.

They run in this order every frame: input, controller, physics step, falling bodies, animation, then limbs and cloth, camera, effects, `Scatter.update`, `SpatialMix.update`, and the frame's `render` last. `streamer` runs four times a second.

## How to work

- **Build one shot to the end first**: hero, giant, light, ground, motion and sound, in ten seconds of play. If it doesn't stop you, more content won't.
- **Then in this order**: movement and camera, the hero, the light, one piece of world, effects and sound, then more world. Compression, LOD and bots come in with the first real asset, not at the end.
- **Look at it, every time.** Render each model alone, then in the game's light at the game's distance, beside the reference.
- **Without generation credits**, use Blender on this computer (`blender` → `references/local.md`), free CC0 models and textures, and `vg references search` for effects and rigged characters.
- **The techniques serve one verb.** A collapsing city is worth it when the player brings it down. If nobody would miss it, leave it out.

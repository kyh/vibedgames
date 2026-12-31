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

| Technique                                                                   | Where                                                                                              |
| --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| 1. Specialists: characters, world, props, effects and sound, one integrator | `production`                                                                                       |
| 2. Models from code: buildings from parameters, organic shapes, scatter     | `blender` → `references/building.md`, `modules/melt.md`                                            |
| 3. Light meshes with the heavy one's detail baked in                        | `blender` → `modules/clean-mesh.md`; `model-catalog` → `references/3d.md`                          |
| 4. Materials with wear, dirt and uneven roughness                           | `blender` → `modules/worn.md`; `look` → `references/rendering-techniques.md`                       |
| 5. Rigs, planted feet, hands on grips, capes and hair that swing            | `action-3d` → `references/characters.md`, `modules/limb-ik.md`; `blender` → `modules/rig-check.md` |
| 6. Light, shadow, haze, reflections and one grade                           | `look`; `make-style` → `references/realistic.md`                                                   |
| 7. Physics, and buildings that fall when their support goes                 | `threejs` → `references/physics.md`; `action-3d` → `modules/destruction.md`                        |
| 8. Steady frames: instancing, LOD, culling, a budget per pass               | `ship-ready` → `references/performance.md`                                                         |
| 9. Sound with a place: distance, walls, echo by room, and takes that vary   | `audio`                                                                                            |
| 10. Small files and quick loading: meshopt, KTX2, streaming                 | `ship-ready` → `references/loading.md`; `asset-pipeline`                                           |
| 11. Bots that play it: walk every corner, finish the game, watch it         | `playtest` → `modules/walk-level.md`, `references/scripted-playtest.md`                            |

## How to work

- **Build one shot to the end first**: hero, giant, light, ground, motion and sound, in ten seconds of play. If it doesn't stop you, more content won't.
- **Split asset work by kind, not by level**: one owner each for characters, the world, props and effects, against one style sheet with sizes in metres, colours and texture density. One integrator puts everything in the game and is the only one who changes the scene file.
- **Look at it, every time.** Render each model alone, then in the game's light at the game's distance, beside the reference.
- **Without generation credits**, use Blender on this computer (`blender` → `references/local.md`), free CC0 models and textures, and `vg references search` for effects and rigged characters.
- **The techniques serve one verb.** A collapsing city is worth it when the player brings it down. If nobody would miss it, leave it out.

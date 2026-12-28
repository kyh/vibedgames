# Battle Arena look

A clay toy diorama: a sunny forest clearing you could pick up. The mood reference is Scramble Knights; the rules reference is Overthrow. Take the ideas, never the art, names or levels.

## Pass or fail, on a capture from the player's camera

- The hero is the first thing you find. Trees and tents between camera and hero dither away.
- Every surface shows a pressed or brushed relief. Nothing is flat, nothing is glossy except hero armour.
- Greens are warm and saturated, paths orange-brown, water turquoise with a white shoreline. No grey haze over the play space.
- Shadows are long, soft and warm, falling from one low sun.
- Your own hero is never lost: once most of the body is behind a cliff, a stone or a crowd it shows as one flat cyan silhouette, with its ring on top. A puff or a petal in front of an arm never triggers it, and smoke that bursts on top of them shrinks out of the way. A solid shaft of light standing on them lets the silhouette through too. Trees, the throne and every prop dither away between the lens and the hero, and the crown over the throne shrinks to nothing as the lens comes near.
- Threat marks (red and orange rings) drape over the ground and read on grass, path, stone and water.
- What looks solid is solid. Trees, hedges, stones, the king's dais and cliff faces stop shots, and the hit shows on the thing that stopped it.
- Nothing in an effect is see-through smoke or additive glow. Effects are solid lit shapes.
- All text is rounded and heavy, with an outline. No monospace, no dark glass panels.

## Values

| What        | Value                                                                               |
| ----------- | ----------------------------------------------------------------------------------- |
| Camera      | elevation 0.76 rad, 13.5 back, 45° vertical FOV (`CAM` in `src/render/view.ts`)     |
| Sun         | `#ffe8b4` at 3.9, hemisphere `#bfe4ff` over `#6c7c44` at 0.62                       |
| Tone curve  | Neutral, exposure 1, once                                                           |
| Fog         | 30 to 135, the sky's horizon colour                                                 |
| Grass       | `#7abf3c`, shade `#448c3a`, sun `#a8d84e` (`src/render/forest/ground.ts`)           |
| Post        | No bloom. Light comes from the shapes themselves                                    |
| Clay relief | `src/render/forest/clay.ts`: `stroke` for ground, wood and stone, `leaf` for crowns |

## Who is who

- Six players, six colours, one per seat. Cape or hat, ground ring, name tag and scoreboard row all carry it.
- The giant gold crown hangs over the throne and marks the middle from anywhere on the map.
- Skeletons and golems are grey and blue, and never borrow a player colour.

## Effects

| Moment         | Shape                                                                                                                                                                                                                                                                                                      |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Any hit        | White spiked star for a few frames, victim solid white then red, one thin ring                                                                                                                                                                                                                             |
| Shot in cover  | The shot breaks where it lands. Arrows stay stuck in the wood or stone for a moment                                                                                                                                                                                                                        |
| Smoke          | Shaded balls that swell and shrink. White for dust, red to black for explosions                                                                                                                                                                                                                            |
| Fire           | Clay flames with a hot core. They cool from yellow through red to ash, never through green                                                                                                                                                                                                                 |
| Swings         | One solid cream crescent, authored per swing and sweeping left to right with the arm. It is already on the victim on the frame the blow counts The clip is bent so the tip of the weapon reaches the target on that same frame (`REACH` in `clip-timing.ts`, measured from the models)                     |
| Shots          | A solid head with a pointed tail that tapers behind it. Mage throws orange embers, witch and skeleton mage purple bolts, ranger gold arrows. Off a hill they leave at the shooter's height and dive                                                                                                        |
| Ground         | Slabs, crystals, vines and flames break out of it and sink back. Cracks lie flat                                                                                                                                                                                                                           |
| Statuses       | A solid prop on the hero: ice round slowed feet, vines round a hero rooted by the witch, steel jaws round one caught in a trap, flames when burning                                                                                                                                                        |
| Hit-stop       | Freezes the fighters and old effects. Shapes born on the blow finish opening, at least half size two frames after the damage                                                                                                                                                                               |
| Level up       | Pale yellow ribbons spiralling up                                                                                                                                                                                                                                                                          |
| Pools          | Goo, danger rings and stains are cut along the map tiles and laid over the ground: they cross steps and bridges, run down banks, and end in a clean line at a cliff. Cracks are pressed into the ground itself, so in the river they lie on the bed and never on a body                                    |
| Shield         | The knight: one soap bubble with one painted highlight, swelling open. The black knight never shares it: a ring of gold slabs heaves up round him and a green mend coils up his body                                                                                                                       |
| Slam warning   | The black knight's ultimate paints its true edge on the ground from the first frame of the windup until the blow, and follows him. Red for enemies                                                                                                                                                         |
| Water          | Drawn before every effect. Swings, rings and shadows always lie on top of the river                                                                                                                                                                                                                        |
| Hunter's focus | The ranger plants a ring of arrows round himself and pale gold ribbons coil up. No star                                                                                                                                                                                                                    |
| Execute        | The rogue's ultimate: two crossing red crescents, crossed cracks and a crown of red blades. Bigger than anything else he does                                                                                                                                                                              |
| Leaps          | A leaping blow tears the ground open on both sides of its whole path, as wide as it hurts, on the frame it hurts. Slabs for the knights, red blades for the rogue, purple mushrooms for the witch. The black knight also lands in a crown of gold blades                                                   |
| Status word    | Sits right under your hero's ground ring, wherever the camera has it                                                                                                                                                                                                                                       |
| Casting        | The swing, throw or raised staff peaks as the spell lands. The body holds the line it cast along until then. A stun breaks the pose A thrown thing leaves the hand when the arm releases it. The mage's fire gathers in the ring first and bursts with its first burn                                      |
| Cleaving Blow  | The knight's first ability: three broad blue bands rising away from them, over heaved slabs. Never one cream crescent, which is the plain blow                                                                                                                                                             |
| End screen     | All six in one row in front of the stones, facing the camera, winner a step forward. Nothing stands in front of anyone                                                                                                                                                                                     |
| Light column   | Twisted strands with their own lit and shaded sides, never flat stripes                                                                                                                                                                                                                                    |
| Trap           | The ranger: a crown of steel teeth snapping inward, gold. Never green, which is the witch                                                                                                                                                                                                                  |
| Brew           | A green gob flies from the witch's hand and bursts where it lands                                                                                                                                                                                                                                          |
| Golden reap    | The black knight's Q: one huge low gold crescent, a second chasing it, gold blades torn up along the drag. Nothing like his basic                                                                                                                                                                          |
| Whirlwind      | Blades of wind that open out over a quarter second and thin away as the spin stops                                                                                                                                                                                                                         |
| Holy smite     | Solid cream column that slams down and pinches shut                                                                                                                                                                                                                                                        |
| Numbers        | Crimson with a white rim. Crits yellow with a crimson rim. White is damage taken. They step up, aside or down rather than overlap each other, a name, a status word or the clock, and shrink on small screens. Only your own fights show them Every tick of a fire, a pool or a whirlwind shows its number |

## Interface

Colours, fonts, the sign panel and the buttons live in `src/render/ui-theme.ts`. Dark bark plates with a white rim in play, cream signs with a bark frame for menus. Titan One for titles and numbers, Nunito for everything read. Abilities and items are flat white pictograms drawn as SVG in the code, never painted icons. Champions show as portraits in `public/portraits`.

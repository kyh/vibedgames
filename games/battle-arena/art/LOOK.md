# Battle Arena look

A clay toy diorama: a sunny forest clearing you could pick up. The mood reference is Scramble Knights; the rules reference is Overthrow. Take the ideas, never the art, names or levels.

## Pass or fail, on a capture from the player's camera

- The hero is the first thing you find. Trees and tents between camera and hero dither away.
- Every surface shows a pressed or brushed relief. Nothing is flat, nothing is glossy except hero armour.
- Greens are warm and saturated, paths orange-brown, water turquoise with a white shoreline. No grey haze over the play space.
- Shadows are long, soft and warm, falling from one low sun.
- Threat marks (red and orange rings) read on grass, path, stone and water.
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

| Moment     | Shape                                                                                                            |
| ---------- | ---------------------------------------------------------------------------------------------------------------- |
| Any hit    | White spiked star for a few frames, victim solid white then red, one thin ring                                   |
| Smoke      | Lit balls that swell and shrink. White for dust, red to black for explosions                                     |
| Swings     | One solid cream crescent                                                                                         |
| Level up   | Pale yellow ribbons spiralling up                                                                                |
| Shield     | Soap bubble with one painted highlight                                                                           |
| Holy smite | Solid cream column that slams down and pinches shut                                                              |
| Numbers    | Crimson with a white rim. Crits yellow with a crimson rim. White is damage taken. Only your own fights show them |

## Interface

Colours, fonts, the sign panel and the buttons live in `src/render/ui-theme.ts`. Dark bark plates with a white rim in play, cream signs with a bark frame for menus. Titan One for titles and numbers, Nunito for everything read. Abilities and items are flat white pictograms drawn as SVG in the code, never painted icons. Champions show as portraits in `public/portraits`.

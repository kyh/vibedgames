# Sources

The look (low-resolution low-poly solids with flat facets and no outlines, eight-tone ramps, a dark
checker ground with ordered dither, solid shadows, halftone smoke, a car body that leans on its
wheels) took direction from:

- a short clip by a designer experimenting with level of detail and playful animation on a low-poly
  car.
- danielwh2/sprite-stacking on GitHub, and a short clip of a sprite-stacked scene, for the first
  version of the renderer (the fixed art grid and the palette ramps).

They set the style only. Nothing from them is copied here: no code, sprites, palettes, models or
images, and this game does not stack sprites. The renderer in `src/pixel/` draws real solids at art
resolution into a palette-index buffer and shades and dithers them as it goes; it is this repo's
own, written for three.js.

The game itself took direction from gameplay footage and two screenshots of top-down car brawlers
(bumper punches, knock-offs), and from two ideas common to a whole genre each: damage that makes a
fighter fly further, and item boxes that hand out one pickup at a time. They set the genre only: the
board, hazards, cars, attacks, specials, names, HUD and sounds here are this repo's own.

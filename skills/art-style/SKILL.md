---
name: art-style
description: 'Give any game a whole visual style, and know which styles there are: realistic or photorealistic, cel-shaded or toon, low-poly, comic with ink and print dots, woodblock print (ukiyo-e), pixelated, synthwave neon, 1-bit dither, PS1 retro, plus drawn water, lava, ice, swamp and glowing water. For three.js, Phaser and other engines, new games and existing ones. Use when the person says "make it realistic", "next-gen graphics", "make it cel-shaded", anime, cartoon, low-poly, comic, neon, low-res or "like" another game, asks what styles they could have, or the scene looks like default three.js.'
---

# Make a style

A style is not a filter on top. It is the same few decisions made for every
pixel: how light falls into tones, what colour shadow is, what surfaces are made
of, what the sky and the water do, and how the finished picture is printed.
Realism is one set of answers. Cel is another.

This skill is the list of styles, and how to make a game look like each one,
whatever the game or engine. Each style has its own file: what makes it, in words
that hold anywhere, then the code for three.js and for Phaser. The rest has
owners: what the frame should look like and the
pass/fail statements, `art-direction`; every other technique by name, `art-direction` →
`references/rendering-techniques.md`; sprite pixel art, `pixel-art-direction`;
smoke, fire, explosions and splashes, `vfx`; the HUD, `game-ui`. A style on grey boxes
is still grey boxes: `game-playbook` → `references/aaa-techniques.md` has the rest.

## 1. Pick the style

If the person named one, use it. If they are still choosing, offer three or four by
name with what each reads as, your pick first. If they left it to you, pick from
what the game is, say which and why, and show it: it takes one word to change.

| Style                                | Reads as                                               | Suits                                         | Watch for                                                         |
| ------------------------------------ | ------------------------------------------------------ | --------------------------------------------- | ----------------------------------------------------------------- |
| [Realistic](references/realistic.md) | Rough, worn surfaces under real sun, sky and haze      | Driving, survival, shooters, a place to be in | The most work, and the only one that shows up a bad model         |
| [Cel](references/cel.md)             | Two flat tones, thin ink, foam drawn on the water      | Adventure, platformers, anything bright       | Give it the game's own colours or it looks stock                  |
| [Low-poly](references/low-poly.md)   | Few flat triangles, soft light, no lines or textures   | Cosy, exploration, racing, strategy           | Needs models with few triangles, not only a setting               |
| [Comic](references/comic.md)         | Thick ink, shadows made of dots, banded sunset         | Brawlers, shooters, superheroes               | Dots stay on the screen while things move, so keep them small     |
| [Print](references/print.md)         | Woodblock: few inks, contour waves, paper grain        | Calm, strategy, sailing, folklore             | Low contrast by nature. The hero needs the one red                |
| [Pixel](references/pixel.md)         | 3D drawn at 216 rows in 32 colours                     | Retro action, top-down, dioramas              | Needs a palette made from this game                               |
| [Neon](references/neon.md)           | Dark bodies, bright edges, grid ground, striped sun    | Racing, rhythm, arcade, score attack          | Bodies all go dark, so edge colour is all that tells things apart |
| [One-bit](references/one-bit.md)     | Two colours, dither for the middle                     | Horror, puzzles, mystery, one strong idea     | Colour-coded items stop working. Use shape                        |
| [Retro](references/retro.md)         | 240 rows, wobbling vertices, near fog, dithered 15-bit | Horror, nostalgia, driving, walking           | Pretty at a distance, hard to aim in: check small targets         |

Lava, ice, swamp and glowing water are places, not styles. In three.js they pour
into any style but realistic: [liquids.md](references/liquids.md).

"Like" another game: match it to the nearest row, then list what differs, using
the parts in that file's **What makes it**. Take the parts, never the other game's
characters, logos or art.

Can't decide between two drawn styles? In three.js, wire `?look=` to the choice, capture the
same frame in both, and let the person choose from pictures.

## 2. Before you change anything

1. **Pick three frames of real play** from the player's camera: the usual view,
   the busiest one, and one facing the light. Give each a test hook
   (`playtest` → `references/diagnostics-contract.md`) so every capture is the same
   moment. Save them as the "before".
2. **Name the place and the hour**: "salt desert, low sun ahead, dust". Light
   direction, sky, palette and haze all follow from it. With no reference, get
   one first (`art-direction` §1).
3. **Write down the frame time** on the weakest target device.
4. **List what must stay readable**: player, enemies, pickups, hazards, and the
   colour each is known by.

## 3. Apply it

Read the style's file. **What makes it** is the style; the code is one way to get
there. Which way depends on the game:

- **three.js, a drawn style**: all eight share one module,
  [stylize.md](modules/stylize.md). Read [drawn.md](references/drawn.md) for the
  wiring and the tuning order, then the style's settings.
- **three.js, realistic**: twelve passes in a fixed order, each captured before the
  next. The code is [realism.md](modules/realism.md), or
  [webgpu-frame.md](modules/webgpu-frame.md) for `WebGPURenderer`.
- **Phaser and other 2D**: the art carries the style and the camera only finishes
  it. Follow the style's 2D section, and generate or redraw every sprite to the
  same list.
- **Another engine, or WebGPU**: build the **What makes it** list with that engine's
  materials and post passes, in the list's order, one capture per step.
- **A new game**: choose before the first asset. Put the style's **Assets** line in
  every generation prompt, so the art arrives in the style.
- **An existing game**: keep its models, levels and rules. Change light, materials
  and finish first, then replace only the art that still looks foreign. To make it look better in the
  style it has: `art-direction` → "7. Improving the look of an existing game".

One style for the whole game. In three.js don't run both modules on one scene: each
brings its own sky, light and finish.

## 4. Keep the game playable

- **The hero is the easiest thing to find.** Squint at the capture.
- **Threats, pickups and exits still tell apart** in play, moving, at the
  distance the player reacts. Go down the readability list in the final frame:
  each item keeps its known colour, or gets a shape, size or motion instead.
- **Nothing important is one tone from its background.**
- **The HUD is outside the frame** and stays sharp: in the DOM, or drawn after
  the frame. Re-check its contrast, since the backdrop changed, and restyle it to
  match (`game-ui`): a soft rounded panel over a 1-bit game is the giveaway.

## Done means

- [ ] The same three frames before and after, side by side, from the player's
      camera.
- [ ] Colours, light and sky are this game's own, not the preset's.
- [ ] Everything on the readability list found in under a second in a still
      capture, at play distance.
- [ ] Ten seconds of recorded motion: no crawling lines, swimming patterns, torn
      shadows, shimmer or pop.
- [ ] Everything that can spawn has been seen on screen in the new style.
- [ ] HUD and effects belong to the same picture.
- [ ] Frame time inside budget, measured on the weakest device.
- [ ] The final settings written to `art/LOOK.md` (`art-direction` §1), then `game-review`.

Where the liquids, paper grain and pixel palette come from:
[references/credits.md](references/credits.md).

# Pixel-art prompt templates

Exact prompt strings referenced by `make-pixel-art/SKILL.md`. Each recipe step in the
SKILL names them as placeholders (`$CHARACTER_STYLE_PROMPT`, `$LAYER1_SKY_PROMPT`,
etc.); paste the text inline. Keep the wording; append the game's ramp hexes and
key direction from `art/LOOK.md` (`direct-pixel-look` §5) to every prompt.

---

## Recipe 1 — character

```bash
CHARACTER_STYLE_PROMPT="Generate a single character only, centered in the frame on a plain white background. The character should be rendered in detailed 32-bit pixel art style (like PlayStation 1 / SNES era games). Include proper shading, highlights, and anti-aliased edges for a polished look. The character should have well-defined features, expressive details, and rich colors. Show in a front-facing or 3/4 view pose, standing idle, suitable for sprite sheet animation."

IMAGE_TO_PIXEL_PROMPT="Transform this character into detailed 32-bit pixel art style (like PlayStation 1 / SNES era games). IMPORTANT: Must be a FULL BODY shot showing the entire character from head to feet. Keep the character centered in the frame on a plain white background. Include proper shading, highlights, and anti-aliased edges for a polished look. The character should have well-defined features, expressive details, and rich colors. Show in a front-facing or 3/4 view pose, standing idle, suitable for sprite sheet animation. Maintain the character's key features, colors, and identity while converting to pixel art."
```

---

## Recipe 4 — backgrounds

The character's environment is keyed off the `<character_desc>` placeholder.
Layers 2 and 3 are image edits that reference the prior layers.

```bash
LAYER1_SKY_PROMPT="Create the SKY/BACKDROP layer for a side-scrolling pixel art game parallax background. This is for a character: <character_desc>. Create an environment that fits this character's world. This is the FURTHEST layer - only sky and very distant elements (distant mountains, clouds, horizon). Style: Pixel art, 32-bit retro game aesthetic. Wide panoramic scene."

LAYER2_MID_PROMPT="Create the MIDDLE layer of a 3-layer parallax background for a side-scrolling pixel art game. I've sent you images of: 1) the character, 2) the sky layer already created. Create the character's ICONIC/CANONICAL location from their story, home village, famous landmarks, signature battlegrounds. Elements should fill the frame from middle down to bottom. Style: Pixel art matching the other images. IMPORTANT: Use a transparent background so this layer can overlay the others."

LAYER3_FG_PROMPT="Create the FOREGROUND layer of a 3-layer parallax background for a side-scrolling pixel art game. I've sent you images of: 1) the character, 2) the sky layer, 3) the middle layer. Create the closest foreground elements (ground, grass, rocks, platforms) that complete the scene. Style: Pixel art matching the other images. IMPORTANT: Use a transparent background so this layer can overlay the others."

ISO_MAP_PROMPT="Create a large, detailed top-down isometric pixel art game world map for a character: <character_desc>. Do not place the character on the map. Style: Classic RPG top-down map, 3/4 overhead perspective. Include: winding dirt/stone paths connecting areas, a small body of water, a few buildings or structures that fit the character's world, rocky areas or hills, various terrain types. Single large continuous map image (NOT tiled, NOT a tileset). Complete explorable game world viewed from above. Detailed 32-bit pixel art style. Fill the entire image with map content, no empty borders."
```

---

## Recipe 5 — animated FX (explosion on pure black)

```bash
EXPLOSION_PROMPT="A single fiery explosion fireball erupting in the dead center of the frame on a SOLID PURE BLACK background. Bright orange, yellow and white flames burst outward then dissipate. Completely static locked-off camera, no camera movement, no smoke, no grey haze, no debris, no text. Pure black everywhere except the central fireball."
```

---

## Recipe 6 — ability/spell FX boards (4×3, 12 frames)

Fill `<effect_desc>`, the three beat slots and `<hexes>` per effect. Energy
art stays on black; for smoke, debris or liquid swap the matte sentence to
`flat solid #00FF00` (`#FF00FF` when the effect itself is green). Directional
effects point RIGHT.

```bash
FX_BOARD_PROMPT="A sprite sheet of ONE game spell effect: <effect_desc>. Exactly 12 consecutive animation frames arranged in a 4-column by 3-row grid, read left to right, top to bottom. Every cell shows the effect at the SAME centre and the SAME scale, filling about 60% of the cell. Frames 1-3 anticipation: <beat>. Frames 4-8 peak: <beat>. Frames 9-12 decay: <beat>. If the effect has a direction it points to the RIGHT. Palette: <hexes>. Crisp pixel-art game VFX, sharp edges, no motion blur, no glow bleeding outside the shape. Flat SOLID PURE BLACK background in every cell. No grid lines, no cell borders, no labels, no numbers, no text, no characters, no ground shadow."
```

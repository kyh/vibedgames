# Art direction

A ruined colosseum in the sky over a lake of lava, in late warm sun. Painted characters in real light: hard shadows, worn stone and little neon. Everything is original. References teach quality, never designs.

## Light and color

- One warm sun low over the arena, cool blue fill and a faint cool rim. Shadows are hard and fall the same way everywhere.
- `src/fx/finish.ts` ends the picture: a film curve that is cool in the shade, warm in the sun and rolls off to white. Only what is brighter than sunlit stone glows.
- White-hot is for the moment of contact. A spell keeps its color in its edges and embers, not in a fog of light.
- Great spells darken the day for a moment. They never hide a fighter, the crosshair or a marked place.

## The arena

The floor has four quarters, each with its own stone: ivory colonnade, clay gate, mossy guardians and dusk obelisks with light in their cuts. The stands behind repeat them, so the color tells you where you face. Violet crystals in the middle break, stone pillars don't.

- All ruins are one geometry with one material. Light and shadow that do not move are baked into `public/shade.bin`.
- The floor carries inlays, puddles that mirror the world, and the glow of the edge as it falls.
- Haze grows with distance, so fighters stand out against the far side.

## Fighters

Each must be known from behind by shape and one color: Cael by silver hair, an ivory jacket and a teal scarf, Varr by red hair and bronze shoulders, Iria by white sleeves and ice blue, Sola by gold and dark curls, Ren by green robes, Nyx by black and violet. A narrow dark edge holds them off the stone. See the [motion notes](MOTION.md).

## Spells

A spell reads in this order: where it will land, who casts it, the moment it strikes, what it leaves.

- Each fighter has one matter: Cael cut light and steel, Varr molten slabs, Iria ice, Sola sunlight and glass, Ren wind drawn as ink, Nyx dusk, feathers and smoke. No two abilities share an effect, an icon or a pose.
- The matter is solid and lit. Slabs break out of the floor, stand for a while, cast shadows and sink.
- A wind-up gathers at the hands, the strike is the brightest frame, and what is left cools down.
- A hit shows on the victim: a flash on the body, sparks along the push, then burn, chill or shock on the skin. A death belongs to the element that caused it.
- A mark on the ground is a light line next to a dark one in the spell's color, so one of them shows on any stone. A hair line closes in and meets it as the blow falls. Your own marks are fainter than the ones that threaten you.

## The screen

Painted portraits, ink outlines and hand lettering. The clock and compass are at the top, health at the lower left, the spells at the lower right, and the middle is clear. On phones health moves to the top and the icons sit under the right thumb.

## Two tiers

Touch devices draw straight to the screen, without glow, mirror or motion blur, with a smaller shadow map. Fighters and ruins lose triangles with distance, by less than a pixel, and are left out when out of view (`src/silhouette.ts`, `raise` in `src/world/ruins.ts`). Under load the desktop drops the mirror first, then resolution, then detail on distant opponents. It never touches the HUD or the simulation.

Reduced motion stops shake, flashes, drifting clouds and dust. Marks, warnings and the falling floor stay.

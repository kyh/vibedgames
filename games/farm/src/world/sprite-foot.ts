import type { DecoDef, WorldMapSprite } from "./worldmap.ts";

export const spriteFoot = (s: WorldMapSprite, def: DecoDef) => ({
  x: s.x + (def.fw / 2 - def.ox) * s.sx,
  y: s.y - def.oy * s.sy + Math.max(0, def.fh * s.sy),
});

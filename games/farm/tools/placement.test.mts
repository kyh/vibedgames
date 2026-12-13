import assert from "node:assert/strict";
import { test } from "node:test";
import island from "../public/assets/map.json" with { type: "json" };
import { TILE } from "../src/config.ts";
import { spriteFoot } from "../src/world/sprite-foot.ts";
import { layerByName, parseWorldMap } from "../src/world/worldmap.ts";

test("mirrored and scaled props sort and collide at their visible base", () => {
  const def = { fh: 34, fps: 6, frames: 1, fw: 32, ox: 0, oy: 0 };
  const s = { layer: "Assets_1", speed: 1, sprite: "tree", sx: -1, sy: 1, x: 477, y: 233 };
  assert.deepEqual(spriteFoot(s, def), { x: 461, y: 267 });
  assert.deepEqual(spriteFoot({ ...s, sx: 0.5, sy: 0.5 }, def), { x: 485, y: 250 });
  assert.deepEqual(spriteFoot({ ...s, sy: -1 }, def), { x: 461, y: 233 });
});

test("landmarks and animated sprites fit inside the camera bounds", () => {
  const map = parseWorldMap(island);
  const buildings = layerByName(map, "building");
  assert.ok(buildings);

  for (const [i, v] of buildings.grid.entries()) {
    if (v < 0) {
      continue;
    }

    const x = i % map.w;
    const y = Math.floor(i / map.w);
    assert.ok(x > 0 && y > 0 && x < map.w - 1 && y < map.h - 1, `cut building at ${x},${y}`);
  }

  for (const s of map.sprites) {
    const def = map.deco[s.sprite];
    assert.ok(def);
    const foot = spriteFoot(s, def);
    const halfWidth = Math.abs(def.fw * s.sx) / 2;
    assert.ok(foot.x - halfWidth >= 0 && foot.x + halfWidth <= map.w * TILE, s.sprite);
    assert.ok(foot.y - Math.abs(def.fh * s.sy) >= 0 && foot.y <= map.h * TILE, s.sprite);
  }
});

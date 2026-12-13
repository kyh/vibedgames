import assert from "node:assert/strict";
import { test } from "node:test";
import { SEASONS } from "../src/data/calendar";
import type { Season } from "../src/data/calendar";
import { FISH, FISH_IDS, localCatch, rollFish } from "../src/data/fish";
import type { FishId, FishingSpot } from "../src/data/fish";
import { BAR_H, reelLayout } from "../src/render/fishing-layout";
import { hotbarGrid } from "../src/render/hotbar-layout";
import { hintFor } from "../src/ui/action-hints";
import { fishingSpotAt } from "../src/world/regions";
import { World } from "../src/world/world";

// Sample each equal-sized slice of the random interval once for repeatable
// odds checks, including rare catches at both ends of the skill curve.
const tally = (spot: FishingSpot, season: Season, level: number) => {
  const counts = new Map<FishId, number>();
  for (let i = 0; i < 2048; i += 1) {
    const fish = rollFish(season, level, () => (i + 0.5) / 2048, spot);
    counts.set(fish.id, (counts.get(fish.id) ?? 0) + 1);
  }
  return counts;
};

test("fishing spots improve the local catch without locking journal entries", () => {
  for (const season of SEASONS) {
    const eligible = FISH_IDS.filter((id) => {
      const { seasons } = FISH[id];
      return seasons === "all" || seasons.includes(season);
    });
    for (const level of [0, 10]) {
      const ordinary = tally("valley", season, level);
      for (const spot of ["lake", "cove"] as const) {
        const local = tally(spot, season, level);
        assert.deepEqual([...local.keys()], eligible);
        for (const fish of localCatch(spot, season)) {
          assert.ok((local.get(fish.id) ?? 0) > (ordinary.get(fish.id) ?? 0), fish.id);
        }
      }
    }
  }
});

test("rod hints reflect the season and the bobber's destination", () => {
  const world = new World();
  const cast = (tx: number, ty: number, day: number) =>
    hintFor({
      amHost: true,
      canCharge: 40,
      day,
      energy: 100,
      hasPickaxe: true,
      item: { kind: "tool", tool: "rod" },
      tx,
      ty,
      world,
    }) ?? "";
  assert.equal(fishingSpotAt(115, 17), "lake");
  assert.equal(fishingSpotAt(145, 72), "cove");
  assert.match(cast(115, 17, 29), /Rainbow Trout/u);
  assert.doesNotMatch(cast(115, 17, 1), /Rainbow Trout/u);
  assert.match(cast(145, 72, 29), /Pufferfish/u);
  assert.doesNotMatch(cast(145, 72, 85), /Pufferfish/u);
  assert.equal(cast(30, 30, 85), "Cast into the water");
});

test("the fishing meter and prompt fit between the HUD and hotbar after resizing", () => {
  const safe = { bottom: 8, left: 0, right: 0, top: 0 };
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [480, 320],
    [668, 375],
    [1366, 768],
  ] as const) {
    const { scale, x, y } = reelLayout(width, height, safe, false);
    const { slot, rows } = hotbarGrid(width - 24, 48, 4);
    const hotbarTop = height - safe.bottom - 10 - rows * (slot + 4);
    assert.ok(x > width / 2 && x + 56 * scale <= width - safe.right);
    assert.ok(y >= safe.top + 84);
    assert.ok(y + (BAR_H + 28) * scale + 18 < hotbarTop);
  }
});

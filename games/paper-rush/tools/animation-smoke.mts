import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { analyzePoses } from "@vibedgames/animation-lab";
import { heroClips } from "../src/hero-clips.ts";
import { preloadHeroes } from "../src/models.ts";
import { heroes, heroIds } from "../src/roster.ts";

test("hero clips keep joint speeds, wrist angles and planted feet within limits", async () => {
  await preloadHeroes(async (url) => new Uint8Array(await readFile(url)).buffer);

  for (const hero of heroIds) {
    const { clips } = heroClips(hero, 0);

    for (const clip of clips) {
      const { id, duration, profile } = clip;
      const label = `${heroes[hero].name} ${id}`;
      const count = Math.ceil(duration * 120);
      const poses = Array.from({ length: count + 1 }, (_, i) => clip.seek(duration * (i / count)));
      const checks = analyzePoses(poses, duration, profile);
      assert.deepEqual(
        checks.filter((f) => f.status === "fail"),
        [],
        label,
      );

      if (profile.gait) {
        const planted = checks.filter((f) => f.check === "foot-sliding" && f.status === "pass");
        assert.equal(planted.length, 2, label);
      }
    }
  }
});

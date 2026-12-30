import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { heroClips } from "../src/hero-clips.ts";
import { BufferAttribute, BufferGeometry, SkinnedMesh, Vector3 } from "three";
import { createHero, preloadHeroes } from "../src/models.ts";
import { heroes, heroIds } from "../src/roster.ts";
import type { Hero } from "../src/roster.ts";

const directions = new Set(["strafe", "run"]);

const checkSkin = (hero: Hero) => {
  const { root, clips } = heroClips(hero, 0);
  const label = heroes[hero].name;
  const mesh = root.getObjectByName(label.toLowerCase());
  assert.ok(mesh instanceof SkinnedMesh && mesh.geometry instanceof BufferGeometry);
  assert.equal(mesh.skeleton.bones.length, 52);
  const rival = createHero(hero, 1).root.getObjectByName(mesh.name);
  assert.ok(rival instanceof SkinnedMesh);
  assert.equal(rival.geometry, mesh.geometry);
  assert.notEqual(rival.skeleton, mesh.skeleton);
  assert.notEqual(rival.skeleton.bones[0], mesh.skeleton.bones[0]);
  const geo = mesh.geometry;
  const index = geo.getIndex();
  const position: unknown = geo.getAttribute("position");
  assert.ok(position instanceof BufferAttribute);
  assert.ok(index);

  const original = Array.from({ length: position.count }, (_, i) =>
    new Vector3().fromBufferAttribute(position, i),
  );

  const posed = original.map((v) => v.clone());

  const distances = (vertices: Vector3[], i: number) => {
    const v = vertices[index.getX(i)];
    const w = vertices[index.getX(i % 3 === 2 ? i - 2 : i + 1)];

    if (!v || !w) {
      throw new Error("Invalid triangle index");
    }

    return v.distanceTo(w);
  };

  const rest = Array.from({ length: index.count }, (_, i) => distances(original, i));

  for (const clip of clips.filter((c) => directions.has(c.id))) {
    for (const time of [0.125, 0.375, 0.625, 0.875]) {
      clip.seek(clip.duration * time);
      root.updateMatrixWorld(true);
      mesh.skeleton.update();

      for (const [i, point] of posed.entries()) {
        mesh.getVertexPosition(i, point);
      }

      let stretch = 0;

      for (const [i, base] of rest.entries()) {
        stretch = Math.max(stretch, distances(posed, i) - base);
      }

      assert.ok(stretch < 0.15, `${label} ${clip.id} stretched an edge by ${stretch} m`);
    }
  }
};

test("running and strafing keep the skin attached to the correct limb", async () => {
  await preloadHeroes(async (url) => new Uint8Array(await readFile(url)).buffer);

  for (const hero of heroIds) {
    checkSkin(hero);
  }
});

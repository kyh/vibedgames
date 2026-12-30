import assert from "node:assert/strict";
import { test } from "node:test";
import { DoubleSide, Raycaster, ShaderMaterial, Vector3 } from "three";
import { lotusGate } from "../src/landmarks.ts";
import { courts } from "../src/map.ts";
import { eye } from "../src/motion.ts";
import { Sheets } from "../src/sheets.ts";
import { Match } from "../src/sim.ts";

test("Bloom's double jump keeps the camera clear of the temple gates and shrine roof", () => {
  const court = courts.find(({ id }) => id === "lotus");
  assert.ok(court);
  const pages = new Sheets();
  lotusGate(pages, court.boxes);
  const temple = pages.build(new ShaderMaterial({ side: DoubleSide }));
  const ray = new Raycaster();

  for (const jump of [1, 29]) {
    const match = new Match(2, 371, court);
    const previous = new Vector3().copy(eye(match.player));

    for (let frame = 1; frame <= 135; frame += 1) {
      match.step(1 / 60, {
        ability: false,
        fire: false,
        forward: frame <= 99 ? 1 : 0,
        jump: frame === jump,
        pitch: 0,
        reload: false,
        right: jump === 29 && frame < 23 ? -0.58 : 0,
        shift: frame === jump + 22,
        yaw: 0,
      });
      const current = new Vector3().copy(eye(match.player));
      const direction = current.clone().sub(previous);

      if (direction.lengthSq() > 0) {
        ray.far = direction.length() + 0.05;
        ray.set(previous, direction.normalize());
        assert.equal(
          ray.intersectObject(temple).length,
          0,
          `Jump ${jump} clipped art at frame ${frame}`,
        );
      }

      previous.copy(current);
    }
  }

  temple.geometry.dispose();
  temple.material.dispose();
});

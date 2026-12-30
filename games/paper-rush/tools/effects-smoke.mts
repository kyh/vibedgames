import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { BufferAttribute, BufferGeometry, Mesh, Scene, Vector3 } from "three";
import { ability, fire, shift } from "../src/combat.ts";
import { Effects } from "../src/effects.ts";
import { createHero, createWeapon, preloadHeroes } from "../src/models.ts";
import { Match, heroIds } from "../src/sim.ts";

const step = 1 / 60;

test("all 20 powers and 10 weapons emit finite ink, and rematches clear the scene", () => {
  const scene = new Scene();
  const effects = new Effects(scene);
  const children = [...scene.children];

  for (const hero of heroIds) {
    for (const action of [shift, ability, fire]) {
      const match = new Match(hero, 371);
      action(match, match.player);

      for (const event of match.events) {
        effects.event(match, event);
      }

      effects.update(match, step);
      let vertices = 0;

      for (const part of scene.children) {
        if (part instanceof Mesh && part.visible) {
          assert.ok(part.geometry instanceof BufferGeometry);
          const position: unknown = part.geometry.getAttribute("position");
          assert.ok(position instanceof BufferAttribute);
          const count = Math.min(position.count, part.geometry.drawRange.count);

          for (let i = 0; i < count; i += 1) {
            assert.ok(Number.isFinite(position.getX(i) + position.getY(i) + position.getZ(i)));
          }

          vertices += count;
        }
      }

      assert.ok(vertices > 0);
      effects.reset();
      assert.ok(scene.children.every((part) => !part.visible));
      assert.deepEqual(scene.children, children);
    }
  }
});

test("early fire cancels the draw and low motion uses a small stationary flash", () => {
  for (const hero of heroIds) {
    const weapon = createWeapon(hero);
    const muzzle = weapon.root.getObjectByName("muzzle");
    assert.ok(muzzle);

    for (const reduced of [false, true]) {
      weapon.draw();
      const previous = new Vector3();

      for (let tick = 0; tick < 6; tick += 1) {
        weapon.update(step, 0, false, 1 - tick / 9, 0, 0, undefined, reduced);
        const position = muzzle.getWorldPosition(new Vector3());

        if (tick === 0) {
          assert.ok(muzzle.visible);

          if (reduced) {
            assert.equal(muzzle.rotation.z, 0);
            assert.ok(muzzle.scale.x < 0.3);
          }
        } else {
          assert.ok(position.distanceTo(previous) < 0.05);
        }

        previous.copy(position);
      }

      assert.ok(!muzzle.visible);
    }
  }
});

test("an airborne bot cannot carry its pose into the next life", async () => {
  await preloadHeroes(async (url) => new Uint8Array(await readFile(url)).buffer);
  const actor = createHero(1, 1);

  const pose = () => {
    actor.root.updateMatrixWorld();
    const result: number[] = [];
    actor.root.traverse((part) => result.push(...part.matrixWorld.elements));

    return result;
  };

  const standing = pose();

  for (let i = 0; i < 60; i += 1) {
    actor.update(step, 7, true, 0, 0);
  }

  actor.reset();
  actor.update(0, 0, false, 0, 0);
  assert.deepEqual(pose(), standing);
});

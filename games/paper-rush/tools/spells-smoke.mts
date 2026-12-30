import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { Scene, Vector3 } from "three";
import { ability, shift } from "../src/combat.ts";
import { Effects } from "../src/effects.ts";
import { InkBatch } from "../src/ink-effects.ts";
import { createHero, createWeapon, preloadHeroes } from "../src/models.ts";
import { chest, eye } from "../src/motion.ts";
import { Actor } from "../src/roster.ts";
import { heroIds, Match } from "../src/sim.ts";
import { ribbon, spells } from "../src/spell-effects.ts";

const step = 1 / 60;

test("every power draws from the casting hand and respects low motion and rematches", () => {
  const effects = new Effects(new Scene());
  const { powers } = effects;
  const { mesh } = powers.foreground;

  for (const hero of heroIds) {
    const weapon = createWeapon(hero);

    for (const action of [shift, ability]) {
      const match = new Match(hero, 371);
      const { player } = match;
      action(match, player);

      for (const event of match.events) {
        effects.event(match, event);
      }

      for (let frame = 0; frame <= 8; frame += 1) {
        weapon.update(step, 0, false, 0, 0, 1 - frame / 24, player);
        powers.hand(player, weapon.seal, step, false);
        effects.update(match, step);
      }

      assert.equal(mesh.visible, true);
      const { count } = mesh.geometry.drawRange;
      const positions = mesh.geometry.getAttribute("position");
      assert.ok(count > 0 && count < positions.count);
      const hand = weapon.seal.getWorldPosition(new Vector3());
      assert.deepEqual(powers.socket(player.id), hand);

      for (let i = 0; i < count; i += 1) {
        const p = new Vector3().fromBufferAttribute(positions, i);
        assert.ok(Number.isFinite(p.lengthSq()) && p.z < -0.05);
      }

      powers.hand(player, weapon.seal, step, true);
      assert.equal(mesh.visible, false);
      effects.reset();
      powers.hand(player, weapon.seal, 0, false);
      assert.equal(mesh.visible, false);
    }
  }
});

test("a chain starts at the posed knuckle and expires without adding new batches", async () => {
  await preloadHeroes(async (url) => new Uint8Array(await readFile(url)).buffer);
  const actor = new Actor(3, 7);
  const rig = createHero(actor.hero, actor.team);
  const hand = rig.root.getObjectByName("LeftHandMiddle1");
  assert.ok(hand);
  const effects = new Effects(new Scene());
  const { powers } = effects;
  const batch = new InkBatch(1500);
  const arc = ribbon();
  const target = { x: 2, y: 1.19, z: -15 };
  const observer = new Actor(0, 2);
  powers.bind(actor.id, hand);
  powers.emit(actor, "ability");
  arc.emit(actor, chest(actor), target, spells[7].tint, powers.socket(actor.id));
  rig.root.position.copy(actor);
  rig.root.rotation.y = actor.yaw;
  actor.ability = 7.86;
  rig.update(step, 0, false, 0, 0, actor);
  powers.draw(step, false);
  batch.begin(eye(observer), 0, 0);
  arc.update(batch, step, false);
  batch.finish();
  const { geometry } = batch.mesh;
  const first = new Vector3().fromBufferAttribute(geometry.getAttribute("position"), 0);
  assert.ok(first.distanceTo(hand.getWorldPosition(new Vector3())) < 0.0001);
  arc.update(batch, 1, false);
  batch.begin(eye(observer), 0, 0);
  arc.update(batch, 0, false);
  batch.finish();
  assert.equal(batch.mesh.visible, false);
  assert.equal(batch.mesh.geometry, geometry);
});

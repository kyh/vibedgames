import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { BITE_WINDUP, GRID, HEAD_START, PIECES, SEATS, WOLVES } from "../src/shared/constants.ts";
import { MID, TILE, at, makeField } from "../src/sim/map.ts";
import { huntersAmong, seatRound } from "../src/sim/match.ts";
import { clearLine, eyesOf, sees } from "../src/sim/sight.ts";
import { World, newUnit } from "../src/sim/world.ts";
import { playRound } from "./match.mts";

const HUNT = HEAD_START + 1;

const yard = () => {
  const world = new World(1, 0);
  world.field.tiles.fill(TILE.grass);
  const sheep = newUnit("s", "S", "sheep", 0, false);
  const wolf = newUnit("w", "W", "wolf", 0, false);
  world.units.set("s", sheep).set("w", wolf);
  Object.assign(sheep, { gold: 100, x: 12.5, y: 12.5 });
  Object.assign(wolf, { gold: 100, x: 50, y: 50 });

  return { sheep, wolf, world };
};

const kinds = (world: World) => world.drain().map((e) => e.type);

describe("the gap rule", () => {
  it("lets a sheep through one tile and stops a wolf", () => {
    const { sheep, wolf, world } = yard();
    world.build(sheep, "bale", 14, 11, 1);
    world.build(sheep, "bale", 14, 14, 2);
    Object.assign(sheep, { x: 12.5, y: 13.5 });
    world.move(sheep, 6, 0);
    assert.ok(sheep.x > 17);
    Object.assign(wolf, { x: 11, y: 13.5 });
    world.move(wolf, 6, 0);
    assert.ok(wolf.x < 13.2);
  });

  it("lets only sheep walk through a hollow", () => {
    const { sheep, wolf, world } = yard();
    world.build(sheep, "hollow", 14, 12, 1);
    Object.assign(sheep, { x: 13.4, y: 13 });
    world.move(sheep, 4, 0);
    assert.ok(sheep.x > 17);
    Object.assign(wolf, { x: 11, y: 13 });
    world.move(wolf, 6, 0);
    assert.ok(wolf.x < 13.2);
  });
});

describe("building", () => {
  it("spends acorns and refuses a taken tile", () => {
    const { sheep, world } = yard();
    assert.ok(world.build(sheep, "bale", 14, 12, 1));
    assert.equal(sheep.gold, 100 - PIECES.bale.cost);
    assert.equal(world.refusal(sheep, "post", 14, 12, 2), "blocked");
    assert.equal(world.refusal(sheep, "post", 40, 12, 2), "too far");
  });

  it("nudges the builder out of a piece on their own spot, the way they face", () => {
    const { sheep, world } = yard();
    sheep.face = 0;
    world.build(sheep, "bale", 12, 12, 1);
    assert.ok(world.unstick(sheep));
    assert.ok(sheep.x > 14);
    assert.ok(world.fits(sheep, sheep.x, sheep.y));
  });
});

const corner = (world: World) => {
  const { sheep, wolf } = { sheep: world.units.get("s"), wolf: world.units.get("w") };
  assert.ok(sheep && wolf);
  Object.assign(wolf, { x: 14.6, y: 12.5 });
  assert.ok(world.bite(wolf, Math.PI, HUNT));

  return sheep;
};

describe("bites", () => {
  it("catches a sheep in reach once the wind-up ends", () => {
    const { world } = yard();
    const sheep = corner(world);
    world.step(HUNT + BITE_WINDUP / 2, 0.01);
    assert.equal(sheep.puff, false);
    world.step(HUNT + BITE_WINDUP + 0.01, 0.01);
    assert.equal(sheep.puff, true);
  });

  it("misses a sheep that slips behind a tree", () => {
    const { world } = yard();
    const sheep = corner(world);
    world.field.tiles[at(13, 12)] = TILE.tree;
    world.drain();
    world.step(HUNT + BITE_WINDUP + 0.01, 0.01);
    assert.equal(sheep.puff, false);
    assert.ok(kinds(world).includes("miss"));
  });

  it("misses a sheep that gets out of reach", () => {
    const { world } = yard();
    const sheep = corner(world);
    sheep.x -= 3;
    world.step(HUNT + BITE_WINDUP + 0.01, 0.01);
    assert.equal(sheep.puff, false);
  });
});

describe("rescues and the end", () => {
  it("frees a puff a free sheep touches, and ends when none is free", () => {
    const { sheep, world } = yard();
    const friend = newUnit("f", "F", "sheep", 0, false);
    world.units.set("f", friend);
    Object.assign(friend, { puff: true, x: MID, y: MID });
    Object.assign(sheep, { x: MID + 0.5, y: MID });
    world.step(HUNT, 0.01);
    assert.equal(friend.puff, false);
    assert.equal(sheep.saves, 1);
    Object.assign(friend, { puff: true });
    Object.assign(sheep, { puff: true });
    world.step(HUNT + 1, 0.01);
    assert.equal(world.win, "wolf");
  });

  it("gives the flock the round at the bell", () => {
    const { world } = yard();
    world.step(world.endAt, 0.01);
    assert.equal(world.win, "sheep");
  });
});

describe("sight", () => {
  it("is blocked by trees", () => {
    const { sheep, wolf, world } = yard();
    Object.assign(wolf, { x: 18.5, y: 12.5 });
    assert.ok(sees(world, eyesOf(world, "wolf", HUNT), "wolf", sheep, HUNT));
    world.field.tiles[at(15, 12)] = TILE.tree;
    assert.equal(clearLine(world.field, 18.5, 12.5, 12.5, 12.5), false);
    assert.equal(sees(world, eyesOf(world, "wolf", HUNT), "wolf", sheep, HUNT), false);
  });
});

describe("the meadow and the seats", () => {
  it("is the same for a seed and open at the pen and every spawn", () => {
    assert.deepEqual(makeField(9).tiles, makeField(9).tiles);

    for (let seed = 1; seed < 40; seed += 1) {
      const world = new World(seed, 0);
      seatRound(world, [], 0);
      assert.equal(world.units.size, SEATS);
      assert.equal([...world.units.values()].filter((u) => u.team === "wolf").length, WOLVES);
      assert.ok(world.field.tiles.length === GRID * GRID);

      for (const u of world.units.values()) {
        assert.ok(world.fits(u, u.x, u.y), `seed ${seed} ${u.id}`);
      }
    }
  });

  it("shares the hunt between people", () => {
    assert.equal(huntersAmong(1, 1), 0);
    assert.equal(huntersAmong(1, 2), 1);
    assert.equal(huntersAmong(6, 1), 2);
    assert.equal(huntersAmong(9, 1), 3);
  });
});

describe("a whole round", () => {
  it("ends, with catches and nobody stuck in a wall", () => {
    const round = playRound(4);
    assert.ok(round.win);
    assert.ok(round.catches > 0);
    assert.ok(round.stuck < 5);
  });
});

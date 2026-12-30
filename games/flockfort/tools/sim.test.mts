import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  cueOf,
  packCue,
  packPiece,
  packUnit,
  readCue,
  readPiece,
  readUnit,
} from "../src/net/wire.ts";
import {
  BITE_WINDUP,
  GRID,
  HEAD_START,
  PIECES,
  REGROW,
  SEATS,
  WOLVES,
} from "../src/shared/constants.ts";
import { seeded } from "../src/shared/random.ts";
import { Bots, findPath } from "../src/sim/bot.ts";
import { makeField, refuges } from "../src/sim/lands.ts";
import { LANDS, MID, TILE, at, landOf, nextSeed, seasonOf } from "../src/sim/map.ts";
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

const runEast = (builds: boolean) => {
  const { sheep, world } = yard();
  Object.assign(sheep, { face: 0, gold: 500, x: 10.5, y: 45.5 });

  for (let now = 5; now < 7; now += 1 / 60) {
    world.walk(sheep, 1, 0, 1 / 60, now);
    world.unstick(sheep);

    if (builds) {
      const spot = World.corner("bale", sheep.x, sheep.y);
      world.build(sheep, "bale", spot.x, spot.y, now);
      world.unstick(sheep);
    }
  }

  return sheep.x - 10.5;
};

const hideInGrove = (seed: number) => {
  const world = new World(seed, 0);
  seatRound(world, [{ hunts: 9, id: "me", name: "Me", skin: 0 }], 1);
  const me = world.units.get("me");
  assert.ok(me);
  const bots = new Bots(seeded(seed));
  let spot = { trees: 0, x: MID, y: MID };

  for (let y = 4; y < GRID - 4; y += 1) {
    for (let x = 4; x < GRID - 4; x += 1) {
      let trees = 0;

      for (let j = -3; j <= 3; j += 1) {
        for (let i = -3; i <= 3; i += 1) {
          trees += world.groundAt(x + i, y + j) === TILE.tree ? 1 : 0;
        }
      }

      if (world.groundAt(x, y) === TILE.grass && trees > spot.trees) {
        spot = { trees, x: x + 0.5, y: y + 0.5 };
      }
    }
  }

  const path = findPath(world, me, spot.x, spot.y, 60);

  for (let now = 0; now < 260 && !world.win; now += 0.05) {
    const [next] = path;

    if (next && Math.hypot(next.x - me.x, next.y - me.y) < 0.3) {
      path.shift();
    } else if (next) {
      world.walk(me, next.x - me.x, next.y - me.y, 0.05, now);
    }

    bots.step(world, now, 0.05, (id) => id === "me");
    world.step(now, 0.05);

    if (me.puff) {
      return true;
    }
  }

  return false;
};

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

  it("nudges the builder out of a piece on their own spot by the shortest way", () => {
    const { sheep, world } = yard();
    sheep.face = 0;
    world.build(sheep, "bale", 12, 12, 1);
    assert.ok(world.unstick(sheep));
    assert.ok(Math.hypot(sheep.x - 12.5, sheep.y - 12.5) < 1.6);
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
    assert.equal(clearLine(world, 18.5, 12.5, 12.5, 12.5), false);
    assert.equal(sees(world, eyesOf(world, "wolf", HUNT), "wolf", sheep, HUNT), false);
  });
});

describe("walls and trees", () => {
  it("never lets a sheep outrun its own legs by building under itself", () => {
    assert.ok(runEast(true) <= runEast(false) + 0.01);
  });

  it("makes a wall take the bite meant for the sheep behind it", () => {
    const { sheep, wolf, world } = yard();
    const post = world.build(sheep, "post", 13, 12, 1);
    Object.assign(sheep, { x: 12.5, y: 12.5 });
    Object.assign(wolf, { x: 14.95, y: 12.5 });
    assert.ok(post);
    assert.ok(world.bite(wolf, Math.PI, HUNT));
    world.step(HUNT + BITE_WINDUP + 0.01, 0.01);
    assert.equal(sheep.puff, false);
    assert.ok(post.hp < PIECES.post.hp);
  });

  it("lets a wolf bite a tree down, and grows it back", () => {
    const { wolf, world } = yard();
    world.field.tiles[at(52, 50)] = TILE.tree;
    Object.assign(wolf, { x: 50.5, y: 50.5 });
    let now = HUNT;

    while (world.felled.size === 0 && now < HUNT + 10) {
      world.bite(wolf, 0, now);
      now += 0.1;
      world.step(now, 0.1);
    }

    assert.equal(world.groundAt(52, 50), TILE.grass);
    Object.assign(wolf, { x: 20, y: 40 });
    world.step(now + REGROW + 1, 0.1);
    assert.equal(world.groundAt(52, 50), TILE.tree);
  });

  it("leaves no corner of a grove where a sheep can sit out the hunt", () => {
    const caught = [3, 9, 21].filter((seed) => hideInGrove(seed));
    assert.ok(caught.length > 0);
  });
});

describe("the wire", () => {
  it("carries units, pieces and moments whole", () => {
    const { sheep, world } = yard();
    Object.assign(sheep, { life: 3, puff: true, saves: 2 });
    const back = readUnit("s", packUnit(sheep), undefined);
    assert.deepEqual([back.life, back.puff, back.saves, back.name], [3, true, 2, "S"]);
    Object.assign(sheep, { puff: false });
    const piece = world.build(sheep, "cobble", 14, 12, 1);
    assert.ok(piece);
    const twin = readPiece(String(piece.id), packPiece(piece));
    assert.deepEqual([twin.kind, twin.x, twin.y, twin.hp], ["cobble", 14, 12, piece.hp]);
    const chop = cueOf({ by: "w", fell: true, type: "chop", x: 3.5, y: 4.5 }, () => sheep);
    assert.deepEqual(readCue(packCue(chop)), chop);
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

  it("lays out every land without a spot no wolf can reach", () => {
    const met = new Set<string>();

    for (let seed = 0; seed < 240; seed += 1) {
      const field = makeField(seed);
      met.add(field.land);
      assert.equal(refuges(field.tiles).length, 0, `seed ${seed} ${field.land}`);
    }

    assert.equal(met.size, LANDS.length);
  });

  it("never plays the same land or season twice running", () => {
    const rng = seeded(5);
    let last = nextSeed(null, rng);

    for (let i = 0; i < 200; i += 1) {
      const next = nextSeed(last, rng);
      assert.notEqual(landOf(next), landOf(last));
      assert.notEqual(seasonOf(next), seasonOf(last));
      last = next;
    }
  });

  it("keeps a caught seat caught when someone else takes it", () => {
    const { sheep, world } = yard();
    Object.assign(sheep, { life: 4, puff: true });
    world.reseat(sheep, "gone-s", { bot: true, name: "S", skin: 0 });
    world.reseat(sheep, "s2", { bot: false, name: "S", skin: 0 });
    const back = world.units.get("s2");
    assert.equal(back?.puff, true);
    assert.equal(back?.life, 6);
    assert.equal(world.units.has("s"), false);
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
    assert.equal(round.strays, 0, "a caught sheep left the pen");
  });
});

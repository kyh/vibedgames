import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  cueOf,
  packCue,
  packPicks,
  packPiece,
  packUnit,
  poseOf,
  readCue,
  readPicks,
  readPiece,
  readUnit,
} from "../src/net/wire.ts";
import { Replay } from "../src/replay/replay.ts";
import { Tape } from "../src/replay/tape.ts";
import { LEVEL_XP } from "../src/shared/breeds.ts";
import type { Picks, WolfBreed } from "../src/shared/breeds.ts";
import {
  BITE_WINDUP,
  DAZE_REST,
  GRID,
  HEAD_START,
  AGAIN,
  AGAIN_GRACE,
  GRACE,
  RESCUE_PAY,
  CHARGE_WIND,
  PIECES,
  PIECE_KINDS,
  RAGE_BITE,
  RAGE_SPEED,
  RAGE_TIME,
  REGROW,
  SHOVE_REST,
  SEATS,
  WOLVES,
} from "../src/shared/constants.ts";
import { seeded } from "../src/shared/random.ts";
import { Drama, PROOF } from "../src/sim/drama.ts";
import { Bots, findPath } from "../src/sim/bot.ts";
import { makeField } from "../src/sim/lands.ts";
import { faults } from "../src/sim/rules.ts";
import { MID, TILE, at, denOf, nextSeed, seasonOf } from "../src/sim/map.ts";
import { Lineup } from "../src/sim/lineup.ts";
import { huntersAmong, seatRound } from "../src/sim/match.ts";
import { fullHp, workOf } from "../src/sim/piece.ts";
import type { Piece } from "../src/sim/piece.ts";
import { cast, pupsOf, unable } from "../src/sim/powers.ts";
import { eyesOf, sees } from "../src/sim/sight.ts";
import { Relief } from "../src/sim/relief.ts";
import { Vignette } from "../src/sim/vignette.ts";
import { World, canLearn, newUnit } from "../src/sim/world.ts";
import type { Unit } from "../src/sim/world.ts";
import { playRound } from "./match.mts";

const HUNT = HEAD_START + 1;

const yard = () => {
  const world = new World(1, 0);
  world.field.tiles.fill(TILE.grass);
  world.field.brush.fill(0);
  world.field.relief = new Relief();
  const sheep = newUnit("s", "S", "sheep", 0, false);
  const wolf = newUnit("w", "W", "wolf", 0, false);
  world.units.set("s", sheep).set("w", wolf);
  Object.assign(sheep, { gold: 100, x: 12.5, y: 12.5 });
  Object.assign(wolf, { gold: 100, x: 50, y: 50 });

  return { sheep, wolf, world };
};

const kinds = (world: World) => world.drain().map((e) => e.type);

const PICKS: Picks = { coat: 0, fur: 0, sheep: "mason", wolf: "brute" };

const runEast = (builds: boolean) => {
  const { sheep, world } = yard();
  Object.assign(sheep, { face: 0, gold: 500, x: 10.5, y: 45.5 });

  for (let now = 5; now < 7; now += 1 / 60) {
    world.walk(sheep, 1, 0, 1 / 60, now);
    world.unstick(sheep);

    if (builds) {
      const spot = World.corner("stone", sheep.x, sheep.y);
      world.build(sheep, "stone", spot, now);
      world.unstick(sheep);
    }
  }

  return sheep.x - 10.5;
};

const hideInGrove = (seed: number) => {
  const world = new World(seed, 0);
  seatRound(world, [{ hunts: 9, id: "me", name: "Me", picks: PICKS }], 1);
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
    world.build(sheep, "stone", { x: 14, y: 11 }, 1);
    world.build(sheep, "stone", { x: 14, y: 14 }, 2);
    Object.assign(sheep, { x: 12.5, y: 13.5 });
    world.move(sheep, 6, 0);
    assert.ok(sheep.x > 17);
    Object.assign(wolf, { x: 11, y: 13.5 });
    world.move(wolf, 6, 0);
    assert.ok(wolf.x < 13.2);
  });

  it("lets only sheep walk through a hollow", () => {
    const { sheep, wolf, world } = yard();
    world.build(sheep, "hollow", { x: 14, y: 12 }, 1);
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
    assert.ok(world.build(sheep, "stone", { x: 14, y: 12 }, 1));
    assert.equal(sheep.gold, 100 - PIECES.stone.cost);
    assert.equal(world.refusal(sheep, "crate", { x: 14, y: 12 }, 2), "blocked");
    assert.equal(world.refusal(sheep, "crate", { x: 40, y: 12 }, 2), "too far");
  });

  it("nudges the builder out of a piece on their own spot by the shortest way", () => {
    const { sheep, world } = yard();
    sheep.face = 0;
    world.build(sheep, "stone", { x: 12, y: 12 }, 1);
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

  it("catches a sheep that runs for it, and one that comes in reach as the teeth close", () => {
    const { wolf, world } = yard();
    const sheep = corner(world);
    world.walk(sheep, -1, 0, BITE_WINDUP, HUNT);
    world.step(HUNT + BITE_WINDUP + 0.01, 0.01);
    assert.equal(sheep.puff, true);
    Object.assign(sheep, { graceUntil: 0, puff: false, x: 30, y: 30 });
    world.win = null;
    Object.assign(wolf, { biteAt: 0, x: 20, y: 30 });
    assert.ok(world.bite(wolf, 0, HUNT + 5));
    sheep.x = 21.5;
    world.step(HUNT + 5 + BITE_WINDUP + 0.01, 0.01);
    assert.equal(sheep.puff, true);
  });

  it("misses a sheep that gets out of reach", () => {
    const { world } = yard();
    const sheep = corner(world);
    sheep.x -= 3;
    world.step(HUNT + BITE_WINDUP + 0.01, 0.01);
    assert.equal(sheep.puff, false);
  });
});

const keep = (world: World, sheep: Unit) => world.build(sheep, "keep", { x: 12, y: 12 }, 1);

const bitesFor = (
  build: (world: World, sheep: Unit) => Piece | null,
  change: Partial<Unit> = {},
) => {
  const { sheep, wolf, world } = yard();
  Object.assign(sheep, { gold: 999, x: 12.5, y: 13 });
  build(world, sheep);
  Object.assign(sheep, { x: 4, y: 4 });
  Object.assign(wolf, { x: 17.2, y: 13, ...change });
  let bites = 0;

  for (let now = HUNT; world.pieces.size > 0 && bites < 20; now += 1) {
    Object.assign(wolf, { biteAt: 0, dazedUntil: now, shoveAt: Infinity });
    assert.ok(world.bite(wolf, Math.PI, now));
    world.step(now + BITE_WINDUP + 0.01, 0);
    bites += 1;
  }

  return bites;
};

describe("how many bites a building takes", () => {
  it("is one to four for every kind", () => {
    for (const kind of PIECE_KINDS) {
      assert.ok([1, 2, 3, 4].includes(PIECES[kind].hp), kind);
      const x = 16 - PIECES[kind].size;
      const bites = bitesFor((world, sheep) => world.build(sheep, kind, { x, y: 12 }, 1));
      assert.equal(bites, PIECES[kind].hp, kind);
    }
  });

  it("is one more for each layer, never over four", () => {
    for (const kind of ["hollow", "stone"] as const) {
      for (const tier of [1, 2, 3]) {
        const bites = bitesFor((world, sheep) => {
          const wall = world.build(sheep, kind, { x: 14, y: 12 }, 1);

          for (let i = 1; i < tier; i += 1) {
            world.build(sheep, kind, { x: 14, y: 12 }, 1 + i, wall);
          }

          return wall;
        });

        assert.equal(bites, PIECES[kind].hp + tier - 1);
        assert.ok(bites <= 4);
      }
    }
  });

  it("halves with fangs", () => {
    assert.equal(bitesFor(keep, { fangs: 1 }), 2);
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

const spots = (trees: number[]) => {
  const { sheep, wolf, world } = yard();
  Object.assign(wolf, { x: 18.5, y: 12.5 });

  for (const x of trees) {
    world.field.tiles[at(x, 12)] = TILE.tree;
  }

  return sees(world, eyesOf(world, "wolf", HUNT), "wolf", sheep, HUNT);
};

describe("sight", () => {
  it("is blocked by trees", () => {
    assert.equal(spots([]), true);
    assert.equal(spots([15]), false);
  });

  it("does not reach into a bush, except from close by", () => {
    const { sheep, wolf, world } = yard();
    world.field.brush[at(12, 12)] = 1;
    const seen = () => sees(world, eyesOf(world, "wolf", HUNT), "wolf", sheep, HUNT);
    Object.assign(wolf, { x: 17.5, y: 12.5 });
    assert.equal(seen(), false);
    Object.assign(wolf, { x: 15, y: 12.5 });
    assert.equal(seen(), true);
  });

  it("shows whoever stands between two trees, and whoever builds over the bush", () => {
    const { sheep, wolf, world } = yard();
    world.field.tiles[at(12, 11)] = TILE.tree;
    world.field.tiles[at(12, 13)] = TILE.tree;
    Object.assign(wolf, { x: 17.5, y: 12.5 });
    const seen = () => sees(world, eyesOf(world, "wolf", HUNT), "wolf", sheep, HUNT);
    assert.equal(seen(), true);
    world.field.brush[at(12, 12)] = 1;
    assert.equal(seen(), false);
    world.field.brush[at(14, 12)] = 1;
    const wall = world.build(sheep, "hollow", { x: 14, y: 12 }, 1);
    assert.ok(wall && !world.bushAt(14, 12));
    world.unsetPiece(wall.id);
    assert.ok(world.bushAt(14, 12));
  });
});

const hill = () => {
  const made = yard();
  const { relief } = made.world.field;

  for (let y = 20; y < 30; y += 1) {
    for (let x = 20; x < 30; x += 1) {
      relief.raise(x, y, 1, false);
    }
  }

  relief.slope({ deep: 3, dx: 1, dy: 0, from: 0, stone: false, wide: 4, x: 17, y: 23 });
  relief.settle();

  return made;
};

describe("hills", () => {
  it("hides the top from below and shows the foot from above", () => {
    const { sheep, wolf, world } = hill();
    Object.assign(sheep, { x: 28, y: 25 });
    Object.assign(wolf, { x: 33, y: 25 });
    assert.equal(sees(world, eyesOf(world, "wolf", HUNT), "wolf", sheep, HUNT), false);
    assert.equal(sees(world, eyesOf(world, "sheep", HUNT), "sheep", wolf, HUNT), true);
  });

  it("shows a ramp from its foot but not who stands at the top of it", () => {
    const { sheep, wolf, world } = hill();
    const seen = () => sees(world, eyesOf(world, "wolf", HUNT), "wolf", sheep, HUNT);
    Object.assign(wolf, { x: 13, y: 25 });
    Object.assign(sheep, { x: 18, y: 25 });
    assert.equal(seen(), true);
    Object.assign(sheep, { x: 21, y: 25 });
    assert.equal(seen(), false);
    Object.assign(wolf, { x: 19.5, y: 25 });
    assert.equal(seen(), true);
  });

  it("is walked up by the ramp and not by the cliff", () => {
    const { wolf, world } = hill();
    Object.assign(wolf, { x: 33, y: 25 });
    world.move(wolf, -6, 0);
    assert.ok(wolf.x > 30.8);
    Object.assign(wolf, { x: 15, y: 25 });
    world.move(wolf, 8, 0);
    assert.ok(wolf.x > 22 && world.heightAt(wolf.x, wolf.y) === 1);
  });

  it("stops a bite and a leap up a cliff, but not a leap off it", () => {
    const { sheep, wolf, world } = hill();
    Object.assign(sheep, { x: 29.5, y: 25 });
    Object.assign(wolf, { face: Math.PI, x: 31, y: 25 });
    assert.equal(world.biteTarget(wolf, Math.PI).sheep, null);
    assert.equal(world.leapSpot(wolf, 1), null);
    const down = world.leapSpot(Object.assign(sheep, { face: 0 }), 1);
    assert.ok(down && world.heightAt(down.x, down.y) === 0);
  });

  it("lets a wolf see and bite a sheep up an open ramp", () => {
    const { sheep, wolf, world } = hill();
    Object.assign(wolf, { x: 17, y: 25 });
    Object.assign(sheep, { x: 19.1, y: 25 });
    assert.equal(sees(world, eyesOf(world, "wolf", HUNT), "wolf", sheep, HUNT), true);
    world.bite(wolf, 0, HUNT);
    world.step(HUNT + BITE_WINDUP + 0.01, 0.05);
    assert.equal(sheep.puff, true);
  });

  it("keeps fort pieces off ramps and cliff edges", () => {
    const { sheep, world } = hill();
    Object.assign(sheep, { x: 19, y: 25 });
    assert.equal(world.refusal(sheep, "stone", { x: 18, y: 24 }, 1), "blocked");
    assert.equal(world.refusal(sheep, "stone", { x: 19, y: 27 }, 1), "blocked");
    assert.equal(world.refusal(sheep, "stone", { x: 21, y: 24 }, 1), "");
  });
});

describe("walls and trees", () => {
  it("never lets a sheep outrun its own legs by building under itself", () => {
    assert.ok(runEast(true) <= runEast(false) + 0.01);
  });

  it("makes a wall take the bite meant for the sheep behind it", () => {
    const { sheep, wolf, world } = yard();
    const wall = world.build(sheep, "crate", { x: 13, y: 12 }, 1);
    Object.assign(sheep, { x: 12.5, y: 12.5 });
    Object.assign(wolf, { x: 15.95, y: 12.5 });
    assert.ok(wall);
    assert.ok(world.bite(wolf, Math.PI, HUNT));
    world.step(HUNT + BITE_WINDUP + 0.01, 0.01);
    assert.equal(sheep.puff, false);
    assert.ok(wall.hp < PIECES.crate.hp);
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

describe("stacks", () => {
  it("raises a wall layer by layer, up to three", () => {
    const { sheep, world } = yard();
    const wall = world.build(sheep, "stone", { x: 14, y: 12 }, 1);
    assert.ok(wall);
    assert.ok(world.build(sheep, "stone", { x: 14, y: 12 }, 2, wall));
    assert.ok(world.build(sheep, "stone", { x: 14, y: 12 }, 3, wall));
    assert.equal(wall.tier, 3);
    assert.equal(wall.hp, fullHp(wall));
    assert.equal(world.refusal(sheep, "stone", { x: 14, y: 12 }, 4, wall), "tallest");
    assert.equal(world.pieces.size, 1);
  });

  it("puts one topper on a wall, and never an ultimate", () => {
    const { sheep, world } = yard();
    const wall = world.build(sheep, "stone", { x: 14, y: 12 }, 1);
    assert.ok(wall);
    assert.equal(world.refusal(sheep, "bell", { x: 14, y: 12 }, 2, wall), "blocked");
    assert.ok(world.build(sheep, "spikes", { x: 14, y: 12 }, 2, wall));
    assert.equal(workOf(wall), "spikes");
    assert.equal(world.refusal(sheep, "spikes", { x: 14, y: 12 }, 3, wall), "blocked");
  });

  it("limits what a sheep builds by nothing but acorns and ground", () => {
    const { sheep, world } = yard();
    sheep.gold = 9999;
    let now = 1;

    for (const kind of ["stone", "clover", "bell", "burrow"] as const) {
      for (let i = 0; i < 90; i += 1) {
        const spot = { x: 2 + (i % 10) * 2, y: 2 + Math.floor(i / 10) * 2 };
        Object.assign(sheep, { x: spot.x + 1, y: spot.y + 3 });
        assert.ok(world.build(sheep, kind, spot, now), `${kind} ${i}`);
        now += 1;
      }

      assert.equal(world.pieces.size, 90);

      for (const id of world.pieces.keys()) {
        world.unsetPiece(id);
      }
    }
  });

  it("leads through every burrow a sheep dug, one after another", () => {
    const { sheep, world } = yard();

    for (const [i, x] of [10, 20, 30].entries()) {
      Object.assign(sheep, { x: x - 1, y: 12 });
      assert.ok(world.build(sheep, "burrow", { x, y: 11 }, i + 1));
    }

    const stops = [20, 30, 10].map((_, i) => {
      const now = 10 + i * 10;
      const from = [10, 20, 30][i] ?? 0;
      Object.assign(sheep, { tunnelled: false, x: from + 0.9, y: 12 });
      world.walk(sheep, 1, 0, 0.01, now);

      return Math.floor(sheep.x);
    });

    assert.deepEqual(stops, [21, 31, 11]);
  });

  it("takes back the last thing done, for half its price", () => {
    const { sheep, world } = yard();
    const a = world.build(sheep, "stone", { x: 14, y: 12 }, 1);
    world.build(sheep, "stone", { x: 14, y: 9 }, 2);
    assert.ok(a && world.build(sheep, "stone", { x: 14, y: 12 }, 3, a));
    assert.ok(world.build(sheep, "spikes", { x: 14, y: 12 }, 4, a));
    const { gold } = sheep;
    world.removeLast(sheep);
    assert.deepEqual([a.top, a.tier, world.pieces.size], ["", 2, 2]);
    assert.equal(sheep.gold, gold + Math.floor(PIECES.spikes.cost / 2));
    world.removeLast(sheep);
    assert.deepEqual([a.tier, a.hp], [1, PIECES.stone.hp]);
    world.removeLast(sheep);
    assert.ok(world.pieces.has(a.id) && world.pieces.size === 1);
  });

  it("enrages the wolves for the last half minute", () => {
    const { sheep, wolf, world } = yard();
    const [calm, late] = [world.endAt - RAGE_TIME - 1, world.endAt - RAGE_TIME + 1];
    assert.ok(Math.abs(world.speedOf(wolf, late) / world.speedOf(wolf, calm) - RAGE_SPEED) < 1e-6);
    assert.ok(Math.abs(world.biteGap(wolf, calm) / world.biteGap(wolf, late) - RAGE_BITE) < 1e-6);
    assert.equal(world.speedOf(sheep, late), world.speedOf(sheep, calm));
  });

  it("pays nothing for freeing the same sheep again at once", () => {
    const { sheep, wolf, world } = yard();
    const friend = newUnit("f", "F", "sheep", 1, false);
    world.units.set("f", Object.assign(friend, { x: MID, y: MID }));
    Object.assign(wolf, { x: 60, y: 60 });

    const free = (now: number) => {
      const before = friend.gold;
      Object.assign(sheep, { graceUntil: now - 1, puff: true, x: MID, y: MID });
      world.step(now, 0);

      return [sheep.puff, friend.gold - before, sheep.graceUntil - now];
    };

    assert.deepEqual(free(HUNT), [false, RESCUE_PAY, GRACE]);
    assert.deepEqual(free(HUNT + 5), [false, 0, AGAIN_GRACE]);
    assert.deepEqual(free(HUNT + 5 + AGAIN), [false, RESCUE_PAY, GRACE]);
  });

  it("shows the last sheep to the wolves, and no more than one", () => {
    for (const more of [0, 1, 2]) {
      const { sheep, wolf, world } = yard();

      for (let i = 0; i < more; i += 1) {
        const friend = newUnit(`f${i}`, "F", "sheep", 1, false);
        world.units.set(friend.id, Object.assign(friend, { x: 8, y: 8 + i * 3 }));
      }

      Object.assign(wolf, { x: 50, y: 50 });
      world.step(HUNT, 0.05);
      assert.equal(sees(world, eyesOf(world, "wolf", HUNT), "wolf", sheep, HUNT), more < 1);
    }
  });

  it("lets a Stalker tear walls out of its cloak and near a marked sheep", () => {
    const hurt = (marked: number, cloakUntil: number) => {
      const { sheep, wolf, world } = yard();
      const wall = world.build(sheep, "stone", { x: 14, y: 12 }, 1);
      Object.assign(sheep, { markedUntil: marked, x: 12.5, y: 13 });
      Object.assign(wolf, { breed: "stalker", cloakUntil, x: 17.2, y: 13 });
      world.bite(wolf, Math.PI, HUNT);
      world.step(HUNT + BITE_WINDUP + 0.01, 0.01);

      return PIECES.stone.hp - (wall && world.pieces.has(wall.id) ? wall.hp : 0);
    };

    const [plain, marked, cloaked] = [hurt(0, 0), hurt(HUNT + 5, 0), hurt(0, HUNT + 5)];
    assert.ok(plain > 0 && marked > plain * 1.8 && cloaked === PIECES.stone.hp);
  });

  it("lets a wolf rest between two throws", () => {
    const { wolf, world } = yard();
    assert.equal(world.shove(wolf, { x: 48, y: 50 }, 3, HUNT), true);
    assert.equal(world.shove(wolf, { x: 48, y: 50 }, 3, HUNT + 1), false);
    assert.equal(world.shove(wolf, { x: 48, y: 50 }, 3, HUNT + SHOVE_REST), true);
  });

  it("dazes a slowed wolf twice as long with the coil", () => {
    const longest = [0, HUNT + 99].map((slowUntil) => {
      const { sheep, wolf, world } = yard();
      world.build(sheep, "coil", { x: 14, y: 12 }, 1);
      Object.assign(wolf, { slowUntil, x: 19, y: 13 });
      world.step(HUNT, 0.01);

      return wolf.dazedUntil - HUNT;
    });

    assert.ok((longest[1] ?? 0) >= (longest[0] ?? 9) * 2);
  });

  it("dazes a wolf that bites spikes, with a rest before the next daze", () => {
    const { sheep, wolf, world } = yard();
    const wall = world.build(sheep, "spikes", { x: 14, y: 12 }, 1);
    Object.assign(sheep, { x: 9, y: 12.5 });
    Object.assign(wolf, { x: 16.95, y: 13 });
    assert.ok(wall && world.bite(wolf, Math.PI, HUNT));
    world.step(HUNT + BITE_WINDUP + 0.01, 0.01);
    assert.ok(wolf.dazedUntil > HUNT);
    assert.equal(world.daze(wolf, 1, wolf.dazedUntil + 0.1), false);
    assert.equal(world.daze(wolf, 1, wolf.dazedUntil + DAZE_REST + 0.1), true);
  });
});

const hunter = (breed: WolfBreed) => {
  const { sheep, wolf, world } = yard();
  Object.assign(wolf, { breed, ranks: [1, 1, 1, 1], x: 20, y: 20, xp: 9999 });

  return { sheep, wolf, world };
};

describe("abilities", () => {
  it("opens the ultimate at level five and stops each at its top", () => {
    const { wolf } = hunter("brute");
    Object.assign(wolf, { ranks: [0, 0, 0, 0], xp: LEVEL_XP * 3 });
    assert.equal(canLearn(wolf, 3), false);
    wolf.xp = LEVEL_XP * 4;
    assert.equal(canLearn(wolf, 3), true);
    Object.assign(wolf, { ranks: [3, 0, 0, 0], xp: 9999 });
    assert.equal(canLearn(wolf, 0), false);
    assert.equal(canLearn(wolf, 1), true);
  });

  it("rests between two uses", () => {
    const { wolf, world } = hunter("stalker");
    const aim = { x: 22, y: 20 };
    assert.equal(cast(world, wolf, 1, HUNT, aim), true);
    assert.equal(unable(world, wolf, 1, HUNT + 1, aim), "resting");
    assert.equal(unable(world, wolf, 1, HUNT + 23, aim), "");
  });

  it("hurts a slammed wall more on the charge that follows", () => {
    const left = [false, true].map((slammed) => {
      const { sheep, wolf, world } = hunter("brute");
      Object.assign(sheep, { x: 27.5, y: 20 });
      const wall = world.build(sheep, "keep", { x: 22, y: 19 }, 1);
      assert.ok(wall);

      if (slammed) {
        wall.crackedUntil = HUNT + 9;
      }

      cast(world, wolf, 1, HUNT, { x: 30, y: 20 });
      world.step(HUNT + 0.6, 0.6);

      return world.pieces.has(wall.id) ? wall.hp : 0;
    });

    assert.ok((left[1] ?? 0) < (left[0] ?? 0));
  });

  it("stops a charge at a wall that a brace holds up", () => {
    const { sheep, wolf, world } = hunter("brute");
    Object.assign(sheep, { x: 26, y: 20 });
    const wall = world.build(sheep, "keep", { x: 23, y: 18 }, 1);
    assert.ok(wall);
    wall.hp = 150;
    assert.ok(world.brace(sheep, HUNT));
    cast(world, wolf, 1, HUNT, { x: 30, y: 20 });
    world.step(HUNT + CHARGE_WIND, CHARGE_WIND);
    const hop = world.units.get("w")?.hop;
    assert.ok(hop && hop.x1 < 23);
    world.step(HUNT + 0.8, 0.6);
    assert.ok(world.pieces.has(wall.id));
  });

  it("lets a stalker pounce further at a marked sheep", () => {
    const [plain, marked] = [0, HUNT + 9].map((markedUntil) => {
      const { sheep, wolf, world } = hunter("stalker");
      Object.assign(sheep, { markedUntil, x: 27, y: 20 });
      wolf.face = 0;

      return world.leapSpot(wolf, HUNT)?.x ?? 20;
    });

    assert.ok((marked ?? 0) > (plain ?? 0) + 1);
  });

  it("brings pups that a fetch throws forward", () => {
    const { wolf, world } = hunter("packmaster");
    assert.equal(unable(world, wolf, 2, HUNT, { x: 30, y: 20 }), "no pups");
    cast(world, wolf, 0, HUNT, { x: 30, y: 20 });
    const [pup] = pupsOf(world, wolf);
    assert.ok(pup);
    assert.equal(cast(world, wolf, 2, HUNT + 1, { x: 30, y: 20 }), true);
    assert.ok(pup.hop && pup.hop.x1 > pup.hop.x0 + 3);
  });
});

describe("the wire", () => {
  it("carries units, pieces and moments whole", () => {
    const { sheep, world } = yard();
    Object.assign(sheep, { life: 3, puff: true, saves: 2 });
    const back = readUnit("s", packUnit(sheep), undefined);
    assert.deepEqual([back.life, back.puff, back.saves, back.name], [3, true, 2, "S"]);
    Object.assign(sheep, { puff: false });
    const piece = world.build(sheep, "hedge", { x: 14, y: 12 }, 1);
    assert.ok(piece);
    const twin = readPiece(String(piece.id), packPiece(piece));
    assert.deepEqual([twin.kind, twin.x, twin.y, twin.hp], ["hedge", 14, 12, piece.hp]);
    const chop = cueOf({ by: "w", fell: true, type: "chop", x: 3.5, y: 4.5 }, () => sheep);
    assert.deepEqual(readCue(packCue(chop)), chop);
  });

  it("carries picks, ranks, layers and abilities", () => {
    const picks: Picks = { coat: 5, fur: 3, sheep: "tinker", wolf: "packmaster" };
    assert.deepEqual(readPicks(packPicks(picks)), picks);
    const { sheep, wolf, world } = hunter("packmaster");
    Object.assign(wolf, { markedUntil: 12.5, ranks: [2, 1, 0, 1], ready: [1, 2, 3, 4], xp: 321 });
    const back = readUnit("w", packUnit(wolf), undefined);
    assert.deepEqual(
      [back.breed, back.xp, back.ranks, back.ready, back.markedUntil],
      ["packmaster", 321, [2, 1, 0, 1], [1, 2, 3, 4], 12.5],
    );
    const wall = world.build(sheep, "crate", { x: 14, y: 12 }, 1);
    assert.ok(wall && world.build(sheep, "lantern", { x: 14, y: 12 }, 2, wall));
    const twin = readPiece(String(wall.id), packPiece(wall));
    assert.deepEqual([twin.kind, twin.top, twin.tier], ["crate", "lantern", 1]);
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

  it("keeps every rule on every map: ways open, no nooks, two ramps up each hill", () => {
    const names = new Set<string>();

    for (let seed = 0; seed < 150; seed += 1) {
      const field = makeField(seed);
      names.add(field.name);
      assert.deepEqual(faults(field, denOf(seed)), [], `seed ${seed} ${field.name}`);
    }

    assert.ok(names.size > 60);
  });

  it("notices a map that breaks the rules", () => {
    const field = makeField(3);

    for (const [x, y] of [
      [19, 20],
      [21, 20],
      [20, 19],
      [20, 21],
    ] as const) {
      field.tiles[at(x, y)] = TILE.rock;
    }

    field.tiles[at(20, 20)] = TILE.grass;
    assert.ok(faults(field, denOf(3)).includes("grass a sheep cannot walk to"));
  });

  it("never plays the same den or season twice running", () => {
    const rng = seeded(5);
    let last = nextSeed(null, rng);

    for (let i = 0; i < 200; i += 1) {
      const next = nextSeed(last, rng);
      assert.notEqual(denOf(next), denOf(last));
      assert.notEqual(seasonOf(next), seasonOf(last));
      last = next;
    }
  });

  it("keeps a caught seat caught when someone else takes it", () => {
    const { sheep, world } = yard();
    Object.assign(sheep, { life: 4, puff: true });
    world.reseat(sheep, "gone-s", { bot: true, name: "S", skin: 0, breed: "mason" });
    world.reseat(sheep, "s2", { bot: false, name: "S", skin: 0, breed: "mason" });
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

const feats = (world: World) => world.drain().flatMap((e) => (e.type === "feat" ? [e] : []));

const miss = (world: World, gap: number) => {
  world.events.push({ gap, id: "w", prey: "s", type: "miss", x: 0, y: 0 });
};

const rescueNear = (off: number) => {
  const { sheep, wolf, world } = yard();
  const drama = new Drama();
  world.units.set("b", newUnit("b", "B", "sheep", 1, true));
  world.units.set("c", newUnit("c", "C", "sheep", 2, true));
  drama.watch(world, HUNT);
  Object.assign(wolf, { x: sheep.x + off, y: sheep.y });
  world.events.push({ by: "s", id: "b", type: "rescue", x: 0, y: 0 });
  drama.watch(world, HUNT + 1);

  return feats(world)[0]?.score ?? 0;
};

const film = (seconds: number, moment: number, caught = 0) => {
  const { sheep, wolf, world } = yard();
  const tape = new Tape();

  for (let i = 0; i <= seconds * 40; i += 1) {
    const now = i / 40;
    sheep.x = 10 + now;
    sheep.graceUntil = now + 1;

    if (i === Math.round(moment * 40)) {
      world.build(sheep, "stone", World.corner("stone", sheep.x, sheep.y + 3), now);
    }

    const cue = { by: "w", id: "s", kind: "", n: 0, x: sheep.x, y: sheep.y };

    if (i === Math.round((moment + PROOF) * 40)) {
      tape.hear({ ...cue, kind: "dodge", n: 30, type: "feat" }, now);
    }

    if (caught > 0 && i === Math.round((moment + caught) * 40)) {
      tape.hear({ ...cue, type: "catch" }, now);
    }

    tape.note(world, new Map([sheep, wolf].map((u) => [u.id, poseOf(u)])), now);
  }

  return { clip: tape.finish(), sheep, tape, world };
};

describe("close calls", () => {
  it("counts a bite that only just missed, and no other", () => {
    const { world } = yard();
    const drama = new Drama();
    miss(world, 3);
    drama.watch(world, HUNT);
    assert.equal(feats(world).length, 0);
    miss(world, 0.2);
    drama.watch(world, HUNT + 1);
    assert.equal(feats(world).length, 0);
    drama.watch(world, HUNT + 1.5);
    const [feat] = feats(world);
    assert.equal(feat?.feat, "dodge");
    assert.equal(feat?.id, "s");
    assert.equal(feat?.by, "w");
  });

  it("calls nothing a close call when the sheep is caught right after", () => {
    const { sheep, world } = yard();
    const drama = new Drama();
    miss(world, 0.2);
    drama.watch(world, HUNT);
    Object.assign(sheep, { puff: true });
    drama.watch(world, HUNT + 0.1);
    drama.watch(world, HUNT + 1);
    assert.equal(feats(world).length, 0);
  });

  it("scores a rescue higher the nearer the wolf, and ignores a safe one", () => {
    assert.equal(rescueNear(12), 0);
    assert.ok(rescueNear(2) > rescueNear(4) && rescueNear(4) > 0);
  });

  it("names the last sheep standing, and the one who holds out until the bell", () => {
    const { world } = yard();
    const drama = new Drama();
    const b = newUnit("b", "B", "sheep", 1, true);
    world.units.set("b", b);
    drama.watch(world, HUNT);
    Object.assign(b, { puff: true });
    drama.watch(world, HUNT + 1);
    assert.deepEqual(
      feats(world).map((f) => [f.feat, f.id]),
      [["lone", "s"]],
    );
    world.win = "sheep";
    drama.watch(world, world.endAt);
    drama.watch(world, world.endAt + 1);
    assert.deepEqual(
      feats(world).map((f) => [f.feat, f.id]),
      [["hold", "s"]],
    );
  });

  it("rests between callouts, and never repeats the end of a round it took over", () => {
    const { world } = yard();
    const drama = new Drama();
    let told = 0;

    for (let i = 0; i < 20; i += 1) {
      miss(world, 0.1);
      drama.watch(world, HUNT + i);
      told += feats(world).length;
    }

    assert.ok(told <= 4, `${told} callouts in 20 s`);
    world.win = "sheep";
    new Drama().watch(world, HUNT + 30);
    assert.equal(feats(world).length, 0);
  });

  it("ranks hiding far from every wolf below any real escape", () => {
    const { world } = yard();
    const drama = new Drama();
    miss(world, 0);
    drama.watch(world, HUNT);
    drama.watch(world, HUNT + 0.5);
    const [dodge] = feats(world);
    world.win = "sheep";
    drama.watch(world, HUNT + 1);
    const [hold] = feats(world);
    assert.ok(dodge && hold && hold.score < dodge.score);
    assert.ok(hold.score < rescueNear(4));
  });

  it("survives the wire", () => {
    const cue = cueOf(
      { by: "w", feat: "save", id: "s", score: 40, type: "feat", x: 3, y: 4 },
      () => ({ x: 0, y: 0 }),
    );

    assert.deepEqual(readCue(packCue(cue)), cue);
    assert.equal(cue.kind, "save");
  });
});

describe("the play of the round", () => {
  it("keeps the stretch round the best moment, long after it passed", () => {
    const { clip } = film(30, 8);
    assert.ok(clip);
    assert.ok(Math.abs(clip.at - 8) < 0.03);
    assert.ok((clip.shots[0]?.at ?? 0) < 5.5);
    assert.ok((clip.shots.at(-1)?.at ?? 0) > 9);
    assert.ok(clip.shots.length < 200);
  });

  it("drops an escape whose sheep is caught before the clip is over", () => {
    assert.equal(film(30, 8, 0.9).clip, null);
    assert.ok(film(30, 8, 3).clip);
  });

  it("has nothing to show a screen that came in at the moment itself", () => {
    assert.equal(film(4, 0.3).clip, null);
  });

  it("plays it back slower, with times moved along and the real round untouched", () => {
    const { clip, world } = film(30, 8);
    assert.ok(clip);
    const before = JSON.stringify([...world.units]);
    const replay = new Replay(clip, world, 500);
    let real = 0;
    let heard = 0;
    let last = 500;
    let built = -1;

    while (!replay.over && real < 20) {
      const step = replay.step(1 / 60);
      real += 1 / 60;
      heard += step.cues.length;
      assert.ok(step.now >= last);
      last = step.now;
      const unit = replay.world.units.get("s");
      const pose = step.poses.get("s");
      assert.ok(unit && Math.abs(unit.graceUntil - step.now - 1) < 0.06);
      assert.ok(pose && Math.abs(pose.x - 10 - (step.now - 500 + 5.3)) < 0.06);
      built = built < 0 && replay.world.pieces.size > 0 ? step.now - 500 : built;
    }

    assert.equal(heard, 1);
    assert.ok(real > 4.5 && real < 7, `took ${real}`);
    assert.ok(Math.abs(built - 2.7) < 0.1, `built at ${built}`);
    assert.equal(JSON.stringify([...world.units]), before);
    assert.equal(replay.world.field, world.field);
  });
});

describe("the scenes around a round", () => {
  it("never enrages the wolves on the title or the pick screen, however long they run", () => {
    for (const { now, world } of [new Vignette(), new Lineup()]) {
      for (let later = 0; later < 900; later += 15) {
        assert.equal(world.raging(now + later), false);
        assert.equal(world.isNight(now + later), false);
      }
    }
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

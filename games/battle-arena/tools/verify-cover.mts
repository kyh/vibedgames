import assert from "node:assert/strict";
import { test } from "node:test";
import { DELIVERY_PADS, OBSTACLES, SPAWNS, TENTS, THRONE_TORCHES } from "../src/data/map.ts";
import { TILES } from "../src/data/terrain.ts";
import { GRID_N, HILL_H, isBlocked, tileCenter, tileIndex } from "../src/data/tiles.ts";
import { castAbility } from "../src/sim/abilities.ts";
import { spawnProjectile } from "../src/sim/combat.ts";
import { exposed, firstCover } from "../src/sim/cover.ts";
import { groundPoint } from "../src/sim/ground-aim.ts";
import type { FxEvent } from "../src/sim/types.ts";
import { createWorld, ensureBots, setHeroInput, spawnHero, step } from "../src/sim/world.ts";

interface Spot {
  x: number;
  y: number;
}

const duel = (a: Spot, b: Spot, champId = "ranger") => {
  const world = createWorld(7);
  world.units.clear();

  const [shooter, target] = [a, b].map((at, slot) => {
    const hero = spawnHero(world, {
      champId: slot === 0 ? champId : "knight",
      id: `h${slot}`,
      isBot: false,
      name: `h${slot}`,
      ownerId: `o${slot}`,
      slot,
      team: `t${slot}`,
    });

    hero.statuses.length = 0;
    hero.x = at.x;
    hero.y = at.y;

    return hero;
  });

  assert.ok(shooter && target);
  world.phase = "playing";

  return { shooter, target, world };
};

const shoot = (a: Spot, b: Spot, radius = 0) => {
  const { shooter, target, world } = duel(a, b);
  const seen: FxEvent[] = [];

  spawnProjectile(world, shooter, {
    burstAtEnd: radius > 0,
    damage: 50,
    dirX: b.x - a.x,
    dirY: b.y - a.y,
    dtype: "physical",
    kind: radius > 0 ? "fireball" : "arrow",
    radius,
    range: 30,
    speed: 28,
  });

  for (let i = 0; i < 90; i += 1) {
    step(world);
    seen.push(...world.fx);
    target.x = b.x;
    target.y = b.y;
    shooter.x = a.x;
    shooter.y = a.y;
  }

  const hurt = target.recentDamageFrom[shooter.ownerId] !== undefined;

  return { hurt, wall: seen.find((e) => e.t === "coverHit") };
};

const HEDGE = { x: 10, y: 23 };

const TENT = TENTS.find((t) => t.slot === 1);

assert.ok(TENT);

const CASES = [
  {
    a: { x: TENT.x + 4, y: TENT.y - 3 },
    b: { x: TENT.x - 3.2, y: TENT.y - 0.8 },
    cover: "cloth",
    name: "a tent",
  },
  { a: { x: 10, y: 19.5 }, b: { x: 10, y: 26 }, cover: "leaf", name: "a hedge" },
  { a: { x: 31.4, y: 19.9 }, b: { x: 31.4, y: 26.9 }, cover: "stone", name: "a standing stone" },
  { a: { x: -7, y: 0 }, b: { x: 7, y: 0 }, cover: "stone", name: "the king's dais" },
  { a: { x: 30, y: -6.5 }, b: { x: 37, y: 0 }, cover: "earth", name: "a cliff, from below" },
];

for (const c of CASES) {
  test(`${c.name} stops an arrow and says so`, () => {
    const { hurt, wall } = shoot(c.a, c.b);
    assert.equal(hurt, false);
    assert.ok(wall?.t === "coverHit");
    assert.equal(wall.cover, c.cover);
    assert.equal(exposed(c.a.x, c.a.y, { ...c.b, radius: 0.6 }), false);
  });

  test(`${c.name} keeps a blast on its own side`, () => {
    assert.equal(shoot(c.a, c.b, 3).hurt, false);
  });
}

test("arrows fly down off a hill, over water and along a ramp", () => {
  assert.equal(shoot({ x: 37, y: 0 }, { x: 30, y: -6.5 }).hurt, true);
  assert.equal(shoot({ x: 26, y: 7 }, { x: 14, y: 7 }).hurt, true);
  assert.equal(shoot({ x: 41, y: 12 }, { x: 41, y: 4 }).hurt, true);
  assert.equal(shoot({ x: 18.7, y: -3 }, { x: 18.7, y: 3 }).hurt, true);
});

test("a shot loosed with the muzzle inside a hedge does not start on the far side", () => {
  const { hurt } = shoot({ x: HEDGE.x, y: 21.35 }, { x: HEDGE.x, y: 24.7 });
  assert.equal(hurt, false);
});

test("a blade does not cut through a hedge or up a cliff", () => {
  const pairs = [
    { a: { x: 23.3, y: 17 }, b: { x: 26.7, y: 17 } },
    { a: { x: 31.3, y: -3 }, b: { x: 32.8, y: -3 } },
  ];

  for (const { a, b } of pairs) {
    const { shooter, target, world } = duel(a, b, "knight");

    for (let i = 0; i < 120; i += 1) {
      setHeroInput(shooter, 0, 0, 1, 0, true);
      step(world);
      target.x = b.x;
      target.y = b.y;
      shooter.x = a.x;
      shooter.y = a.y;
    }

    assert.ok(shooter.swingCount > 1);
    assert.equal(target.recentDamageFrom[shooter.ownerId], undefined);
  }
});

test("the same blade lands with nothing in the way", () => {
  const { shooter, target, world } = duel({ x: 27, y: -8 }, { x: 28.5, y: -8 }, "knight");

  for (let i = 0; i < 120; i += 1) {
    setHeroInput(shooter, 0, 0, 1, 0, true);
    step(world);
    target.x = 28.5;
    target.y = -8;
    shooter.x = 27;
    shooter.y = -8;
  }

  assert.notEqual(target.recentDamageFrom[shooter.ownerId], undefined);
});

test("cover is the same for both halves of the map", () => {
  for (let i = 0; i < 4000; i += 1) {
    const [ax = 0, ay = 0, bx = 0, by = 0] = [i * 7.31, i * 3.77, i * 5.13, i * 9.71].map(
      (v) => (v % 84) - 42,
    );

    const one = firstCover(ax, ay, bx, by);
    const other = firstCover(-ax, -ay, -bx, -by);
    assert.equal(one === null, other === null, `${ax},${ay} to ${bx},${by}`);
  }
});

test("camps and item drops have open ground around them, and nothing sits inside cover", () => {
  for (const at of [...SPAWNS, ...DELIVERY_PADS]) {
    const open = Array.from({ length: 12 }, (_, k) => (k * Math.PI) / 6).filter(
      (t) => !firstCover(at.x, at.y, at.x + Math.cos(t) * 5, at.y + Math.sin(t) * 5),
    );

    assert.ok(open.length >= 6, `${at.x},${at.y}: ${open.length} of 12 lines open`);
  }

  assert.ok(HILL_H > 0.5);
  assert.ok(isBlocked(TILES[tileIndex(GRID_N / 2 + 5, GRID_N / 2 + 11)] ?? "grass"));
  assert.equal(tileCenter(GRID_N / 2 + 4), 9);
});

test("a leap from behind a stone lands its blow on the far side", () => {
  const { shooter, target, world } = duel({ x: -27.31, y: -0.84 }, { x: -28.62, y: 2.7 }, "knight");

  const before = target.hp;
  const reach = Math.hypot(target.x - shooter.x, target.y - shooter.y);
  const dir = { x: (target.x - shooter.x) / reach, y: (target.y - shooter.y) / reach };
  assert.ok(castAbility(world, shooter, "JUMP", { dir }));

  for (let i = 0; i < 20; i += 1) {
    step(world);
  }

  assert.ok(target.hp < before);
});

test("a ground spell lands on the enemy under the crosshair, else a fixed throw ahead", () => {
  const { shooter, target, world } = duel({ x: 19, y: 26 }, { x: 19.5, y: 21 }, "mage");
  const up = { x: 0, y: -1 };
  assert.deepEqual(groundPoint(world, shooter, "W", up), { x: target.x, y: target.y });
  assert.deepEqual(groundPoint(world, shooter, "W", { x: 1, y: 0 }), { x: 27, y: 26 });
});

test("a hero can't walk through a tent, an ore boulder or a torch", () => {
  for (const solid of OBSTACLES) {
    const out = Math.hypot(solid.x, solid.y);
    const from = 1 - (solid.radius + 1.8) / out;
    const { shooter, world } = duel({ x: solid.x * from, y: solid.y * from }, HEDGE);

    for (let i = 0; i < 45; i += 1) {
      setHeroInput(shooter, solid.x - shooter.x, solid.y - shooter.y, 0, 1, false);
      step(world);
      const gap = Math.hypot(shooter.x - solid.x, shooter.y - solid.y) - solid.radius;
      assert.ok(gap > shooter.radius - 0.12, `${solid.x},${solid.y}: ${gap.toFixed(2)}`);
    }
  }
});

test("a golem lured out of its glade walks home", () => {
  for (const at of [
    { x: 23, y: 29 },
    { x: 35, y: 25 },
    { x: 7, y: 39 },
    { x: 21, y: 51 },
  ]) {
    const world = createWorld(3);
    step(world);
    const golem = [...world.units.values()].find((u) => u.champId === "frostgolem" && u.x > 0);
    assert.ok(golem);
    golem.x = at.x;
    golem.y = at.y;

    for (let i = 0; i < 1200; i += 1) {
      step(world);
    }

    const away = Math.hypot(golem.x - (golem.homeX ?? 0), golem.y - (golem.homeY ?? 0));
    assert.ok(away < 6, `from ${at.x},${at.y} it stopped ${away.toFixed(1)} from home`);
  }
});

test("a lunge cuts whoever it runs into, at any distance it can reach", () => {
  for (const far of [2, 3, 3.5, 4, 4.4]) {
    const { shooter, target, world } = duel({ x: 26, y: 12 }, { x: 26, y: 12 - far }, "rogue");
    shooter.abilities.Q.rank = 1;
    const before = target.hp;
    assert.equal(castAbility(world, shooter, "Q", { dir: { x: 0, y: -1 }, point: target }), true);

    for (let i = 0; i < 20; i += 1) {
      step(world);
    }

    assert.ok(target.hp < before - 20, `missed at ${far}`);
  }
});

test("a leap stopped by a stone slams down where the hero stands, not behind it", () => {
  const { shooter, target, world } = duel({ x: 20.5, y: 17 }, { x: 20.5, y: 12.6 }, "knight");
  const before = target.hp;
  assert.equal(castAbility(world, shooter, "JUMP", { dir: { x: 0, y: -1 }, point: target }), true);
  let slams = 0;

  for (let i = 0; i < 20; i += 1) {
    world.fx.length = 0;
    step(world);

    for (const e of world.fx) {
      if (e.t === "strike") {
        slams += 1;
        assert.ok(Math.hypot(e.x - shooter.x, e.y - shooter.y) < 0.5, `slam at ${e.x},${e.y}`);
      }
    }
  }

  assert.equal(slams, 1);
  assert.equal(target.hp, before);
});

test("heroes on one hilltop can hit each other across a notch in its edge", () => {
  assert.equal(firstCover(-4.35, 10.36, -10.75, 9.06), null);
});

test("bots don't shiver on the spot", () => {
  const world = createWorld(3);
  ensureBots(world);
  const seen = new Map<string, { x: number; y: number; way: number }[]>();
  const stuck = new Map<string, number>();
  const span = 60;

  for (let t = 0; t < 200 * 30; t += 1) {
    step(world);

    for (const u of world.units.values()) {
      if (u.kind !== "hero") {
        continue;
      }

      const trail = u.alive ? (seen.get(u.id) ?? []) : [];
      trail.push({ way: Math.atan2(u.moveY, u.moveX), x: u.x, y: u.y });
      seen.set(u.id, trail.slice(-span));
      const flips = trail.filter((p, i) => Math.cos(p.way - (trail[i - 1] ?? p).way) < -0.4);
      const wide = Math.max(...trail.map((p) => Math.hypot(p.x - u.x, p.y - u.y)));
      const shivers = trail.length >= span && flips.length >= 6 && wide < 1;
      const held = shivers ? (stuck.get(u.id) ?? 0) + 1 : 0;
      stuck.set(u.id, held);
      assert.ok(held < 60, `${u.champId} shivers at ${u.x.toFixed(1)},${u.y.toFixed(1)}`);
    }
  }
});

test("a crate stops even a piercing shot, and a torch on the dais stops an arrow", () => {
  const crate = [...createWorld(7).units.values()].find((u) => u.kind === "prop");
  assert.ok(crate);

  const { shooter, target, world } = duel(
    { x: crate.x - 2, y: crate.y },
    { x: crate.x + 2.4, y: crate.y },
  );

  world.units.set(crate.id, crate);

  const before = target.hp;

  spawnProjectile(world, shooter, {
    damage: 1,
    dirX: 1,
    dirY: 0,
    dtype: "physical",
    kind: "arrow",
    pierce: true,
    radius: 0,
    range: 20,
    speed: 28,
  });

  for (let i = 0; i < 40; i += 1) {
    step(world);
  }

  assert.equal(target.hp, before);
  assert.ok(crate.hp < crate.maxHp);

  for (const torch of THRONE_TORCHES) {
    const out = Math.hypot(torch.x, torch.y);
    const [nx, ny] = [-torch.y / out, torch.x / out];

    const cut = firstCover(
      torch.x - nx * 1.5,
      torch.y - ny * 1.5,
      torch.x + nx * 1.5,
      torch.y + ny * 1.5,
    );

    assert.ok(cut, `torch ${torch.x},${torch.y}`);
  }
});

test("a shot from high on a ramp reaches the hill past the ramp's inside corner", () => {
  const pairs = [
    [
      { x: 13.8, y: 4.9 },
      { x: 9.5, y: 2.7 },
    ],
    [
      { x: 13.7, y: -4.5 },
      { x: 5.8, y: 0.5 },
    ],
    [
      { x: 38.3, y: 6.8 },
      { x: 32.5, y: 3.7 },
    ],
  ] as const;

  for (const [from, to] of pairs) {
    assert.equal(shoot(from, to).hurt, true, `${from.x},${from.y}`);
  }
});

test("an arrow that clears a barrel flies on to the enemy behind it", () => {
  const prop = [...createWorld(7).units.values()].find((u) => u.champId === "barrel_large");
  assert.ok(prop);

  const aside = prop.radius + 0.6;

  const { shooter, target, world } = duel(
    { x: prop.x - 2.5, y: prop.y + aside },
    { x: prop.x + 2.5, y: prop.y + aside },
  );

  const before = target.hp;
  world.units.set(prop.id, prop);

  step(world);

  for (const u of world.units.values()) {
    if (u.kind === "creep") {
      world.units.delete(u.id);
    }
  }

  spawnProjectile(world, shooter, {
    damage: 50,
    dirX: 1,
    dirY: 0,
    dtype: "physical",
    hitRadius: 1.15,
    kind: "arrow",
    radius: 0,
    range: 12,
    speed: 28,
  });

  for (let i = 0; i < 20; i += 1) {
    step(world);
  }

  assert.ok(target.hp < before);
  assert.equal(prop.hp, prop.maxHp);
});

test("a barrel takes the whole blast for whoever stands behind it", () => {
  const prop = [...createWorld(7).units.values()].find((u) => u.champId === "barrel_large");
  assert.ok(prop);

  const { shooter, target, world } = duel(
    { x: prop.x - 3, y: prop.y },
    { x: prop.x + 1.4, y: prop.y },
  );

  step(world);

  for (const u of world.units.values()) {
    if (u.kind === "creep") {
      world.units.delete(u.id);
    }
  }

  const before = target.hp;
  world.units.set(prop.id, prop);

  spawnProjectile(world, shooter, {
    damage: 50,
    dirX: 1,
    dirY: 0,
    dtype: "magic",
    hitRadius: 0.55,
    kind: "fireball",
    radius: 2.5,
    range: 12,
    speed: 20,
  });

  for (let i = 0; i < 12; i += 1) {
    step(world);
  }

  assert.ok(prop.hp < prop.maxHp);
  assert.ok(target.hp >= before);
});

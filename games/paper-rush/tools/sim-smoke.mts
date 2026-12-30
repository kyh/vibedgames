import assert from "node:assert/strict";
import { test } from "node:test";
import { ability, fire, moveBlades, shift } from "../src/combat.ts";
import { BASE_Z, HALF_X, HALF_Z, courts } from "../src/map.ts";
import { RADIUS, eye, clearPath, floor } from "../src/motion.ts";
import { Match, heroes, heroIds, visible } from "../src/sim.ts";
import type { Hero, Input } from "../src/sim.ts";

const tick = 1 / 60;

const idle: Input = {
  ability: false,
  fire: false,
  forward: 0,
  jump: false,
  pitch: 0,
  reload: false,
  right: 0,
  shift: false,
  yaw: 0,
};

const advance = (match: Match, count: number, input: Partial<Input> = {}) => {
  const command = { ...idle, ...input };

  for (let i = 0; i < count; i += 1) {
    match.step(tick, command);
  }
};

const training = (hero: Hero = 0) => {
  const match = new Match(hero, 371);

  for (const a of match.actors.slice(1)) {
    a.hp = 0;
    a.respawn = 900;
  }

  return match;
};

test("a runner can vault center cover, steal and return using movement alone", () => {
  const match = training();

  for (let frame = 0; frame < 800 && match.score[0] === 0; frame += 1) {
    const returning = match.flags[1].carrier === 0;
    const z = match.player.z * (returning ? -1 : 1);
    match.step(tick, { ...idle, forward: 1, jump: z > 3 && z < 3.2, yaw: returning ? Math.PI : 0 });
  }

  assert.equal(match.score[0], 1);
  assert.equal(match.player.captures, 1);
  assert.ok(match.flags[1].home);
  assert.deepEqual(
    match.events.filter((e) => e.type === "flag").map((e) => e.action),
    ["take", "capture"],
  );
});

test("the home flag must be returned to score, and sudden death freezes on a capture", () => {
  const match = training();
  match.remaining = tick;
  match.player.z = -BASE_Z;
  advance(match, 1);
  assert.equal(match.remaining, 0);
  assert.equal(match.winner, null);
  assert.equal(match.flags[1].carrier, 0);
  match.player.z = BASE_Z;
  Object.assign(match.flags[0], { home: false, returnIn: 1, z: 15 });
  advance(match, 59);
  assert.equal(match.score[0], 0);
  advance(match, 1);
  assert.equal(match.winner, 0);
  const end = match.elapsed;
  advance(match, 60, { forward: 1 });
  assert.equal(match.elapsed, end);
  assert.equal(match.player.z, BASE_Z);
});

test("eliminations drop flags, friendly touch returns them, then the carrier respawns", () => {
  const match = training();
  const enemy = match.actors.at(3);
  assert.ok(enemy);
  enemy.revive();
  enemy.invulnerable = 0;
  enemy.hp = 1;
  enemy.z = BASE_Z;
  advance(match, 1);
  assert.equal(match.flags[0].carrier, enemy.id);
  advance(match, 1, { fire: true, yaw: Math.PI });
  assert.equal(match.player.kills, 1);
  assert.equal(match.flags[0].carrier, null);
  assert.equal(match.flags[0].returnIn, 12);
  advance(match, 20, { forward: -1 });
  assert.ok(match.flags[0].home);
  assert.ok(match.events.some((e) => e.type === "flag" && e.action === "return" && e.actor === 0));
  advance(match, 220);
  assert.equal(enemy.hp, heroes[enemy.hero].hp);
  assert.ok(enemy.invulnerable > 0);
  assert.equal(enemy.deaths, 1);
});

test("shots and dashes obey the same solid cover; magazine empties then auto-reloads", () => {
  const match = training();
  const a = match.player;
  const b = match.actors.at(3);
  assert.ok(b);
  b.revive();
  b.invulnerable = 0;
  a.x = 8;
  a.z = 12;
  b.x = 8;
  b.z = 3;
  assert.ok(!visible(eye(a), eye(b), match.court.boxes));
  fire(match, a);
  assert.equal(b.hp, heroes[b.hero].hp);
  b.hp = 0;
  b.respawn = 900;
  advance(match, 12, { shift: true });
  assert.equal(a.z, 10 + RADIUS);
  assert.equal(a.dash, 0);
  assert.ok(a.shift > 3);
  advance(match, 140, { fire: true });
  assert.equal(a.ammo, 0);
  assert.ok(a.reload > 0);
  advance(match, 80);
  assert.equal(a.ammo, heroes[a.hero].ammo);
});

test("Kite's blade homes and crosses a stationary target once per direction", () => {
  const match = training();
  const b = match.actors.at(3);
  assert.ok(b);
  b.revive();
  b.invulnerable = 0;
  b.z = 12;
  b.x = 1.2;
  ability(match, match.player);
  assert.equal(match.blades[0]?.target, b.id);

  for (let i = 0; i < 140; i += 1) {
    moveBlades(match, tick);
  }

  assert.equal(match.blades.length, 0);
  assert.equal(b.hp, heroes[b.hero].hp - 96);
});

test("Rook shields, fires a spread and knocks nearby enemies away", () => {
  const match = training(1);
  const b = match.actors.at(3);
  assert.ok(b);
  b.revive();
  b.invulnerable = 0;
  b.z = 18;
  shift(match, match.player);
  assert.equal(match.player.shield, 3);
  fire(match, b);
  const shieldedHit = Math.round(heroes[b.hero].damage * 1.45 * 0.49 * 0.22);
  assert.equal(match.player.hp, heroes[1].hp - shieldedHit);
  ability(match, match.player);
  assert.ok(b.pushZ < 0);
  assert.equal(b.hp, heroes[b.hero].hp - 78);
  fire(match, match.player);
  assert.ok(match.events.some((e) => e.type === "shot" && e.actor === 0 && e.to.length === 10));
});

test("Bloom leaps above low cover and heals only living teammates in range", () => {
  const match = training(2);
  const [, ally] = match.actors;
  const enemy = match.actors.at(3);
  assert.ok(ally && enemy);
  match.player.hp = 50;
  ally.hp = 50;
  ally.ability = 5;
  enemy.hp = 50;
  enemy.z = 19;
  advance(match, 1, { ability: true, shift: true });
  assert.equal(match.player.hp, 155);
  assert.equal(ally.hp, 155);
  assert.equal(enemy.hp, 50);
  assert.equal(match.actors[2]?.hp, 0);
  advance(match, 32);
  assert.ok(match.player.y > 3);
});

test("health packs heal once and recharge independently", () => {
  const match = training();
  const [pack] = match.packs;
  assert.ok(pack);
  Object.assign(match.player, { hp: 20, x: pack.x, z: pack.z });
  advance(match, 2);
  assert.equal(match.player.hp, 110);
  assert.ok(pack.cooldown > 9);
  advance(match, 600);
  assert.equal(pack.cooldown, 0);
});

test("bot teams navigate, contest objectives and finish a seeded match in bounds", () => {
  const match = new Match(0, 1);

  for (let i = 0; i < 60 * 240 && match.winner === null; i += 1) {
    match.step(tick, idle);

    if (i % 6 === 0) {
      for (const a of match.actors) {
        assert.ok(Math.abs(a.x) <= HALF_X - RADIUS && Math.abs(a.z) <= HALF_Z - RADIUS);
        assert.ok(a.y >= 0 && a.y < 7);
        assert.ok(
          !match.court.boxes.some(
            (b) =>
              a.y < b.height &&
              a.x > b.minX - RADIUS &&
              a.x < b.maxX + RADIUS &&
              a.z > b.minZ - RADIUS &&
              a.z < b.maxZ + RADIUS,
          ),
        );
      }
    }
  }

  assert.equal(match.winner, 1);
  assert.equal(match.score[1], 3);
  assert.ok(match.events.some((e) => e.type === "kill"));
  assert.ok(match.events.some((e) => e.type === "flag" && e.action === "drop"));
});

const place = (match: Match, id: number, z: number, x = 0) => {
  const actor = match.actors.at(id);
  assert.ok(actor);
  actor.revive();
  Object.assign(actor, { ability: 6, fire: 5, invulnerable: 0, shift: 5, x, z });

  return actor;
};

test("Vex blinks forward but cannot cross cover or leech through it", () => {
  const match = training(3);
  const a = match.player;
  shift(match, a);
  assert.equal(a.z, 14);
  const b = place(match, 3, 10);
  b.hp = 30;
  a.hp = 40;
  ability(match, a);
  assert.equal(b.hp, 0);
  assert.equal(a.hp, 70);
  const blocked = training(3);
  const runner = blocked.player;
  Object.assign(runner, { hp: 40, x: 8, z: 12 });
  const foe = place(blocked, 3, 4, 8);
  shift(blocked, runner);
  assert.ok(runner.z >= 10 + RADIUS && runner.z < 10.4);
  ability(blocked, runner);
  assert.equal(runner.hp, 40);
  assert.equal(foe.hp, heroes[foe.hero].hp);
});

test("Flint rams once per opponent and repairs on cooldown", () => {
  const match = training(4);
  const foe = place(match, 3, 17);
  match.player.hp = 90;
  advance(match, 18, { ability: true, shift: true });
  assert.equal(match.player.hp, 210);
  assert.equal(foe.hp, heroes[foe.hero].hp - 75);
  assert.ok(foe.pushZ < 0);
  assert.ok(match.player.z < 14);
  assert.ok(match.events.filter((e) => e.type === "hit" && e.actor === 0).length === 1);
});

test("Pulse fires three rounds on a tap, hastes nearby allies and refreshes the whole squad", () => {
  const match = training(5);
  const a = match.player;
  advance(match, 1, { fire: true });
  advance(match, 12);
  assert.equal(a.ammo, heroes[5].ammo - 3);
  const ally = place(match, 1, 19);
  const far = place(match, 2, 3);
  const foe = place(match, 3, 16);
  ally.ammo = 2;
  far.ammo = 0;
  far.reload = 1;
  foe.ammo = 2;
  shift(match, a);
  assert.equal(ally.haste, 4);
  assert.equal(a.haste, 4);
  assert.equal(far.haste, 0);
  assert.equal(foe.haste, 0);
  ability(match, a);
  assert.equal(far.reload, 0);
  assert.equal(far.ammo, heroes[far.hero].ammo);
  assert.equal(ally.ammo, heroes[ally.hero].ammo);
  assert.equal(ally.ability, 3);
  assert.equal(a.ability, heroes[5].ability);
  assert.equal(a.shift, heroes[5].shift - 3);
  assert.equal(foe.ammo, 2);
});

test("Wisp vaults backward and boosts damage without permanently buffing the rifle", () => {
  const match = training(6);
  const a = match.player;
  const foe = place(match, 4, 11);
  a.pitch = Math.atan2(-0.43, 10);
  ability(match, a);
  fire(match, a);
  assert.equal(foe.hp, heroes[foe.hero].hp - Math.round(heroes[6].damage * 1.45));
  foe.hp = 0;
  foe.respawn = 900;
  advance(match, 18, { shift: true });
  assert.ok(a.y > 1.5 && a.z > 26);
  assert.ok(a.boost > 3);
  advance(match, 222);
  assert.equal(a.boost, 0);
  assert.equal(a.y, 0);
});

test("Volt sprints, reloads and chains three distinct lightning hits without friendly fire", () => {
  const match = training(7);
  const a = match.player;
  a.ammo = 1;
  a.reload = 1;
  const targets = [place(match, 3, 17), place(match, 4, 10), place(match, 5, 3)];
  const friend = place(match, 2, 12, 1);
  shift(match, a);
  assert.equal(a.ammo, heroes[7].ammo);
  assert.equal(a.haste, 3);
  assert.equal(a.reload, 0);
  ability(match, a);
  assert.deepEqual(
    targets.map((b) => heroes[b.hero].hp - b.hp),
    [66, 53, 40],
  );
  assert.equal(friend.hp, heroes[friend.hero].hp);
  assert.equal(match.events.filter((e) => e.type === "link").length, 3);
});

test("Tide pulls nearby enemies, deals area damage and slows their movement", () => {
  const match = training(8);
  const b = place(match, 3, 15);
  const far = place(match, 4, 8);
  shift(match, match.player);
  assert.ok(b.pushZ > 0);
  assert.equal(far.pushZ, 0);
  ability(match, match.player);
  assert.equal(b.slow, 3);
  assert.equal(b.hp, heroes[b.hero].hp - 65);
  assert.equal(far.slow, 0);
  advance(match, 6);
  assert.ok(b.z > 16);
  assert.ok(Math.hypot(b.vx, b.vz) <= heroes[b.hero].speed * 0.5);
});

test("Sol shields local allies, targets the most wounded teammate at range and can heal self", () => {
  const match = training(9);
  const a = match.player;
  const ally = place(match, 1, 20, 3);
  const far = place(match, 2, 3);
  a.hp -= 80;
  ally.hp -= 25;
  far.hp -= 140;
  shift(match, a);
  assert.equal(a.shield, 2);
  assert.equal(ally.shield, 2);
  assert.equal(far.shield, 0);
  ability(match, a);
  assert.equal(far.hp, heroes[far.hero].hp - 5);
  assert.equal(a.hp, heroes[9].hp - 80);
  a.ability = 0;
  ability(match, a);
  assert.equal(a.hp, heroes[9].hp);
});

test("seeded squads are reproducible, balanced, varied and include every bot hero", () => {
  const seen = new Set<Hero>();

  for (const hero of heroIds) {
    for (let seed = 0; seed < 8; seed += 1) {
      const match = new Match(hero, seed * 113);
      const ids = match.actors.map((a) => a.hero);
      assert.deepEqual(
        ids,
        new Match(hero, seed * 113).actors.map((a) => a.hero),
      );
      assert.equal(new Set(ids).size, 6);

      for (const id of ids.slice(1)) {
        seen.add(id);
      }

      for (const team of [ids.slice(0, 3), ids.slice(3)]) {
        for (const pool of [
          [0, 3, 6, 7],
          [1, 4, 8],
          [2, 5, 9],
        ]) {
          assert.equal(team.filter((id) => pool.includes(id)).length, 1);
        }
      }
    }
  }

  assert.deepEqual(seen, new Set(heroIds));
});

test("every arena starts with clear players, stands and health pickups", () => {
  for (const court of courts) {
    const match = new Match(0, 97, court);

    for (const location of [...match.actors, ...match.packs, ...match.flags]) {
      assert.ok(clearPath(location, location, court.boxes), court.name);
    }

    assert.ok(clearPath(match.player, { x: 0, z: 16 }, court.boxes), court.name);
  }
});

test("new maps break opposing spawn sightlines and bots complete flag runs", () => {
  for (const court of courts.slice(1)) {
    const match = new Match(0, 1, court);

    for (const blue of match.actors.slice(0, 3)) {
      for (const red of match.actors.slice(3)) {
        assert.ok(!visible(eye(blue), eye(red), court.boxes), court.name);
      }
    }

    for (let i = 0; i < 60 * 240 && match.winner === null; i += 1) {
      match.step(tick, idle);
    }

    assert.notEqual(match.winner, null, court.name);
    assert.ok(
      match.events.some((e) => e.type === "flag" && e.action === "capture"),
      court.name,
    );
  }
});

test("arena collision is isolated per match and Skyport's second cargo tier is reachable", () => {
  const skyport = courts.find((court) => court.id === "skyport");
  const lotus = courts.find((court) => court.id === "lotus");
  assert.ok(skyport && lotus);
  const first = new Match(0, 1, skyport);
  const second = new Match(0, 1, lotus);
  const perch = { x: -8, z: 8.5 };

  assert.equal(floor(perch, first.court.boxes), 2.4);
  assert.equal(floor(perch, second.court.boxes), 0);
  first.player.x = -8;
  first.player.z = 15.5;
  advance(first, 1, { forward: 1, jump: true });
  advance(first, 32, { forward: 1 });
  assert.equal(first.player.y, 1.2);
  advance(first, 1, { forward: 1, jump: true });
  advance(first, 18, { forward: 1 });
  advance(first, 14);
  assert.equal(first.player.y, 2.4);
});

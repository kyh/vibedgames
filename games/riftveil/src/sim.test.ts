import assert from "node:assert/strict";
import { test } from "node:test";
import { strikesIn } from "./abilities.ts";
import { altitude, cover, jumpHeight, jumpTime } from "./arena.ts";
import { ai } from "./bots.ts";
import { boltFor } from "./combat.ts";
import { heroes, spellsFor } from "./heroes.ts";
import type { Spell } from "./heroes.ts";
import { closingTime, fresh, predictMotion, roundTime, step, upgradesFor } from "./sim.ts";
import { at } from "./state.ts";
import type { Fighter, Game, Input } from "./state.ts";
import { inputPacket, latchInput, snapshot, worldPacket } from "./wire.ts";

const dt = 1 / 60;

const near = (value: number, expected: number, slack = 1e-6) => {
  assert.ok(Math.abs(value - expected) <= slack, `${value} should be ${expected}`);
};

const press = (slot: number, more: Input = {}) => ({
  keys: Array.from({ length: 6 }, (_, i) => i === slot),
  ...more,
});

const find = (kind: string) => {
  for (const [kit, hero] of heroes.entries()) {
    const slot = hero.spells.findIndex((spell) => spell.kind === kind);

    if (slot !== -1) {
      const spell: Spell = at(hero.spells, slot);

      return { kit, slot, spell };
    }
  }

  throw new RangeError(`No hero has ${kind}`);
};

const duel = (gap = 4, kit = 0, foe = 0) => {
  const s = fresh(2, [kit, foe]);
  s.phase = "fight";
  s.time = 60;
  Object.assign(at(s.p, 0), { x: -5, z: 8, fx: 1, fz: 0 });
  Object.assign(at(s.p, 1), { x: gap - 5, z: 8, fx: -1, fz: 0 });

  return s;
};

const run = (s: Game, seconds: number, inputs: Input[] = []) => {
  for (let n = Math.round(seconds * 60); n > 0; n -= 1) {
    step(s, inputs);
  }
};

const cast = (kind: string, gap: number, aim?: { x: number; z: number }) => {
  const { kit, slot, spell } = find(kind);
  const s = duel(gap, kit);
  const foe = at(s.p, 1);
  step(s, [press(slot, { aim: aim ?? { x: foe.x, z: foe.z } })]);

  return { s, slot, spell, caster: at(s.p, 0), foe };
};

const heard = (s: Game, k: string, i?: number) =>
  s.events.filter((e) => e.k === k && (i === undefined || e.i === i));

const ability = heroes.flatMap((hero) => hero.spells.slice(2).map(({ kind }) => kind));
const guards = new Set(["mirror", "shell", "jade", "shroud"]);

const placed = new Set([
  "bladefall",
  "meteor",
  "quake",
  "blizzard",
  "zero",
  "daybreak",
  "zenith",
  "ravens",
  "singularity",
]);

test("every attack lands for its damage and no more", () => {
  for (const [kit, hero] of heroes.entries()) {
    const [{ kind }] = hero.spells;
    const s = duel(3, kit);
    step(s, [press(0)]);
    run(s, 0.3);
    const bolts = kind === "salvo" ? 3 : 1;
    const { damage } = boltFor(kind);
    assert.deepEqual(
      heard(s, "hit").map((e) => [e.i, e.owner, e.spell, e.damage]),
      Array.from({ length: bolts }, () => [1, 0, kind, damage]),
    );
    assert.equal(at(s.p, 1).h, 100 - bolts * damage);
    assert.equal(s.shots.length, 0);
  }
});

test("fire burns for one health every half second, and a new hit does not multiply it", () => {
  const s = duel(3, 3);
  const foe = at(s.p, 1);
  step(s, [press(0)]);
  run(s, 2.5);
  assert.equal(foe.h, 100 - boltFor("spark").damage - 3);
  assert.equal(heard(s, "burn").length, 3);
  assert.equal(foe.burn, 0);

  const rapid = duel(3, 3);

  for (let n = 0; n < 120; n += 1) {
    step(rapid, [press(0)]);
    Object.assign(at(rapid.p, 1), { x: -2, z: 8, vx: 0 });
  }

  assert.ok(heard(rapid, "hit").length >= 4);
  assert.ok(heard(rapid, "burn").length <= 4);
});

test("ice slows a walk by 30 percent but never a dodge", () => {
  const s = duel(3, 2);
  const foe = at(s.p, 1);
  step(s, [press(0)]);
  run(s, 0.1);
  near(foe.chill, 1.2, 0.1);
  foe.chill = 1;
  foe.vx = 0;
  const quick = structuredClone(foe);
  quick.chill = 0;
  const dodging = structuredClone(foe);
  run(s, 0.9, [{}, { z: 1 }]);

  for (let n = 0; n < 54; n += 1) {
    predictMotion(quick, { z: 1 }, dt, s.coverHp);
  }

  near(foe.dz / quick.dz, 0.7);
  const { z } = dodging;
  predictMotion(dodging, press(1, { z: 1 }), dt, s.coverHp);
  near(dodging.z - z, 27 / 60);
});

test("lightning slows the recharge of attacks, not of dodges and guards", () => {
  const s = duel(3, 4, 0);
  const foe = at(s.p, 1);
  step(s, [press(2, { aim: { x: foe.x, z: foe.z } })]);

  while (foe.shock === 0) {
    step(s, []);
  }

  assert.equal(foe.shock, 2);
  foe.cd.fill(3);
  run(s, 2);
  assert.deepEqual(
    foe.cd.map((left) => Math.round(left)),
    [2, 1, 2, 2, 1, 2],
  );
});

test("a spell winds up, takes hold where it was aimed, and recharges from the press", () => {
  for (const kind of ability) {
    const { s, slot, spell, caster } = cast(kind, 5);
    assert.equal(caster.cd[slot], spell.cooldown);
    assert.equal(heard(s, "cast").length, 1);
    assert.equal(heard(s, "release").length, 0);
    run(s, spell.windup - 2 * dt, [{ aim: { x: -9, z: 8 } }]);
    assert.equal(caster.castSlot, slot);
    near(caster.fx, 1);
    run(s, 3 * dt, [{ aim: { x: -9, z: 8 } }]);
    assert.equal(caster.castSlot, -1);
    const [event] = heard(s, "release");
    assert.equal(event?.spell, kind);

    if (spell.area !== "self") {
      assert.deepEqual([event?.tx, event?.tz], [0, 8]);
    }
  }
});

test("a spell aimed well past its range is refused and costs nothing", () => {
  for (const kind of ability) {
    const { slot, spell, kit } = find(kind);
    const s = duel(5, kit);
    const a = at(s.p, 0);
    const beyond = { x: a.x + spell.range + 1.3, z: a.z };
    step(s, [press(slot, { aim: beyond })]);
    const allowed = spell.area === "self";
    assert.equal(a.castSlot === slot, allowed);
    assert.equal(a.cd[slot], allowed ? spell.cooldown : 0);
    step(s, [press(slot, { aim: { x: Number.NaN, z: 0 } })]);
    assert.equal(a.castSlot === slot, allowed);
    step(s, [press(slot, { aim: { x: a.x + spell.range, z: a.z } })]);
    assert.equal(a.castSlot, slot);
  }
});

test("a mark just past the rim, as the host sees a guest who backs away, lands on the rim", () => {
  for (const kind of ability) {
    const { slot, spell, kit } = find(kind);
    const s = duel(5, kit);
    const a = at(s.p, 0);
    step(s, [press(slot, { aim: { x: a.x + spell.range + 1, z: a.z } })]);
    assert.equal(a.castSlot, slot);
    near(a.castX - a.x, spell.area === "self" ? 0 : spell.range);
  }
});

test("each striking spell hurts a foe in its area once it lands, and spares one outside", () => {
  for (const kind of ability) {
    if (guards.has(kind)) {
      continue;
    }

    const { spell } = find(kind);
    const inside = spell.area === "point" ? 8 : 3;
    const struck = cast(kind, inside);
    run(struck.s, 4);
    assert.ok(struck.foe.h < 98, `${kind} left ${struck.foe.h}`);
    assert.ok(heard(struck.s, "hit").every((e) => e.owner === 0 && e.spell === kind));
    assert.equal(struck.s.zones.length, 0);

    const missed = cast(kind, inside, { x: -5, z: 8 + (spell.area === "point" ? 7 : 5) });
    Object.assign(missed.foe, { x: 5, z: 2, vx: 0, vz: 0 });
    run(missed.s, 4);
    assert.equal(missed.foe.h, 100, `${kind} strayed`);
  }
});

test("a wedge strikes only what is in front", () => {
  for (const [kind, turned] of [
    ["crescent", 1.5],
    ["thunderclap", 1.2],
  ] as const) {
    for (const angle of [0, 0.6, turned, Math.PI]) {
      const aim = { x: -5 + 3 * Math.cos(angle), z: 8 + 3 * Math.sin(angle) };
      const { s, foe } = cast(kind, 4, aim);
      run(s, 0.5);
      assert.equal(foe.h < 100, angle < 1);
    }
  }
});

const behind = (index: number, kit = 0) => {
  const s = duel(4, kit);
  const c = at(cover, index);
  Object.assign(at(s.p, 0), { x: c.x - 2.2, z: c.z });
  Object.assign(at(s.p, 1), { x: c.x + 2.2, z: c.z });

  return s;
};

const stone = cover.findIndex((c) => !c.crystal);

test("stone stops lanes, wedges and waves, but not what falls from above", () => {
  for (const kind of ability) {
    if (guards.has(kind)) {
      continue;
    }

    const { kit, slot } = find(kind);
    const s = behind(stone, kit);
    const foe = at(s.p, 1);
    step(s, [press(slot, { aim: { x: foe.x, z: foe.z } })]);
    run(s, 3.4);
    assert.equal(foe.h < 100, placed.has(kind), kind);
  }
});

test("a crystal takes three bolts, and great blows break it at once", () => {
  const s = behind(0);
  const foe = at(s.p, 1);

  for (const left of [2, 1, 0]) {
    at(s.p, 0).cd[0] = 0;
    step(s, [press(0)]);
    run(s, 0.3);
    assert.equal(s.coverHp[0], left);
    assert.equal(foe.h, 100);
  }

  assert.equal(heard(s, "shatter").length, 1);
  at(s.p, 0).cd[0] = 0;
  step(s, [press(0)]);
  run(s, 0.3);
  assert.ok(foe.h < 100);

  for (const kind of ["riftbreak", "meteor", "corona", "dragon", "cyclone"]) {
    const { kit, slot } = find(kind);
    const broken = behind(0, kit);
    step(broken, [press(slot, { aim: { x: 0.5, z: 0 } })]);
    run(broken, 2.5);
    assert.equal(broken.coverHp[0], 0, kind);
  }
});

test("stone never breaks and a bolt stops at the nearest thing in its way", () => {
  const s = behind(stone);
  step(s, [press(0)]);
  run(s, 1);
  assert.equal(at(s.p, 1).h, 100);
  assert.equal(s.coverHp[stone], 1);

  const three = fresh(3);
  three.phase = "fight";
  three.time = 60;
  Object.assign(at(three.p, 0), { x: -5, z: 8 });
  Object.assign(at(three.p, 1), { x: 1, z: 8 });
  Object.assign(at(three.p, 2), { x: -2, z: 8 });
  step(three, [press(0, { aim: { x: 5, z: 8 } })]);
  run(three, 0.5);
  assert.equal(at(three.p, 1).h, 100);
  assert.ok(at(three.p, 2).h < 100);
});

test("a jump clears bolts and what runs along the floor, not a beam", () => {
  for (const [kind, safe] of [
    ["flare", true],
    ["riftbreak", true],
    ["quake", true],
    ["sunlance", false],
    ["dragon", false],
  ] as const) {
    const { kit, slot, spell } = find(kind);
    const s = duel(slot === 0 ? 7 : 4, kit);
    const foe = at(s.p, 1);
    step(s, [press(slot, { aim: { x: foe.x, z: foe.z } })]);
    const wait = slot === 0 ? 0 : spell.windup + (kind === "quake" ? 0.3 : -0.1);
    run(s, wait);
    step(s, [{}, { jump: true }]);
    run(s, 0.5);
    assert.equal(foe.h === 100, safe, kind);
  }
});

test("a dodge on the same tick beats a blow from either seat", () => {
  for (const seat of [0, 1]) {
    const s = duel(3, 0, 0);
    const a = at(s.p, seat);
    const striker = at(s.p, 1 - seat);
    const swing = press(2, { aim: { x: a.x, z: a.z } });
    step(s, seat === 1 ? [swing] : [{}, swing]);

    while (striker.cast > 1.5 * dt) {
      step(s, []);
    }

    const dodge = press(1, { z: 1 });
    step(s, seat === 1 ? [{}, dodge] : [dodge]);
    assert.equal(striker.castSlot, -1);
    assert.equal(a.h, 100);
  }
});

test("two deadly blows on the same tick both land, and the round is replayed", () => {
  const s = duel(3);
  at(s.p, 0).up = [1, 2];
  at(s.p, 0).h = 5;
  at(s.p, 1).h = 5;
  step(s, [press(2, { aim: { x: -2, z: 8 } }), press(2, { aim: { x: -5, z: 8 } })]);
  run(s, 0.4);
  assert.equal(s.phase, "draw");
  assert.deepEqual(s.score, [0, 0]);
  run(s, 2.6);
  assert.equal(s.phase, "ready");
  assert.equal(s.round, 1);
  assert.equal(at(s.p, 0).h, 100);
  assert.deepEqual(at(s.p, 0).up, [1, 2]);
});

test("Mirror Guard turns a bolt back on its caster, with the credit", () => {
  const s = duel(4, 3, 0);
  at(s.p, 0).h = 1 + boltFor("spark").damage;
  step(s, [{}, press(4)]);
  run(s, 0.15);
  step(s, [press(0)]);
  run(s, 1);
  assert.equal(at(s.p, 1).h, 100);
  assert.equal(heard(s, "return").length, 1);
  assert.equal(at(s.p, 0).h, 0);
  assert.equal(heard(s, "ko", 0).at(-1)?.owner, 1);
  assert.equal(s.win, 1);
});

test("Magma Shell turns most of a blow, cannot be thrown, and bursts at its end", () => {
  const s = duel(3, 1, 0);
  const a = at(s.p, 0);
  const foe = at(s.p, 1);
  step(s, [press(4), press(5, { aim: { x: a.x, z: a.z } })]);
  run(s, 0.9);
  assert.equal(heard(s, "hit", 0).length, 1);
  assert.ok(a.h > 90 && a.h < 100);
  assert.equal(a.reel, 0);
  assert.equal(foe.h, 100);
  Object.assign(foe, { x: a.x + 3, z: a.z });
  run(s, 1);
  assert.equal(a.aura, "");
  assert.equal(heard(s, "strike", 0).at(0)?.spell, "shell");
  assert.ok(foe.h < 100);
});

test("Jade Wind heals what it says, sheds every effect and quickens the step", () => {
  const { slot, spell, kit } = find("jade");
  const s = duel(8, kit);
  const a = at(s.p, 0);
  Object.assign(a, { h: 50, burn: 2, burnOwner: 1, chill: 2, shock: 2 });
  step(s, [press(slot)]);
  run(s, 0.2);
  const healed = Number(/Heal (?<amount>\d+)/u.exec(spell.description)?.groups?.amount);
  assert.equal(a.h, 50 + healed);
  assert.deepEqual([a.burn, a.chill, a.shock], [0, 0, 0]);
  run(s, 1, [{ x: 1 }]);
  assert.ok(a.dx > 8);
  a.h = 95;
  a.cd[slot] = 0;
  step(s, [press(slot)]);
  run(s, 0.2);
  assert.equal(a.h, 100);
});

test("Shroud lets bolts, blows and flames pass until its fighter strikes", () => {
  const s = duel(3, 5, 0);
  const a = at(s.p, 0);
  Object.assign(a, { burn: 2, burnOwner: 1 });
  step(s, [press(4)]);
  run(s, 0.1);
  const { h } = a;
  step(s, [{}, press(0)]);
  run(s, 0.3);
  step(s, [{}, press(2, { aim: { x: a.x, z: a.z } })]);
  run(s, 0.5);
  assert.equal(a.aura, "shroud");
  assert.equal(a.h, h);
  step(s, [press(0)]);
  step(s, []);
  assert.equal(a.aura, "");
});

test("Absolute Zero freezes for a second: no step, dodge or spell, then all of them", () => {
  const { s, foe } = cast("zero", 6);
  run(s, 1);
  step(s, [{}, press(5, { aim: { x: -5, z: 8 } })]);
  assert.equal(foe.castSlot, 5);

  while (foe.root === 0) {
    step(s, []);
  }

  assert.equal(foe.castSlot, -1);
  assert.ok(at(foe.cd, 5) <= 1.5);
  foe.vx = 0;
  foe.vz = 0;
  const { x, z } = foe;
  run(s, 0.95, [{}, { ...press(1, { z: 1 }), jump: true }]);
  assert.deepEqual([foe.x, foe.z, foe.dash, foe.air], [x, z, 0, 0]);
  run(s, 0.1);
  step(s, [{}, press(1, { z: 1 })]);
  assert.ok(foe.dash > 0);
});

test("a heavy blow throws its victim, breaks a cast, and can be dodged out of", () => {
  for (const escapes of [false, true]) {
    const { s, foe } = cast("riftbreak", 4);
    run(s, 0.3);
    step(s, [{}, press(5, { aim: { x: -5, z: 8 } })]);

    while (foe.reel === 0) {
      step(s, []);
    }

    assert.equal(heard(s, "hit").at(-1)?.heavy, true);
    assert.equal(foe.castSlot, -1);
    near(at(foe.cd, 5), 1.5);
    run(s, 0.2);
    assert.ok(altitude(foe) > 0.5);
    step(s, [{}, press(2, { aim: { x: -5, z: 8 } })]);
    assert.equal(foe.castSlot, -1);

    if (escapes) {
      step(s, [{}, press(1, { z: 1 })]);
      assert.ok(foe.dash > 0);
      assert.deepEqual([foe.reel, foe.vx, foe.vz], [0, 0, 0]);
    } else {
      run(s, 0.8);
      step(s, [{}, press(2, { aim: { x: foe.x - 3, z: foe.z } })]);
      assert.equal(foe.castSlot, 2);
    }
  }
});

test("a fighter on the ground is not thrown a second time", () => {
  const s = duel(3, 0);
  const foe = at(s.p, 1);
  foe.reel = 0.5;
  step(s, [press(5, { aim: { x: foe.x, z: foe.z } })]);
  foe.reel = 0.8;
  run(s, 0.6);
  const hit = heard(s, "hit").at(-1);
  assert.equal(hit?.spell, "riftbreak");
  assert.equal(hit.heavy, false);
});

test("a cast broken by a foe is told, one given up for a dodge is not", () => {
  for (const [kind, lock] of [
    ["riftbreak", "reel"],
    ["zero", "root"],
  ] as const) {
    const { s, foe } = cast(kind, 4);

    while (foe[lock] === 0) {
      if (foe.castSlot < 0) {
        foe.cd[5] = 0;
      }

      step(s, [{}, press(5, { aim: { x: -5, z: 8 } })]);
      foe.cast = 0.3;
    }

    const told = heard(s, "fizzle").map((e) => [e.i, e.owner, e.spell]);
    assert.deepEqual(told, [[1, 0, "riftbreak"]]);
  }

  const { s } = cast("riftbreak", 4);
  step(s, [press(1, { z: 1 })]);
  assert.equal(heard(s, "fizzle").length, 0);
});

test("a held spell begins on the first free frame after a throw, a freeze, a cast or a leap", () => {
  const aim = { x: -1, z: 8 };

  for (const bond of [
    { reel: 0.5 },
    { root: 0.5 },
    { hold: 0.3 },
    { leap: 0.4 },
    { dash: 0.1 },
    { castSlot: 5, cast: 0.2, castX: -1, castZ: 8 },
  ]) {
    const s = duel(14);
    const a = at(s.p, 0);
    Object.assign(a, bond);
    let free = false;

    for (let n = 0; n < 60 && !free; n += 1) {
      step(s, [press(3, { aim })]);
      free = a.castSlot === 3;
      const bound = a.reel + a.root + a.leap + a.dash + a.hold > 0 || a.castSlot === 5;
      assert.ok(free || bound);
    }

    assert.ok(free);
  }
});

test("an attack, a dash or a jump pressed 150 ms too early comes on the first ready frame", () => {
  const early = Math.round(0.15 * 60);

  for (const [slot, wait, heardAs] of [
    [0, 0.15, "fire"],
    [1, 0.15, "dash"],
  ] as const) {
    const s = duel(14);
    at(s.p, 0).cd[slot] = wait;
    step(s, [press(slot)]);
    run(s, (early - 2) * dt);
    assert.equal(heard(s, heardAs).length, 0);
    run(s, 2 * dt);
    assert.equal(heard(s, heardAs).length, 1);
    run(s, 2);
    assert.equal(heard(s, heardAs).length, 1);
  }

  const s = duel(14);
  const a = at(s.p, 0);
  step(s, [{ jump: true }]);
  step(s, []);
  step(s, [{ jump: true }]);

  while (a.air > 0.15) {
    step(s, []);
  }

  step(s, [{ jump: true }]);
  run(s, 0.25);
  assert.equal(heard(s, "jump").length, 2);
});

test("a press much too early is forgotten, and a jump is ready again at once after landing", () => {
  const s = duel(14);
  const a = at(s.p, 0);
  a.cd[0] = 0.4;
  step(s, [press(0)]);
  run(s, 1);
  assert.equal(heard(s, "fire").length, 0);
  step(s, [{ jump: true }]);

  while (a.air > 0) {
    step(s, []);
  }

  assert.ok(a.jumpCd <= 0.15);
  run(s, 0.1);
  step(s, [{ jump: true }]);
  assert.equal(a.air, jumpTime);
});

test("a jump falls one and a half to two times as steeply as it rises", () => {
  const top = Array.from({ length: 65 }, (_, k) => k / 100).toSorted(
    (a, b) => jumpHeight(b) - jumpHeight(a),
  );

  const fall = at(top, 0);
  const steeper = (jumpTime - fall) / fall;
  assert.ok(steeper >= 1.5 && steeper <= 2);
  near(jumpHeight(fall), 1.68, 0.01);
  near(jumpHeight(0), 0);
  near(jumpHeight(jumpTime), 0);
});

test("everyone starts face to face with one rival, and can back away for two seconds", () => {
  for (const seats of [2, 8]) {
    for (let i = 0; i < seats; i += 1) {
      const s = fresh(seats);
      s.phase = "fight";
      s.time = roundTime;
      const a = at(s.p, i);
      const b = at(s.p, a.foe);
      assert.equal(b.foe, i);
      near(a.fx, -b.fx);
      near(a.fz, -b.fz);
      const away = { x: -a.fx, z: -a.fz };
      const inputs = s.p.map((_, j) => (j === i ? away : {}));

      for (let n = 0; n < 120; n += 1) {
        step(s, inputs);
        assert.ok(Math.hypot(a.x, a.z) < s.r);
      }

      assert.equal(a.h, 100);
    }
  }
});

test("a seat that changes hero drops the old aura and strikes nobody with it", () => {
  for (const { kit, slot } of ["mirror", "shell", "jade", "shroud"].map(find)) {
    for (const next of heroes.keys()) {
      const s = duel(3, kit);
      const a = at(s.p, 0);
      step(s, [press(slot)]);
      run(s, 0.2);
      assert.notEqual(a.aura, "");
      a.kit = next;
      step(s, []);
      assert.equal(a.aura !== "", next === kit);
      run(s, 3.5);
      assert.ok(heard(s, "strike").every(({ radius = 0 }) => radius > 0));
      assert.equal(heard(s, "strike").length, next === kit && slot === 4 && kit === 1 ? 1 : 0);
    }
  }
});

test("a dodge breaks off a spell, which is then ready again soon", () => {
  const { s, slot, caster } = cast("riftbreak", 4);
  run(s, 0.2);
  step(s, [press(1, { z: 1 })]);
  assert.equal(caster.castSlot, -1);
  assert.equal(caster.cd[slot], 1.5);
  run(s, 1);
  assert.equal(heard(s, "release").length, 0);
  assert.equal(s.zones.length, 0);
});

test("every spell leaves its caster free to act again within a second and a half", () => {
  for (const kind of ability) {
    const { s, caster, slot } = cast(kind, 8);
    run(s, 1.5);
    step(s, [press(slot === 2 ? 3 : 2, { aim: { x: caster.x + 1, z: caster.z } })]);
    assert.notEqual(caster.castSlot, -1, kind);
  }
});

test("Bladefall drops six swords, and the ravens and storms keep their beat", () => {
  for (const [kind, k, count] of [
    ["bladefall", "strike", 6],
    ["blizzard", "strike", 6],
    ["daybreak", "strike", 6],
    ["ravens", "hit", 5],
  ] as const) {
    const { s, foe } = cast(kind, 8);

    for (let n = 0; n < 240; n += 1) {
      Object.assign(foe, { x: 3, z: 8, vx: 0, vz: 0 });
      step(s, []);
    }

    assert.equal(heard(s, k).length, count, kind);
  }
});

test("Daybreak heals its caster only on the warm ground", () => {
  for (const inside of [true, false]) {
    const { kit, slot } = find("daybreak");
    const s = duel(9, kit);
    const a = at(s.p, 0);
    a.h = 40;
    step(s, [press(slot, { aim: { x: inside ? -5 : 2, z: 8 } })]);
    run(s, 3.5);
    assert.equal(a.h > 40, inside);
    assert.equal(heard(s, "heal").length, inside ? 6 : 0);
  }
});

test("Reap gives back a third of what it takes, and Frost Bloom erases enemy bolts only", () => {
  const { kit, slot } = find("reap");
  const s = duel(3, kit);
  const a = at(s.p, 0);
  a.h = 50;
  step(s, [press(slot)]);
  run(s, 0.4);
  near(a.h - 50, (100 - at(s.p, 1).h) * 0.35);

  const bloom = duel(6, 2);
  step(bloom, [press(4), {}]);
  run(bloom, 0.1);
  bloom.shots.push(
    { id: 900, i: 1, x: -2, z: 8, vx: 0, vz: 0, life: 9, kind: "flare", bonus: 0 },
    { id: 901, i: 0, x: -3, z: 8, vx: 0, vz: 0, life: 9, kind: "shard", bonus: 0 },
  );
  run(bloom, 0.3);
  assert.deepEqual(
    bloom.shots.map((q) => q.id),
    [901],
  );
});

test("Singularity drags foes to its middle and Cyclone carries them along", () => {
  const hole = cast("singularity", 8, { x: 0, z: 8 });
  run(hole.s, 1.3);
  assert.ok(hole.foe.x < 1);

  const wind = cast("cyclone", 3);
  run(wind.s, 2);
  assert.ok(wind.foe.x > 3);
});

test("Skybreaker lands its caster on the mark, and nothing touches the leap", () => {
  const { s, caster } = cast("quake", 9, { x: 0, z: 8 });
  run(s, 0.35);
  assert.ok(altitude(caster) > 1);
  step(s, [{}, press(0)]);
  run(s, 0.25);
  assert.equal(caster.h, 100);
  run(s, 0.2);
  near(caster.x, 0, 0.1);
  near(altitude(caster), 0);
});

test("Storm Dragon carries its caster through foes and crystal, and stops before stone", () => {
  const { s, caster, foe } = cast("dragon", 4);
  run(s, 0.8);
  assert.ok(caster.x > 5);
  assert.ok(foe.h < 100);
  const wall = behind(stone, 4);
  const a = at(wall.p, 0);
  const c = at(cover, stone);
  a.x = c.x - 5;
  step(wall, [press(5, { aim: { x: c.x, z: c.z } })]);
  run(wall, 0.8);
  assert.ok(a.x > c.x - 3 && a.x < c.x - c.radius - 0.4);
});

test("the more a fighter is hurt, the further a blow sends it", () => {
  const launches = [100, 30].map((h) => {
    const s = duel(3);
    at(s.p, 1).h = h;
    step(s, [press(0)]);

    while (heard(s, "hit").length === 0) {
      step(s, []);
    }

    return at(heard(s, "hit"), 0).pushX ?? 0;
  });

  assert.ok(at(launches, 1) > 1.7 * at(launches, 0));
});

test("the dead press keys in vain, but what they cast still lands", () => {
  const s = fresh(3, [1, 0, 0]);
  s.phase = "fight";
  s.time = 60;
  Object.assign(at(s.p, 0), { x: -5, z: 8 });
  const foe = at(s.p, 1);
  Object.assign(foe, { x: 3, z: 8 });
  step(s, [press(3, { aim: { x: 3, z: 8 } })]);
  run(s, 0.5);
  const body = at(s.p, 0);
  body.h = 0;
  step(s, []);
  const { x, z } = body;
  const { id } = s;

  for (const slot of [0, 1, 2, 4]) {
    step(s, [press(slot, { x: 1, jump: true, aim: { x: -4, z: 8 } })]);
  }

  assert.deepEqual([body.x, body.z, body.air, body.castSlot], [x, z, 0, -1]);
  assert.ok(s.events.every((e) => e.id <= id));
  run(s, 1.2);
  assert.ok(foe.h < 80);
  assert.equal(heard(s, "hit", 1).at(0)?.owner, 0);
});

test("the floor falls away, lava burns, and whoever pushed gets the credit", () => {
  const s = duel(3);
  s.time = closingTime;
  step(s, []);
  const whole = s.r;
  s.time = 10;
  step(s, []);
  assert.ok(s.r < whole - 10 && s.r > 5);
  const foe = at(s.p, 1);
  Object.assign(foe, { x: 20, z: 0, h: 5 });
  at(s.p, 0).x = 0;
  at(s.p, 0).z = -5;
  s.events.push({ id: 0, k: "hit", i: 1, t: s.t - 1, x: 0, z: 0, owner: 0, spell: "gale" });
  run(s, 1);
  assert.deepEqual(
    heard(s, "ko").map((e) => [e.i, e.spell, e.owner]),
    [[1, "lava", 0]],
  );
});

test("what is in the air comes to rest when a round is won, and hurts nobody", () => {
  const s = duel(4, 1);
  const a = at(s.p, 0);
  step(s, [press(3, { aim: { x: a.x, z: a.z } })]);
  run(s, 0.5);
  step(s, [{ jump: true }]);
  s.shots.push({ id: 900, i: 1, x: -20, z: 20, vx: 0, vz: 1, life: 1, kind: "flare", bonus: 0 });
  at(s.p, 1).h = 0;
  step(s, []);
  assert.equal(s.phase, "pick");
  assert.ok(s.zones.length > 0 && a.air > 0);
  run(s, 2);
  assert.deepEqual([s.zones.length, s.shots.length, a.air, a.h], [0, 0, 0, 100]);
});

test("first to three wins the match, and picks stay until then", () => {
  const s = duel();

  for (const round of [1, 2, 3]) {
    s.phase = "fight";
    s.time = 60;
    at(s.p, 1).h = 0;
    step(s, []);
    assert.equal(at(s.score, 0), round);

    if (round < 3) {
      run(s, 4, [{ pick: 1 }, { pick: 2 }]);
      assert.equal(s.round, round + 1);
      assert.equal(at(s.p, 0).up.length, round);
    }
  }

  assert.equal(s.phase, "end");
  const { t } = s;
  run(s, 1);
  assert.equal(s.t, t);
  assert.deepEqual(fresh(2).score, [0, 0]);
});

test("a knockout among eight does not end the round, and the fallen watch a survivor", () => {
  const s = fresh();
  s.phase = "fight";
  s.time = 60;
  assert.deepEqual(
    s.p.map((a) => a.kit),
    [0, 1, 2, 3, 4, 5, 0, 1],
  );
  at(s.p, 4).h = 0;
  step(s, []);
  assert.equal(s.phase, "fight");
  const { target } = at(s.p, 4);
  assert.ok(target >= 0 && target !== 4);
  at(s.p, target).h = 0;
  step(s, []);
  assert.notEqual(at(s.p, 4).target, target);
  assert.equal(at(s.p, 0).target, -1);
});

test("an upgrade helps its own spell alone, and no choice improves the attack", () => {
  const s = duel(3);
  at(s.p, 1).h = 0;
  step(s, []);
  run(s, 12.1, [{ pick: 2 }]);
  const a = at(s.p, 0);
  assert.deepEqual(a.up, [2]);
  assert.deepEqual(at(s.p, 1).up, [0]);
  assert.deepEqual(
    upgradesFor(a).map(({ rank }) => rank),
    [1, 1, 2, 1, 1],
  );

  for (const [up, kind] of [
    [0, "flare"],
    [1, "crescent"],
    [4, "riftbreak"],
  ] as const) {
    const { slot } = find(kind);

    const damage = [[], [up], [up === 0 ? 1 : 0]].map((picks) => {
      const trial = duel(3);
      at(trial.p, 0).up = picks;
      step(trial, [press(slot, { aim: { x: -2, z: 8 } })]);
      run(trial, 1);

      return 100 - at(trial.p, 1).h;
    });

    assert.ok(at(damage, 1) > at(damage, 0), kind);
    assert.equal(at(damage, 2), at(damage, 0));
  }
});

test("guards last longer and heal more with each rank", () => {
  for (const [kind, pick] of [
    ["mirror", 3],
    ["shroud", 3],
  ] as const) {
    const { kit, slot } = find(kind);

    const [plain = 0, ranked = 0] = [[], [pick, pick]].map((up) => {
      const s = duel(8, kit);
      at(s.p, 0).up = up;
      step(s, [press(slot)]);
      run(s, 0.1);

      return at(s.p, 0).auraT;
    });

    assert.ok(ranked >= plain + 0.4 - 1e-6);
  }
});

test("a fresh second tap lifts from the first arc, and a held key never lifts again", () => {
  const s = duel(9);
  const a = at(s.p, 0);
  run(s, 0.3, [{ jump: true }]);
  assert.equal(a.doubleJumped, false);
  step(s, []);
  const before = jumpHeight(a.air - dt);
  step(s, [{ jump: true }]);
  assert.equal(a.doubleJumped, true);
  assert.equal(a.air, jumpTime);
  near(before, jumpHeight(a.air, a.airStart));
  run(s, 0.23);
  assert.ok(altitude(a) > 2.5);
  step(s, [{ jump: true }]);
  run(s, 1.4, [{ jump: true }]);
  assert.deepEqual(
    s.events.map((e) => e.k),
    ["jump", "doubleJump"],
  );
  step(s, []);
  step(s, [{ jump: true }]);
  assert.equal(a.air, jumpTime);
});

test("out of a blow, a fresh press dodges even while the dodge recharges, once in seven seconds", () => {
  for (const fresher of [false, true]) {
    const s = duel(3);
    const a = at(s.p, 1);
    a.cd[1] = 3;
    a.recovery = 0.5;
    a.vx = 9;
    a.dashHeld = !fresher;
    step(s, [{}, press(1, { z: 1 })]);
    assert.equal(a.escapeCd, fresher ? 7 : 0);
    assert.ok(at(a.cd, 1) > 2);

    if (fresher) {
      assert.equal(a.vx, 0);
      run(s, 0.4);
      a.recovery = 0.5;
      step(s, [{}, press(1, { z: 1 })]);
      assert.equal(a.dash, 0);
    }
  }
});

test("a dodge follows the stick, or the aim when it is at rest, at full length for any tilt", () => {
  for (const [x, way] of [
    [0, 1],
    [-0.1, -1],
  ] as const) {
    const s = duel(13);
    const a = at(s.p, 0);
    a.x = 0;
    step(s, [press(1, { x, aim: { x: 6, z: 8 } })]);
    run(s, 0.2);
    assert.ok(a.x * way > 4.4);
  }
});

const travelled = (kit: number) => {
  const s = duel(12, kit);
  const a = at(s.p, 0);
  step(s, [press(1, { x: 1 })]);
  run(s, 0.25);

  return a.x + 5;
};

test("Glide is a short dodge, Cinder Rush a long one, and Snowdrift a jump of five metres", () => {
  const [dash = 0, charge = 0, mist = 0, glide = 0] = [0, 1, 2, 3].map(travelled);
  assert.ok(charge > dash && dash > glide);
  near(mist, 5, 0.2);
});

test("a dash stops at stone and a teleport passes it, or stops short when it would end inside", () => {
  const c = at(cover, stone);

  for (const [kit, distance, side] of [
    [0, 2, -1],
    [2, 2, 1],
    [5, 5, -1],
  ] as const) {
    const s = behind(stone, kit);
    at(s.p, 1).z -= 6;
    const a = at(s.p, 0);
    a.x = c.x - distance;
    step(s, [press(1, { x: 1 })]);
    run(s, 0.3);
    assert.equal(Math.sign(a.x - c.x), side);
    assert.ok(Math.hypot(a.x - c.x, a.z - c.z) >= c.radius + 0.45 - 1e-6);
  }
});

test("no launch goes through cover, however fast", () => {
  for (const index of [0, stone]) {
    for (const speed of [135, 410]) {
      const s = behind(index);
      const c = at(cover, index);
      const a = at(s.p, 0);
      a.vx = speed;
      step(s, []);
      assert.ok(a.x <= c.x - c.radius - 0.45 + 1e-6);
    }
  }
});

test("taps between two ticks are kept, and a spell goes where it was clicked", () => {
  const idle = { ...press(-1), jump: false, x: 0, aim: { x: 9, z: 9 } };
  const tapped = latchInput({ ...press(1), x: 0.2, jump: true }, idle);
  const s = duel(8);
  step(s, [tapped]);
  const a = at(s.p, 0);
  assert.ok(a.dash > 0 && a.dx === 1);

  const mark = { x: -1, z: 8 };
  const clicked = latchInput(press(3, { aim: mark }), idle);
  assert.deepEqual(clicked.aim, mark);
  const after = latchInput(press(1, { aim: { x: 9, z: 9 } }), press(3, { aim: mark }));
  assert.deepEqual(after.aim, mark);
  assert.equal(after.keys?.[1], true);

  const twice = latchInput(press(1, { x: -1 }), press(1, { x: 1, dashTap: true }));
  assert.equal(twice.x, 1);
  assert.equal(twice.dashTap, true);
});

const relay = (s: Game) => {
  const packet = { ack: [], serial: 1, seats: [], t: 0, s: snapshot(s) };
  const text = JSON.stringify(packet);

  return { text, world: worldPacket.parse(JSON.parse(text)) };
};

test("a guest or a new host gets the whole match over the wire, and carries it on", () => {
  const s = fresh();
  s.t = 30;

  for (let n = 0; n < 60 * 18; n += 1) {
    step(
      s,
      s.p.map((_, i) => ai(s, i)),
    );

    if (n % 30 === 0) {
      const { text, world } = relay(s);
      assert.deepEqual(world, JSON.parse(text));
      assert.deepEqual(JSON.parse(relay(world.s).text), world);

      for (const [i, zone] of world.s.zones.entries()) {
        const { kind, hits, length } = at(s.zones, i);
        assert.deepEqual([zone.kind, zone.hits], [kind, hits]);
        near(zone.length, length, 0.001);
      }
    }
  }

  const { world } = relay(s);

  for (let n = 0; n < 20; n += 1) {
    step(s, []);
    step(world.s, []);
  }

  for (const [i, a] of world.s.p.entries()) {
    near(a.h, at(s.p, i).h, 0.01);
    near(a.x, at(s.p, i).x, 0.01);
  }
});

test("input that no player could send is refused", () => {
  const packet = { t: 0, serial: 1, pick: 4, ...press(5, { aim: { x: 1, z: 2 } }) };
  assert.ok(inputPacket.safeParse(packet).success);

  for (const wrong of [
    { pick: 5 },
    { keys: packet.keys.slice(1) },
    { aim: { x: Number.NaN, z: 0 } },
    { aim: { x: 1e9, z: 0 } },
    { x: Infinity },
  ]) {
    assert.equal(inputPacket.safeParse({ ...packet, ...wrong }).success, false);
  }
});

test("a world with endless lists or names is refused", () => {
  const { world } = relay(fresh());
  const shot = { id: 1, i: 0, x: 0, z: 0, vx: 0, vz: 0, life: 1, kind: "flare", bonus: 0 };
  const event = { id: 1, i: 0, x: 0, z: 0, t: 0, k: "hit" };
  assert.ok(worldPacket.safeParse(world).success);

  for (const wrong of [
    { shots: Array.from({ length: 200 }, () => shot) },
    { events: Array.from({ length: 200 }, () => event) },
    { events: [{ ...event, spell: "x".repeat(999) }] },
    { events: [{ ...event, k: "strike", radius: 0 }] },
  ]) {
    assert.equal(worldPacket.safeParse({ ...world, s: { ...world.s, ...wrong } }).success, false);
  }
});

test("close spells give time to react, and the two that throw a foe give more", () => {
  for (const [kind, distance, least] of [
    ["bloom", 3.6, 0.3],
    ["crescent", 4, 0.3],
    ["reap", 3.4, 0.3],
    ["corona", 3.8, 0.38],
    ["thunderclap", 4, 0.38],
  ] as const) {
    const { s } = cast(kind, distance);
    run(s, 1);
    const began = at(heard(s, "cast"), 0).t;
    const hit = at(heard(s, "hit", 1), 0);
    assert.equal(hit.spell, kind);
    assert.ok(hit.t - began >= least, `${kind} ${hit.t - began} s`);
  }
});

test("Nyx has the swiftest and heaviest bolt, as her attack says, and not the weakest attack", () => {
  const { spell } = find("lance");
  assert.match(spell.description, /swiftest and heaviest/u);
  const lance = boltFor("lance");
  const rates: number[] = [];

  for (const { spells } of heroes) {
    const [{ kind, cooldown }] = spells;

    if (kind !== "lance") {
      const { damage, speed } = boltFor(kind);
      assert.ok(lance.speed > speed && lance.damage > damage);
      rates.push((damage * (kind === "salvo" ? 3 : 1)) / cooldown);
    }
  }

  assert.ok(lance.damage / spell.cooldown > Math.min(...rates));
});

test("Shroud ends with an attack or a cast, as its text says, and not with a step", () => {
  const { kit, slot, spell } = find("shroud");
  assert.match(spell.description, /attack or cast ends it/iu);

  for (const [acts, smoke] of [
    [press(0), ""],
    [press(3, { aim: { x: 0, z: 8 } }), ""],
    [{ x: -1 }, "shroud"],
  ] as const) {
    const s = duel(8, kit);
    step(s, [press(slot)]);
    run(s, 0.5);
    assert.equal(at(s.p, 0).aura, "shroud");
    step(s, [acts]);
    step(s, []);
    assert.equal(at(s.p, 0).aura, smoke);
  }
});

test("smoke does not shake off the bot that is after a fighter", () => {
  const s = fresh(3, [0, 5, 0]);
  s.phase = "fight";
  s.time = 60;
  Object.assign(at(s.p, 0), { x: -5, z: 8, foe: 1 });
  Object.assign(at(s.p, 1), { x: 1, z: 8, aura: "shroud", auraT: 1.2 });
  Object.assign(at(s.p, 2), { x: -5, z: 16 });

  for (let n = 0; n < 60; n += 1) {
    step(s, [ai(s, 0)]);
    assert.equal(at(s.p, 0).foe, 1);
  }
});

test("bots keep a lane spell in hand while a pillar stands right in front of them", () => {
  const { kit, slot } = find("riftbreak");
  const c = at(cover, stone);

  const casts = (x: number, z: number) => {
    const s = duel(7, kit, 1);
    Object.assign(at(s.p, 0), { x, z });
    Object.assign(at(s.p, 1), { x: x + 7, z });

    return Array.from({ length: 300 }, (_, k) => {
      s.t = k / 20;

      return ai(s, 0).keys?.[slot] === true;
    }).includes(true);
  };

  assert.ok(casts(-5, 8));
  assert.ok(!casts(c.x - c.radius - 0.6, c.z));
  assert.ok(!casts(c.x - 1, c.z + c.radius + 0.5));
});

test("a zone tells how long a fighter has to leave it", () => {
  const { s, foe } = cast("meteor", 8);
  run(s, 0.5);
  const zone = at(s.zones, 0);
  const time = strikesIn(zone, foe);
  assert.ok(time !== undefined && time > 0.9);
  run(s, time - dt);
  assert.equal(foe.h, 100);
  run(s, 3 * dt);
  assert.ok(foe.h < 100);
  assert.equal(strikesIn(zone, { x: 12, z: 8 }), undefined);

  const storm = cast("blizzard", 8);
  run(storm.s, 0.5);
  const next = strikesIn(at(storm.s.zones, 0), storm.foe);
  assert.ok(next !== undefined && next > 0.1 && next < 0.5);
});

test("bots hold fire at first, then use every attack, dodge and spell there is", () => {
  const used = new Set<string>();

  for (let match = 0; match < 4; match += 1) {
    const s = fresh(
      8,
      Array.from({ length: 8 }, (_, i) => (i + match) % 6),
    );

    s.t = match * 7;
    run(s, 2.6);
    assert.equal(s.phase, "fight");
    let seen = 0;

    while (s.phase === "fight") {
      step(
        s,
        s.p.map((_, i) => ai(s, i)),
      );

      for (const e of s.events) {
        if (e.id > seen && ["blink", "cast", "dash", "fire"].includes(e.k)) {
          assert.ok(s.time < roundTime - 0.9 || e.k === "dash" || e.k === "blink");
          used.add(e.spell ?? "");
        }
      }

      seen = s.id;
    }
  }

  assert.deepEqual(
    heroes.flatMap((hero) => hero.spells.map(({ kind }) => kind)).filter((kind) => !used.has(kind)),
    [],
  );
});

test("bots lead a moving foe, jump over what they see coming, and leave the edge", () => {
  const s = duel(6);
  at(s.p, 1).dz = 4;
  assert.ok((ai(s, 0).aim?.z ?? 0) > 8.3);

  for (const seat of [0, 1]) {
    const jumper = duel(9);
    const bot = at(jumper.p, seat);
    bot.cd[1] = 2;
    step(jumper, seat === 1 ? [press(0)] : [{}, press(0)]);
    assert.equal(ai(jumper, seat).jump, false);
    let jumped = false;

    for (let n = 0; n < 24; n += 1) {
      const jump = ai(jumper, seat).jump === true;
      jumped ||= jump;
      step(jumper, seat === 1 ? [{}, { jump }] : [{ jump }]);
    }

    assert.ok(jumped);
    assert.equal(bot.h, 100);
  }

  const a = at(s.p, 0);
  Object.assign(a, { x: 21, z: 2 });
  const { x = 0, keys } = ai(s, 0);
  assert.ok(x < 0 && keys?.[1] === true);
});

const newcomer = (match: number, idle: boolean) => {
  const s = fresh(
    8,
    Array.from({ length: 8 }, (_, i) => (i + match) % 6),
  );

  const seat = match % 8;
  const me = at(s.p, seat);
  s.t = match * 1.37;
  let crowd = 0;

  for (let n = 0; me.h > 0 && (s.phase === "ready" || s.phase === "fight"); n += 1) {
    const slow = Math.floor(n / 30) / 2;
    const { aim } = ai(s, seat);

    const novice = {
      aim,
      x: Math.sin(slow * 0.9),
      z: -0.6 * Math.cos(slow * 0.7) * (Math.sign(me.z) || 1),
      keys: [n % 60 < 40, false, ...[0, 1, 2, 3].map((k) => n % 180 === 100 && n % 4 === k)],
    };

    const person = idle ? {} : novice;
    step(
      s,
      s.p.map((_, i) => (i === seat ? person : ai(s, i))),
    );
    crowd = Math.max(crowd, s.p.filter((a) => a.bot && a.h > 0 && a.foe === seat).length);
  }

  return {
    crowd,
    lasted: me.h > 0 ? Infinity : roundTime - s.time,
    first: me.h <= 0 && s.p.filter((a) => a.h > 0).length === 7,
  };
};

test("in round one a single bot goes after a person, who lasts and is seldom out first", () => {
  for (const [idle, least] of [
    [true, 12],
    [false, 18],
  ] as const) {
    const games = Array.from({ length: 24 }, (_, match) => newcomer(match, idle));
    const lasted = games.map((game) => game.lasted).toSorted((a, b) => a - b);
    assert.ok(at(lasted, 12) >= least, `${at(lasted, 12)} s`);
    assert.ok(games.filter(({ first }) => first).length <= 6);
    assert.ok(games.every(({ crowd }) => crowd <= 1));
  }
});

test("no more than two bots go after the same fighter, and a hurt bot turns on who hurt it", () => {
  const s = fresh();
  s.round = 3;

  for (let n = 0; n < 60 * 25 && s.phase !== "pick"; n += 1) {
    step(
      s,
      s.p.map((_, i) => (i === 0 ? {} : ai(s, i))),
    );

    for (const i of s.p.keys()) {
      assert.ok(s.p.filter((a) => a.bot && a.h > 0 && a.foe === i).length <= 2);
    }
  }

  const three = fresh(3);
  three.phase = "fight";
  three.time = 60;
  Object.assign(at(three.p, 0), { x: -5, z: 8, foe: 1 });
  Object.assign(at(three.p, 1), { x: 0, z: 8 });
  Object.assign(at(three.p, 2), { x: -5, z: 14 });

  for (let n = 0; n < 120; n += 1) {
    three.events.push({ id: 0, k: "hit", i: 0, t: three.t, x: 0, z: 0, owner: 2 });
    step(three, [ai(three, 0)]);
  }

  assert.equal(at(three.p, 0).foe, 2);
});

const sound = (s: Game, before: Fighter[]) => {
  for (const [i, a] of s.p.entries()) {
    const old = at(before, i);

    for (const value of [a.x, a.z, a.h, a.vx, a.vz, a.dx, a.dz, a.fx, a.fz, ...a.cd]) {
      assert.ok(Number.isFinite(value));
    }

    if (a.h <= 0 && old.h <= 0) {
      assert.deepEqual([a.x, a.z], [old.x, old.z]);
    }

    if (a.h > 0 && a.leap === 0) {
      for (const [k, c] of cover.entries()) {
        const gap = Math.hypot(a.x - c.x, a.z - c.z);
        assert.ok(s.coverHp[k] === 0 || gap > c.radius + 0.44);
      }
    }

    for (const lock of [a.cast, a.hold, a.root, a.reel, a.leap]) {
      assert.ok(lock <= 1.2);
    }
  }

  assert.ok(s.events.length <= 48);
  assert.ok(s.zones.length <= 24 && s.shots.length <= 60);
  assert.ok(s.zones.every((q) => q.life > 0 && q.life <= q.duration));
};

test("through whole matches nobody is inside cover, stuck, or anything but a number", () => {
  for (const seed of [3, 41]) {
    const s = fresh();
    s.t = seed;

    for (const a of s.p) {
      a.up = [0, 1, 2, 3, 4, 0, 1, 2, 3, 4];
    }

    while (s.phase === "ready" || s.phase === "fight") {
      const before = structuredClone(s.p);
      step(
        s,
        s.p.map((_, i) => ai(s, i)),
      );
      sound(s, before);
    }

    assert.ok(s.time > -20);
  }
});

test("each hero has six abilities of its own, and attacks and dodges that need no aim", () => {
  const kinds = heroes.flatMap((hero) => hero.spells.map(({ kind }) => kind));
  assert.equal(new Set(kinds).size, 36);

  for (const kit of heroes.keys()) {
    const [attack, dodge, ...book] = spellsFor(kit);
    assert.deepEqual([attack.windup, dodge.windup], [0, 0]);
    assert.ok(book.every(({ windup }) => windup > 0));
  }
});

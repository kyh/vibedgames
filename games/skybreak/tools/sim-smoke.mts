import assert from "node:assert/strict";
import { test } from "node:test";
import { cpuInput } from "../src/cpu.ts";
import { createMatch, floor, move, step } from "../src/sim.ts";
import { heroes, neutral, stages } from "../src/types.ts";
import type { Hero, Match, Projectile, Stage } from "../src/types.ts";

const wait = (m: Match, frames: number) => {
  for (let i = 0; i < frames; i += 1) {
    step(m, neutral, neutral);
  }
};

const duel = (hero: Hero = "kiro", distance = 77) => {
  const m = createMatch(hero, "kiro", "summit");
  m.fighters[1].x = m.fighters[0].x + distance;

  return m;
};

const leap = { ...neutral, jump: true };
const rise = { ...neutral, special: true, up: true };
const strike = { ...neutral, attack: true };
const shield = { ...neutral, shield: true };
const smash = { ...neutral, smash: true };
const grab = { ...neutral, grab: true };
const down = { ...neutral, down: true };

test("a jump and strike on one frame both fire, and releasing jump shortens the arc", () => {
  const m = duel();
  step(m, { ...leap, attack: true }, neutral);
  assert.deepEqual(
    m.events.map((e) => e.type),
    ["jump", "swing"],
  );
  const [a, b] = m.fighters;
  assert.equal(a.jumps, 1);
  wait(m, move("kiro", "attack").startup);
  assert.ok(b.damage > 0);

  const apex = (hold: number) => {
    const state = duel();
    const [f] = state.fighters;
    const start = f.y;
    let height = 0;

    for (let i = 0; i < 35; i += 1) {
      step(state, i < hold ? leap : neutral, neutral);
      height = Math.max(height, start - f.y);
    }

    return height;
  };

  assert.ok(apex(1) < apex(6));
  assert.ok(apex(6) < apex(20));
});

test("a fast fall needs a fresh press and does not drop through the landing", () => {
  const m = duel();
  const [f] = m.fighters;
  const [, ledge] = stages.summit;
  assert.ok(ledge);
  f.x = ledge.x + ledge.w / 2;
  f.y = ledge.y - 150;
  f.vy = -3;
  f.grounded = false;

  for (let i = 0; i < 8; i += 1) {
    step(m, down, neutral);
  }

  assert.ok(!f.fastFall && f.vy > 0);
  step(m, neutral, neutral);
  step(m, down, neutral);
  assert.ok(f.fastFall);

  for (let i = 0; i < 20; i += 1) {
    step(m, down, neutral);
  }

  assert.ok(f.grounded && !f.fastFall);
  assert.equal(f.y, ledge.y);
  wait(m, 1);
  step(m, { ...down, smash: true }, neutral);
  assert.equal(f.action, "smash");
  assert.equal(f.y, ledge.y);
});

test("holding strike through a ring-out preserves respawn protection until a fresh attack", () => {
  const m = duel();
  m.fighters[0].y = 800;

  for (let i = 0; i < 70; i += 1) {
    step(m, strike, neutral);
  }

  const [f] = m.fighters;
  assert.ok(f.invuln > 0);
  assert.equal(f.action, "idle");
  step(m, neutral, neutral);
  step(m, strike, neutral);
  assert.equal(f.invuln, 0);
  assert.equal(f.action, "attack");
});

test("shields absorb strikes and projectiles, then recharge while released", () => {
  for (const ranged of [false, true]) {
    const m = ranged ? duel("kage", 420) : duel();
    const [, f] = m.fighters;
    step(m, ranged ? { ...neutral, special: true } : strike, shield);
    let blocks = 0;

    for (let i = 0; i < 55; i += 1) {
      step(m, neutral, shield);
      blocks += m.events.filter((e) => e.type === "block" && e.player === 1).length;
    }

    assert.equal(blocks, 1);
    assert.equal(m.shots.length, 0);
    assert.equal(f.damage, 0);
    assert.ok(f.guard > 0 && f.guard < 70);
    const remaining = f.guard;
    wait(m, 15);
    assert.equal(f.guard, remaining);
    wait(m, 160);
    assert.equal(f.guard, 100);
  }
});

test("sustained guard breaks and exposes the fighter to a follow-up", () => {
  const m = duel();
  const [, f] = m.fighters;

  for (let i = 0; i < 240 && !f.stun; i += 1) {
    step(m, neutral, shield);
  }

  assert.ok(m.events.some((e) => e.type === "break"));
  assert.equal(f.guard, 0);
  assert.ok(f.stun > 40);
  step(m, strike, shield);
  wait(m, move("kiro", "attack").startup);
  assert.ok(f.damage > 0);
});

test("directional shield rolls, airborne shield dodges, and neither repeats when held", () => {
  const roll = duel();
  const [f] = roll.fighters;
  step(roll, shield, neutral);
  const left = { ...shield, left: true };
  step(roll, left, neutral);
  assert.ok(f.vx < 0 && f.invuln > 0);
  assert.equal(f.action, "dodge");

  for (let i = 0; i < 50; i += 1) {
    step(roll, left, neutral);
    assert.ok(!roll.events.some((e) => e.type === "dodge"));
  }

  assert.equal(f.action, "shield");
  const air = duel();
  step(air, leap, neutral);
  step(air, shield, neutral);
  assert.equal(air.fighters[0].action, "dodge");
  assert.ok(air.fighters[0].invuln > 0);
});

test("a close grab throws through a shield but a distant grab misses", () => {
  for (const distance of [66, 116]) {
    const m = duel("bao", distance);
    step(m, grab, shield);

    for (let i = 0; i < move("bao", "grab").startup; i += 1) {
      step(m, neutral, shield);
    }

    const [a, b] = m.fighters;
    assert.equal(a.hit, distance === 66);
    assert.equal(b.damage > 0 && b.vx > 0 && b.vy < 0, distance === 66);
  }
});

test("smashes wind up longer, launch harder, and lock the aim on the initial press", () => {
  const heavy = move("kiro", "smash");
  const light = move("kiro", "attack");
  assert.ok(heavy.startup > light.startup && heavy.duration > light.duration);
  const basic = duel();
  step(basic, strike, neutral);
  wait(basic, light.startup);
  const speeds = [];

  for (const dir of [-1, 0, 1]) {
    const m = duel();
    step(m, { ...smash, down: dir > 0, up: dir < 0 }, neutral);
    wait(m, heavy.startup - 1);
    const [a, b] = m.fighters;
    assert.equal(a.smashDir, dir);
    assert.equal(b.damage, 0);
    wait(m, 1);
    assert.ok(b.damage > basic.fighters[1].damage);
    speeds.push(b.vy);

    if (dir === 0) {
      assert.ok(b.vx > basic.fighters[1].vx);
    }
  }

  assert.deepEqual(
    speeds,
    speeds.toSorted((a, b) => a - b),
  );
});

test("a rising special can start from the floor and resets only after landing", () => {
  const m = duel("kiro", 260);
  const [f] = m.fighters;
  step(m, rise, neutral);
  assert.ok(!f.grounded && !f.canRecover && f.vy < 0);
  wait(m, 33);
  step(m, rise, neutral);
  assert.ok(!m.events.some((e) => e.type === "recovery"));
  wait(m, 50);
  assert.ok(f.grounded && f.canRecover);
});

test("CPU keeps a shield up against an incoming shot and releases as the threat passes", () => {
  const m = duel("kage", 310);
  const [, fighter] = m.fighters;
  step(m, neutral, shield);

  for (const sign of [-1, 1]) {
    const shot: Projectile = {
      player: 0,
      vx: sign * 13,
      x: fighter.x - sign * 90,
      y: fighter.y - 45,
    };

    m.shots = [shot];
    assert.ok(cpuInput(m, "hard").shield);
    shot.vx *= -1;
    assert.ok(!cpuInput(m, "hard").shield);
  }
});

test("CPU counters a passive shield with a grab", () => {
  const m = duel();

  for (let i = 0; i < 60; i += 1) {
    step(m, shield, cpuInput(m, "hard"));

    if (m.events.some((e) => e.type === "hit" && e.player === 1)) {
      break;
    }
  }

  const [a, b] = m.fighters;
  assert.equal(b.action, "grab");
  assert.ok(a.damage > 0);
});

test("CPU drops to the target after finishing a move on a high platform", () => {
  const m = duel();
  const [, ledge] = stages.summit;
  assert.ok(ledge);
  const [a, b] = m.fighters;
  a.x = ledge.x + 60;
  b.x = a.x;
  b.y = ledge.y;
  step(m, neutral, smash);

  for (let i = 0; i < 80; i += 1) {
    step(m, neutral, cpuInput(m, "normal"));
  }

  assert.ok(b.y > ledge.y);
});

test("jump through a ledge from below, land, then drop to the floor", () => {
  const m = duel();
  const [f] = m.fighters;
  const [, ledge] = stages.summit;
  assert.ok(ledge);
  f.x = ledge.x + ledge.w / 2;
  step(m, leap, neutral);
  assert.equal(m.events[0]?.type, "jump");

  for (let i = 0; i < 24; i += 1) {
    step(m, leap, neutral);
  }

  assert.ok(f.y < ledge.y);
  wait(m, 20);
  assert.equal(f.y, ledge.y);
  step(m, { ...neutral, down: true }, neutral);
  wait(m, 30);
  assert.equal(f.y, floor(m.stage).y);
  assert.ok(f.grounded);
});

test("jump edges, air recovery and landing reset", () => {
  const m = duel("yuna");
  const [f] = m.fighters;

  for (let i = 0; i < 14; i += 1) {
    step(m, leap, neutral);
  }

  assert.equal(f.jumps, 1);
  wait(m, 4);
  step(m, leap, neutral);
  assert.equal(f.jumps, 0);
  wait(m, 10);
  step(m, leap, neutral);
  assert.equal(m.events.length, 0);
  f.specialCooldown = 80;
  step(m, rise, neutral);
  assert.equal(f.canRecover, false);
  assert.equal(m.events[0]?.type, "recovery");
  wait(m, 31);
  step(m, rise, neutral);
  assert.ok(!m.events.some((e) => e.type === "recovery"));
  wait(m, 70);
  assert.ok(f.grounded && f.canRecover);
  assert.equal(f.stocks, 3);
  assert.equal(f.jumps, 2);
});

test("same-frame attacks trade exactly once and a queued dodge fires after hitstop", () => {
  const m = duel();
  const jab = move("kiro", "attack");
  step(m, strike, strike);
  wait(m, jab.startup);
  assert.equal(m.events.filter((e) => e.type === "hit").length, 2);
  assert.ok(m.freeze > 0);
  const [f] = m.fighters;
  const pos = f.x;
  wait(m, m.freeze);
  assert.equal(f.x, pos);
  wait(m, f.stun - 2);
  step(m, { ...neutral, dodge: true }, neutral);
  wait(m, 2);
  assert.equal(f.action, "dodge");

  for (const fighter of m.fighters) {
    assert.equal(fighter.damage, jab.damage);
  }
});

test("dodge can evade an entire jab, then goes on cooldown", () => {
  const m = duel();
  step(m, strike, { ...neutral, dodge: true });
  wait(m, 23);
  step(m, neutral, { ...neutral, dodge: true });
  const [, f] = m.fighters;
  assert.equal(f.damage, 0);
  assert.equal(f.invuln, 0);
  assert.ok(f.dodgeCooldown > 0);
});

test("each signature connects, including a three-hit rush and a ranged shot", () => {
  const distances = { bao: 157, kage: 420, kiro: 228, yuna: 82 };

  for (const hero of heroes) {
    const m = duel(hero, distances[hero]);
    step(m, { ...neutral, special: true }, neutral);
    let hits = 0;
    let shot = false;

    for (let i = 0; i < 56; i += 1) {
      step(m, neutral, neutral);
      shot ||= m.shots.length > 0;
      hits += m.events.filter((e) => e.type === "hit").length;
    }

    assert.equal(shot, hero === "kage", hero);
    assert.equal(hits, hero === "yuna" ? 3 : 1, hero);
    assert.ok(m.fighters[0].specialCooldown > 0);
    assert.ok(m.fighters[1].damage >= move(hero, "special").damage);
  }
});

test("up launches vertically, down spikes airborne targets, damage increases launch", () => {
  const low = duel();
  const high = duel();
  high.fighters[1].damage = 97;

  for (const m of [low, high]) {
    step(m, strike, neutral);
    wait(m, move("kiro", "attack").startup);
  }

  assert.ok(high.fighters[1].vx > low.fighters[1].vx * 2);
  const upper = duel("kiro", 62);
  step(upper, { ...strike, up: true }, neutral);
  wait(upper, move("kiro", "up").startup);
  assert.ok(-upper.fighters[1].vy > upper.fighters[1].vx);
  const spike = duel();
  const [a, b] = spike.fighters;
  a.y -= 85;
  b.y -= 46;
  a.grounded = false;
  b.grounded = false;
  step(spike, { ...strike, down: true }, neutral);
  wait(spike, move("kiro", "down").startup);
  assert.ok(b.vy > 0 && b.stun > 0);
});

test("three ring-outs end a duel and simultaneous last stocks draw", () => {
  const m = duel();

  for (let i = 2; i >= 0; i -= 1) {
    m.fighters[1].y = 793;
    wait(m, 1);
    assert.equal(m.fighters[1].stocks, i);
    assert.ok(m.events.some((e) => e.type === "ko"));
    wait(m, 60);

    if (i) {
      assert.ok(m.fighters[1].invuln > 0);
    }
  }

  assert.equal(m.winner, 0);
  const time = m.tick;
  wait(m, 10);
  assert.equal(m.tick, time);
  const tie = duel();

  for (const f of tie.fighters) {
    f.stocks = 1;
    f.y = 793;
  }

  wait(tie, 1);
  assert.equal(tie.winner, "draw");
});

test("timeout compares stocks before damage and training has neither limit", () => {
  const m = duel();
  m.remaining = 1;
  m.fighters[1].damage = 12;
  wait(m, 1);
  assert.equal(m.winner, 0);
  const deficit = duel();
  deficit.remaining = 1;
  deficit.fighters[0].stocks = 1;
  deficit.fighters[1].damage = 128;
  wait(deficit, 1);
  assert.equal(deficit.winner, 1);
  const training = createMatch("bao", "kiro", "moon", true);
  training.remaining = 1;
  training.fighters[1].y = 793;
  wait(training, 60);
  assert.equal(training.fighters[1].stocks, 3);
  assert.ok(training.fighters[1].grounded);
  assert.equal(training.winner, null);
  assert.equal(training.remaining, 1);
});

test("CPU recovers from below either side of the main platform", () => {
  for (const hero of heroes) {
    const m = createMatch("kiro", hero, "dusk");
    const arena = floor(m.stage);
    const [, bot] = m.fighters;
    bot.grounded = false;
    bot.y = arena.y + 86;
    bot.jumps = 0;
    bot.x = hero === "kiro" || hero === "yuna" ? arena.x - 72 : arena.x + arena.w + 72;

    for (let i = 0; i < 55; i += 1) {
      step(m, neutral, cpuInput(m, "normal"));
    }

    assert.ok(bot.grounded && bot.stocks === 3, hero);
  }
});

const fight = (m: Match) => {
  step(m, cpuInput(m, "normal", 0), cpuInput(m, "normal"));
};

test("network snapshot restores a deterministic bout in progress", () => {
  const m = createMatch("yuna", "kage", "dusk");

  for (let i = 0; i < 136; i += 1) {
    fight(m);
  }

  const packet = JSON.stringify(m);
  const copy: unknown = JSON.parse(packet);
  assert.deepEqual(copy, m);

  for (let i = 0; i < 300; i += 1) {
    fight(m);
    fight(copy);
  }

  assert.deepEqual(m, copy);
});

test("all fighters win and lose stocks in CPU bouts across all stages", () => {
  const arenas: Stage[] = ["summit", "dusk", "moon"];
  const winners = new Set<Hero>();

  for (const arena of arenas) {
    for (const a of heroes) {
      for (const b of heroes) {
        const m = createMatch(a, b, arena);

        while (m.winner === null && m.tick < 10_800) {
          fight(m);
        }

        assert.ok(m.remaining > 0, [arena, a, b].join(" "));
        assert.ok(m.fighters.some((f) => f.stocks === 0));

        if (m.winner === 0 || m.winner === 1) {
          winners.add(m.fighters[m.winner].hero);
        }
      }
    }
  }

  assert.equal(winners.size, heroes.length);
});

import { GuestMotion } from "./prediction.ts";
import { cover, jumpHeight, jumpTime } from "./arena.ts";
import { predictMotion, ai, at, fresh, step, upgradesFor } from "./sim.ts";
import { heroes, heroIndex, kitCount, kitForSpells, spellsFor } from "./heroes.ts";
import { worldPacket, snapshot, latchInput } from "./wire.ts";
import { test } from "node:test";
import assert from "node:assert/strict";

const dash = { keys: [false, true] };
const nova = { keys: [false, false, true] };

const duel = () => {
  const s = fresh(2);
  s.phase = "fight";
  s.time = 60;
  at(s.p, 0).z = 1;
  at(s.p, 1).z = -1;

  return s;
};

test("simultaneous dash beats nova from either seat", () => {
  for (const i of [0, 1]) {
    const s = duel();
    step(s, i ? [nova, dash] : [dash, nova]);
    assert.equal(at(s.p, i).h, 100);
  }
});

test("reflection returns a projectile to its caster", () => {
  for (const i of [0, 1]) {
    const s = duel();
    const fire = { keys: [true] };
    step(s, i ? [fire, nova] : [nova, fire]);

    for (let n = 0; n < 9; n += 1) {
      step(s, []);
    }

    assert.equal(at(s.p, i).h, 100);
    assert.equal(at(s.p, 1 - i).h, 77);
  }
});

test("damage increases launch, dash cancels knockback and rescues", () => {
  const s = duel();
  at(s.p, 1).h = 30;
  step(s, [nova, nova]);
  assert.ok(-at(s.p, 1).vz > at(s.p, 0).vz);
  at(s.p, 1).z = -s.r - 1;
  step(s, []);
  assert.ok(at(s.p, 1).h < 16);
  step(s, [{}, { ...dash, z: 1 }]);

  for (let i = 0; i < 10; i += 1) {
    step(s, []);
  }

  assert.ok(at(s.p, 1).z > -s.r);
  assert.equal(at(s.p, 1).vz, 0);
});

test("first to three, upgrades persist, rematch clears scores", () => {
  const s = duel();

  for (let j = 0; j < 3; j += 1) {
    at(s.p, 1).h = 0;
    step(s, []);

    if (j < 2) {
      for (let k = 0; k < 260; k += 1) {
        step(s, [{ pick: 1 }, { pick: 2 }]);
      }

      assert.equal(at(s.p, 0).up.length, j + 1);
    }
  }

  assert.equal(s.phase, "end");
  assert.deepEqual(s.score, [3, 0]);
  assert.deepEqual(fresh(2).score, [0, 0]);
});

test("a double knockout replays the same round with existing upgrades", () => {
  const s = duel();
  at(s.p, 0).up = [1, 2];
  at(s.p, 0).h = 0;
  at(s.p, 1).h = 0;
  step(s, []);
  assert.equal(s.phase, "draw");

  for (let i = 0; i < 160; i += 1) {
    step(s, []);
  }

  assert.equal(s.round, 1);
  assert.deepEqual(at(s.p, 0).up, [1, 2]);
  assert.equal(at(s.p, 0).h, 100);
});

test("eight independent seats, no early round on first knockout", () => {
  const s = fresh();
  s.phase = "fight";
  s.time = 60;
  assert.equal(new Set(s.p.map((a) => `${a.x}:${a.z}`)).size, 8);
  at(s.p, 4).h = 0;
  step(s, []);
  assert.equal(s.phase, "fight");
  assert.notEqual(at(s.p, 0).target, 4);
  const a = at(s.p, 4);
  const { x } = a;
  step(
    s,
    s.p.map(() => ({ x: 1, keys: [true] })),
  );
  assert.equal(a.x, x);
  assert.ok(s.shots.every((q) => q.i !== 4));
});

test("Nova hits all nearby foes, no friendly immunity, escape protects only its caster", () => {
  const s = fresh();
  s.phase = "fight";
  s.time = 60;

  for (let j = 0; j < 4; j += 1) {
    at(s.p, j).x = j - 1;
    at(s.p, j).z = 1;
  }

  step(s, [nova, {}, dash, {}]);
  assert.deepEqual(
    s.p.map((a) => a.h),
    [100, 86, 100, 86, 100, 100, 100, 100],
  );
});

test("guests receive the direction and power of each unblocked impact", () => {
  const s = fresh();
  s.phase = "fight";
  s.time = 60;

  for (const [i, x] of [0, 3, -3, 0].entries()) {
    const p = at(s.p, i);
    p.x = x;
    p.z = i === 3 ? 2 : 0;
  }

  at(s.p, 2).h = 50;
  step(s, [nova, {}, {}, dash]);
  const payload = { ack: [], serial: 1, seats: [], t: 0, s: snapshot(s) };
  const packet = worldPacket.parse(payload);
  const hits = packet.s.events.filter((e) => e.k === "hit");
  assert.deepEqual(
    hits.map((e) => [e.i, e.owner, e.damage, e.pushZ]),
    [
      [1, 0, 14, 0],
      [2, 0, 14, 0],
    ],
  );
  assert.equal(at(hits, 0).pushX, 24);
  assert.ok(Math.abs((at(hits, 1).pushX ?? 0) + 38.4) < 1e-6);
});

test("all eight contenders can win a complete match", () => {
  for (let i = 0; i < 8; i += 1) {
    const s = fresh();

    for (let k = 0; k < 3; k += 1) {
      s.phase = "fight";
      s.time = 60;

      for (const [j, p] of s.p.entries()) {
        p.h = i === j ? 100 : 0;
      }

      step(s, []);
      assert.equal(s.win, i);

      if (k < 2) {
        for (let t = 0; t < 96; t += 1) {
          step(
            s,
            s.p.map(() => ({ pick: 0 })),
          );
        }
      }
    }

    assert.equal(s.phase, "end");
    assert.equal(s.score[i], 3);
  }
});

test("live fighters hold their aim when foes cross or leave, spectators follow a survivor", () => {
  const s = fresh();
  s.phase = "fight";
  s.time = 60;
  const player = at(s.p, 0);
  const foe = at(s.p, 4);
  step(s, [{ aim: { x: 6, z: player.z } }]);
  assert.equal(player.fx, 1);
  assert.equal(player.fz, 0);
  foe.x = 2;
  foe.z = 7;
  step(s, []);
  foe.h = 0;
  step(s, []);
  assert.equal(player.fx, 1);
  assert.equal(player.fz, 0);
  assert.equal(player.target, -1);
  assert.equal(foe.target, 0);
});

test("a flare can miss and never leads a moving opponent", () => {
  const s = duel();
  const rival = at(s.p, 1);
  rival.dx = 4;
  step(s, [{ keys: [true], aim: { x: 6, z: 1 } }]);
  const shot = at(s.shots, 0);
  assert.equal(shot.vx, 22);
  assert.equal(shot.vz, 0);

  for (let i = 0; i < 100; i += 1) {
    step(s, []);
  }

  assert.equal(rival.h, 100);
});

test("storm stays on the selected ground even after the caster turns", () => {
  const s = duel();
  const point = { x: 8, z: 1 };
  step(s, [{ keys: [false, false, false, true], aim: point }]);
  const mark = at(s.marks, 0);
  assert.equal(mark.x, point.x);
  assert.equal(mark.z, point.z);

  for (let i = 0; i < 55; i += 1) {
    step(s, [{ aim: { x: 0, z: -1 } }]);
  }

  assert.equal(s.marks.length, 0);
  assert.equal(at(s.p, 1).h, 100);
});

test("dash follows the crosshair when stationary and movement when strafing", () => {
  for (const x of [0, -1]) {
    const s = duel();
    step(s, [{ ...dash, x, aim: { x: 6, z: 1 } }]);
    assert.equal(at(s.p, 0).dx, x === 0 ? 1 : -1);
    assert.equal(at(s.p, 0).dz, 0);
  }
});

test("bots still lead a moving target", () => {
  const s = duel();
  at(s.p, 0).dx = 4;
  const bot = ai(s, 1);
  assert.ok(bot.aim && bot.aim.x > 0);
});

test("upgrades survive five different winners and dash always leaves a counter window", () => {
  const s = fresh();

  for (let k = 0; k < 5; k += 1) {
    s.phase = "fight";
    s.time = 60;

    for (const [i, p] of s.p.entries()) {
      p.h = i === k ? 100 : 0;
    }

    step(s, []);

    for (let t = 0; t < 96; t += 1) {
      step(
        s,
        s.p.map(() => ({ pick: k ? 1 : 2 })),
      );
    }
  }

  assert.equal(s.round, 6);
  assert.deepEqual(at(s.p, 0).up, [2, 1, 1, 1, 1]);
  s.phase = "fight";
  s.time = 60;
  at(s.p, 0).up = Array.from({ length: 16 }, () => 1);
  step(s, [dash]);
  assert.ok(at(at(s.p, 0).cd, 1) > at(s.p, 0).dash + 0.3);
});

test("bots allow time to line up a first shot before opening fire", () => {
  const s = fresh();
  s.phase = "fight";
  s.time = 60;

  for (let tick = 0; tick < 60; tick += 1) {
    step(
      s,
      s.p.map((_, i) => ai(s, i)),
    );
  }

  assert.equal(s.shots.length, 0);
  assert.equal(s.marks.length, 0);
  assert.ok(s.p.every((a) => a.h === 100));
});

const ultimate = { keys: [false, false, false, true] };
const primary = { keys: [true] };

test("chosen kits persist through draws and upgrades and default to the original four spells", () => {
  const s = fresh(3, [0, 8]);
  const selected = [0, 8, 2];
  assert.deepEqual(
    s.p.map((p) => p.kit),
    selected,
  );
  s.phase = "draw";
  s.time = 0;
  step(s, []);
  assert.deepEqual(
    s.p.map((p) => p.kit),
    selected,
  );
  s.phase = "pick";
  s.time = 0;
  step(s, []);
  assert.deepEqual(
    s.p.map((p) => p.kit),
    selected,
  );
});

test("Mend restores 22 health, caps at 100, and respects cooldown", () => {
  const s = duel();
  const a = at(s.p, 0);
  a.kit = 0;
  a.h = 55;
  step(s, [ultimate]);
  assert.equal(a.h, 77);
  step(s, [ultimate]);
  assert.equal(a.h, 77);
  a.cd[3] = 0;
  a.h = 94;
  step(s, [ultimate]);
  assert.equal(a.h, 100);
});

test("Salvo creates three distinct projectiles, Shard is faster and launches harder", () => {
  const s = duel();
  at(s.p, 0).kit = 5;
  step(s, [primary]);
  assert.equal(s.shots.length, 3);
  assert.equal(new Set(s.shots.map((q) => q.id)).size, 3);
  assert.equal(new Set(s.shots.map((q) => q.vx)).size, 3);
  const ice = duel();
  at(ice.p, 0).kit = 8;
  step(ice, [primary]);
  assert.equal(at(ice.shots, 0).vz, -30);

  for (let i = 0; i < 3; i += 1) {
    step(ice, []);
  }

  assert.ok(at(ice.p, 1).vz < -11);
});

test("Rush lasts longer than Dash, Glide is shorter, Recoil jumps backwards", () => {
  const distances = [2, 5, 11].map((kit) => {
    const s = duel();
    const a = at(s.p, 0);
    a.kit = kit;
    step(s, [{ ...dash, x: 1 }]);

    for (let i = 0; i < 14; i += 1) {
      step(s, []);
    }

    return a.x;
  });

  assert.ok(at(distances, 1) > at(distances, 0));
  assert.ok(at(distances, 2) < at(distances, 0));
  const s = duel();
  at(s.p, 0).kit = 3;
  step(s, [{ ...ultimate, x: 1, aim: { x: 8, z: 1 } }]);
  assert.ok(at(s.p, 0).x < 0);
});

test("Blast hits harder than Nova but cannot reflect, Frost removes enemy bolts", () => {
  for (const kit of [4, 6]) {
    const s = duel();
    at(s.p, 0).kit = kit;
    step(s, [nova, primary]);

    if (kit === 4) {
      assert.ok(at(s.p, 1).h < 86);
      assert.equal(at(s.shots, 0).i, 1);
    } else {
      assert.equal(s.shots.length, 0);
    }
  }
});

test("Ward blocks a simultaneous attack from either seat and wears off", () => {
  for (const i of [0, 1]) {
    const s = duel();
    const a = at(s.p, i);
    a.kit = 7;
    step(s, i === 0 ? [ultimate, nova] : [nova, ultimate]);
    assert.equal(a.h, 100);
    assert.equal(a.vz, 0);
    assert.equal(
      s.events.some((e) => e.k === "hit" && e.i === i),
      false,
    );

    for (let j = 0; j < 49; j += 1) {
      step(s, []);
    }

    at(s.p, 1 - i).cd[2] = 0;
    step(s, i === 0 ? [{}, nova] : [nova, {}]);
    assert.equal(a.h, 86);
  }
});

test("Meteor warns before heavy impact and Vortex pulls to the marked point", () => {
  const s = duel();
  at(s.p, 0).kit = 3;
  const point = { x: 2, z: -1 };
  step(s, [{ ...nova, aim: point }]);
  const marker = at(s.marks, 0);
  assert.equal(marker.radius, 4.3);
  assert.equal(marker.duration, 1.2);

  for (let i = 0; i < 60; i += 1) {
    step(s, []);
  }

  assert.equal(at(s.p, 1).h, 100);

  for (let i = 0; i < 12; i += 1) {
    step(s, []);
  }

  assert.ok(at(s.p, 1).h < 79);

  const ice = duel();
  at(ice.p, 0).kit = 8;
  step(ice, [{ ...nova, aim: point }]);
  assert.equal(at(ice.marks, 0).pull, true);

  for (let i = 0; i < 40; i += 1) {
    step(ice, []);
  }

  assert.ok(at(ice.p, 1).vx > 0);
  const caught = ice.events.find((e) => e.k === "hit" && e.i === 1);
  assert.equal(caught?.pull, true);
  assert.ok((caught.pushX ?? 0) > 0);
});

test("all six fighters can fire with every loadout and share it over the relay", () => {
  assert.equal(heroes.length, 6);
  const kits = new Set<string>();

  for (let kit = 0; kit < kitCount; kit += 1) {
    const s = fresh(8, [kit]);
    s.phase = "fight";
    s.time = 60;
    step(s, [{ keys: [true] }]);
    const spells = spellsFor(kit);
    kits.add(spells.map((spell) => spell.kind).join(","));
    assert.equal(at(s.shots, 0).kind, spells[0].kind);
    const payload = { ack: [], serial: 0, seats: [], t: 0, s: snapshot(s) };
    assert.equal(at(worldPacket.parse(payload).s.p, 0).kit, kit);
    at(payload.s.p, 0).kit = kitCount;
    assert.equal(worldPacket.safeParse(payload).success, false);
  }

  assert.equal(kits.size, 36);
});

test("Eclipse catches a grazing hit between ticks but misses outside the radius", () => {
  for (const offset of [-0.01, 0.01]) {
    const s = duel();
    const target = at(s.p, 1);
    const x = target.x - 17 / 60;
    const z = target.z + spellsFor(2)[0].radius + offset;
    s.shots.push({ id: 1, i: 0, x, z, vx: 34, vz: 0, life: 1, kind: "lance" });
    step(s, []);
    assert.equal(target.h, offset < 0 ? 83 : 100);
  }
});

test("the nearest fighter takes the bolt before a farther seat or crystal", () => {
  const s = fresh(3);
  s.phase = "fight";
  s.time = 60;
  const c = at(cover, 1);
  Object.assign(at(s.p, 0), { x: 0, z: 0 });
  Object.assign(at(s.p, 1), { x: c.x, z: c.z + 2 });
  Object.assign(at(s.p, 2), { x: c.x, z: c.z + 4 });
  s.shots.push({ id: 1, i: 0, x: c.x, z: c.z + 6, vx: 0, vz: -360, life: 1 });
  step(s, []);
  assert.equal(at(s.p, 2).h, 91);
  assert.equal(at(s.p, 1).h, 100);
  assert.equal(s.coverHp[1], 3);
});

const behindCover = (index: number) => {
  const s = duel();
  const c = at(cover, index);
  Object.assign(at(s.p, 0), { x: c.x, z: c.z + 2 });
  Object.assign(at(s.p, 1), { x: c.x, z: c.z - 2 });

  return s;
};

test("each bolt chips amber, only the next bolt gets through, stone remains", () => {
  for (const i of [0, 1]) {
    const s = behindCover(i);
    const target = at(s.p, 1);

    for (let n = 1; n <= 4; n += 1) {
      at(s.p, 0).cd[0] = 0;
      step(s, [{ keys: [true], aim: { x: target.x, z: target.z } }]);

      for (let j = 0; j < 16; j += 1) {
        step(s, []);
      }

      assert.equal(s.coverHp[i], i === 0 ? 1 : Math.max(0, 3 - n));
      assert.equal(target.h < 100, i === 1 && n === 4);

      if (n === 3 && i === 1) {
        assert.ok(s.events.some((e) => e.k === "shatter"));
      }
    }
  }
});

test("pillars occlude nova but aimed ground strikes reach behind them", () => {
  const s = behindCover(0);
  const target = at(s.p, 1);
  step(s, [nova]);
  assert.equal(target.h, 100);
  step(s, [{ keys: [false, false, false, true], aim: { x: target.x, z: target.z } }]);

  for (let i = 0; i < 55; i += 1) {
    step(s, []);
  }

  assert.ok(target.h < 100);
});

test("predicted and authoritative dashes stop at solid cover and pass through debris", () => {
  for (const broken of [false, true]) {
    const s = behindCover(1);
    const c = at(cover, 1);

    if (broken) {
      s.coverHp[1] = 0;
    }

    at(s.p, 1).x = -5;
    const body = at(s.p, 0);
    const predicted = structuredClone(body);

    for (let j = 0; j < 12; j += 1) {
      const input = j === 0 ? { ...dash, z: -1 } : {};
      step(s, [input]);
      predictMotion(predicted, input, 1 / 60, s.coverHp);
      assert.equal(body.z, predicted.z);
    }

    assert.equal(body.z < c.z, broken);
  }
});

test("jump dodges bolts and shockwaves at height and leaves the fighter vulnerable after landing", () => {
  const s = duel();
  const a = at(s.p, 0);
  step(s, [{ jump: true }]);

  for (let j = 0; j < 15; j += 1) {
    step(s, []);
  }

  step(s, [{}, { keys: [true] }]);
  step(s, [{}, nova]);

  for (let j = 0; j < 24; j += 1) {
    step(s, []);
  }

  assert.equal(a.h, 100);
  assert.equal(a.air, 0);
  at(s.p, 1).cd[2] = 0;
  step(s, [{ jump: true }, nova]);
  assert.ok(a.h < 100);
});

test("escape requires a fresh press within half a second and preserves the normal dash cooldown", () => {
  for (const delay of [0, 31]) {
    const s = duel();
    const a = at(s.p, 1);
    a.cd[1] = 3;
    step(s, [nova, dash]);
    step(s, [{}, dash]);
    assert.equal(a.escapeCd, 0);

    for (let j = 0; j <= delay; j += 1) {
      step(s, []);
    }

    step(s, [{}, { ...dash, z: 1 }]);
    assert.equal(a.escapeCd, delay === 0 ? 7 : 0);
    assert.ok(at(a.cd, 1) > 2);

    if (!delay) {
      assert.equal(a.vz, 0);
      assert.equal(a.recovery, 0);

      for (let j = 0; j < 16; j += 1) {
        step(s, []);
      }

      a.recovery = 0.5;
      step(s, [{}, dash]);
      assert.equal(a.dash, 0);
    }
  }
});

test("a slight analog tilt gives a full escape dash", () => {
  const s = duel();
  const a = at(s.p, 0);
  a.z = 0;
  at(s.p, 1).z = -3;
  a.recovery = 0.5;
  a.cd[1] = 2;
  step(s, [{ ...dash, x: 9 / 55 }]);

  for (let i = 0; i < 10; i += 1) {
    step(s, []);
  }

  assert.ok(a.x > 4.8);
});

test("a bot can anticipate a direct shot while dash recharges", () => {
  const s = duel();
  const a = at(s.p, 0);
  a.z = 4;
  at(s.p, 1).z = -4;
  a.cd[1] = 2;
  step(s, [{}, { keys: [true], aim: { x: 0, z: 4 } }]);

  for (let i = 0; i < 30; i += 1) {
    step(s, [{ jump: ai(s, 0).jump === true }]);
  }

  assert.ok(a.jumpCd > 0);
  assert.equal(a.h, 100);
});

test("batched guest taps survive release before the next host tick", () => {
  const s = duel();
  const a = at(s.p, 0);
  const release = { keys: [false, false, false, false], jump: false, x: 0 };
  a.cd[1] = 2;
  a.recovery = 0.4;
  step(s, [latchInput({ ...dash, x: 0.2 }, release)]);
  assert.equal(a.escapeCd, 7);
  assert.equal(a.dx, 1);
  step(s, [release, latchInput({ jump: true }, release)]);
  assert.ok(at(s.p, 1).air > 0);
  assert.equal(a.dashHeld, false);
});

test("bots on either side wait to perceive an incoming bolt before jumping", () => {
  for (const i of [0, 1]) {
    const s = duel();
    const bot = at(s.p, i);
    const shooter = at(s.p, 1 - i);
    bot.z = 4;
    bot.cd[1] = 2;
    shooter.z = -4;
    const fire = { keys: [true], aim: { x: 0, z: 4 } };
    step(s, i ? [fire] : [{}, fire]);
    assert.equal(ai(s, i).jump, false);

    for (let j = 0; j < 8; j += 1) {
      step(s, []);
    }

    assert.equal(ai(s, i).jump, true);
  }
});

test("a fresh dash press between samples escapes while a held dash does not", () => {
  for (const input of [
    dash,
    latchInput({ keys: [false, false] }, dash),
    { ...dash, dashTap: true },
  ]) {
    const s = duel();
    const a = at(s.p, 0);
    a.cd[1] = 2;
    step(s, [dash, nova]);
    step(s, [input]);
    assert.equal(a.escapeCd, input === dash ? 0 : 7);
  }
});

test("a second dash tap takes the new direction in a batched guest update", () => {
  const first = latchInput({ ...dash, x: -1 }, { keys: [false, false], x: 0 });
  const next = latchInput(first, { ...dash, dashTap: true, x: 1 });
  const s = duel();
  const a = at(s.p, 0);
  a.cd[1] = 2;
  a.recovery = 0.4;
  a.dashHeld = true;
  step(s, [next]);
  assert.equal(a.escapeCd, 7);
  assert.equal(a.dx, 1);
});

test("a high-speed launch cannot cross the centre of cover or tunnel through it", () => {
  for (const i of [0, 1]) {
    for (const speed of [135, 410]) {
      const s = behindCover(i);
      const c = at(cover, i);
      const a = at(s.p, 0);
      a.vz = -speed;
      const guest = structuredClone(a);
      predictMotion(guest, {}, 1 / 60, s.coverHp);
      step(s, []);
      assert.ok(a.z >= c.z + c.radius + 0.45 - 1e-6);
      assert.equal(a.z, guest.z);
    }
  }
});

test("a guest escape stays queued across a fractional prediction tick", () => {
  const s = duel();
  const a = at(s.p, 0);
  a.cd[1] = 2;
  a.recovery = 0.4;
  a.dashHeld = true;
  const guest = new GuestMotion();
  guest.receive(s, 0, null);
  guest.advance(s, 0, { ...dash, dashTap: true, x: -1 }, 0.005, 5);
  const next = guest.advance(s, 0, { keys: [false, false] }, 0.012, 17);
  assert.equal(at(next.p, 0).escapeCd, 7);
  assert.equal(at(next.p, 0).dx, -1);
});

test("host corrections put a guest on the authoritative side of intact cover", () => {
  for (const i of [0, 1]) {
    const s = behindCover(i);
    const body = at(s.p, 0);
    const guest = new GuestMotion();
    guest.receive(s, 0, null);
    guest.advance(s, 0, {}, 1 / 60, 20);
    body.z = at(cover, i).z - 2;
    guest.receive(s, 0, 20);

    for (let n = 1; n < 6; n += 1) {
      const corrected = guest.advance(s, 0, {}, 1 / 60, 20 + (n * 1000) / 60);
      assert.equal(at(corrected.p, 0).z, body.z);
    }
  }
});

test("each fighter can equip any pair of signature spells in either order", () => {
  for (const [index, hero] of heroes.entries()) {
    for (const q of [0, 1, 2]) {
      for (const e of [0, 1, 2]) {
        if (q === e) {
          continue;
        }

        const kit = kitForSpells(index, q, e);
        assert.equal(heroIndex(kit), index);
        assert.equal(spellsFor(kit)[2], hero.spells[q + 2]);
        assert.equal(spellsFor(kit)[3], hero.spells[e + 2]);
      }
    }
  }
});

test("a fresh second tap lifts from the first arc, no third lift or auto-jump on hold", () => {
  const s = duel();
  const a = at(s.p, 0);

  for (let tick = 0; tick < 18; tick += 1) {
    step(s, [{ jump: true }]);
  }

  assert.equal(a.doubleJumped, false);
  step(s, []);
  const before = jumpHeight(a.air - 1 / 60);
  step(s, [{ jump: true }]);
  assert.equal(a.doubleJumped, true);
  assert.equal(a.air, jumpTime);
  assert.equal(a.jumpCd, 1.25);
  assert.ok(Math.abs(before - jumpHeight(a.air, a.airStart)) < 1e-6);

  for (let tick = 0; tick < 14; tick += 1) {
    step(s, []);
  }

  assert.ok(jumpHeight(a.air, a.airStart) > 2.5);
  step(s, [{ jump: true }]);
  assert.ok(a.air < jumpTime - 0.2);

  for (let tick = 0; tick < 80; tick += 1) {
    step(s, [{ jump: true }]);
  }

  assert.deepEqual(
    s.events.map((e) => e.k),
    ["jump", "doubleJump"],
  );
  assert.equal(a.air, 0);
  assert.equal(a.airStart, 0);
  assert.equal(a.doubleJumped, false);
  step(s, []);
  step(s, [{ jump: true }]);
  assert.equal(a.air, jumpTime);
});

test("a double jump clears a delayed strike that outlasts one jump, but the ring still burns", () => {
  for (const second of [false, true]) {
    const s = duel();
    const a = at(s.p, 0);
    step(s, [{ jump: true }, { ...ultimate, aim: { x: a.x, z: a.z } }]);

    for (let tick = 1; tick <= 51; tick += 1) {
      step(s, [{ jump: second && tick === 32 }]);
    }

    assert.equal(a.h, second ? 100 : 79);
    a.z = 16;
    step(s, []);
    assert.ok(a.h < (second ? 100 : 79));
  }
});

test("air boosts stay in sync across fractional guest ticks, snapshots and host steps", () => {
  const s = fresh();
  s.phase = "fight";
  s.time = 60;
  const a = at(s.p, 0);
  const guest = new GuestMotion();
  guest.receive(s, 0, null);

  for (let tick = 0; tick < 68; tick += 1) {
    const input = { jump: tick === 0 || tick === 23 };
    const start = (tick * 1000) / 60;
    guest.advance(s, 0, input, 0.005, start + 5);
    const predicted = guest.advance(s, 0, {}, 1 / 60 - 0.005, start + 1000 / 60);
    step(s, [input]);
    const b = at(predicted.p, 0);
    assert.equal(b.air, a.air);
    assert.equal(b.airStart, a.airStart);
    assert.equal(b.doubleJumped, a.doubleJumped);

    if (tick === 23) {
      const packet = worldPacket.parse({ ack: [], serial: 0, seats: [], t: 0, s: snapshot(s) });
      const c = at(packet.s.p, 0);
      assert.equal(c.doubleJumped, true);
      assert.ok(Math.abs(c.airStart - a.airStart) < 0.001);
    }
  }
});

test("Iria and Nyx blink through intact cover, cancel knockback and retain a cooldown", () => {
  for (const [index, hero] of heroes.entries()) {
    const s = behindCover(0);
    const a = at(s.p, 0);
    a.kit = index * 3;
    const blinking = hero.name === "Iria" || hero.name === "Nyx";
    assert.equal(spellsFor(a.kit)[1].kind === "blink", blinking);

    if (!blinking) {
      continue;
    }

    at(s.p, 1).x = -6;
    a.vx = 15;
    a.recovery = 0.25;
    const start = a.z;
    const predicted = structuredClone(a);
    const input = { ...dash, aim: { x: a.x, z: -10 } };
    step(s, [input]);
    predictMotion(predicted, input, 1 / 60, s.coverHp);
    assert.equal(a.z, start - 5);
    assert.equal(a.z, predicted.z);
    assert.equal(a.recovery, 0);
    assert.equal(a.vx, 0);
    assert.equal(a.cd[1], 4);
    assert.equal(s.coverHp[0], 1);
    assert.deepEqual(
      s.events.map((e) => [e.k, e.z]),
      [
        ["blink", start],
        ["blinkIn", start - 5],
      ],
    );
    step(s, []);
    step(s, [input]);
    assert.equal(a.z, start - 5);
  }
});

test("blink follows movement before aim and backs off if its landing point is obstructed", () => {
  const s = behindCover(1);
  const c = at(cover, 1);
  const a = at(s.p, 0);
  a.kit = 8;
  a.z = c.z + 5;
  step(s, [{ ...dash, z: -1, aim: { x: c.x + 5, z: a.z } }]);
  assert.equal(a.x, c.x);
  assert.ok(a.z >= c.z + c.radius + 0.45 - 1e-6);
  assert.ok(a.z < c.z + c.radius + 0.55);
});

test("subnormal stick input cannot extend Blink beyond its range", () => {
  const s = duel();
  const a = at(s.p, 0);
  a.kit = 8;
  a.z = 0;
  step(s, [{ ...dash, x: Number.MIN_VALUE, z: Number.MIN_VALUE, aim: { x: 10, z: 0 } }]);
  assert.equal(a.x, 5);
  assert.equal(a.z, 0);
});

test("guest Blink stays at the destination across delayed and fractional acknowledgements", () => {
  for (const escape of [false, true]) {
    for (const delayed of [false, true]) {
      const s = duel();
      const a = at(s.p, 0);
      a.kit = escape ? 17 : 8;
      a.z = 0;
      at(s.p, 1).z = -6;

      if (escape) {
        a.recovery = 0.4;
        a.cd[1] = 2;
      }

      const guest = new GuestMotion();
      const dt = 1 / 60;
      const tap = { ...dash, aim: { x: 10, z: a.z }, dashTap: true };
      guest.receive(snapshot(s), 0, null);
      guest.advance(s, 0, {}, dt, 0);

      if (delayed) {
        for (const t of [1, 2]) {
          guest.advance(s, 0, { ...tap, dashTap: false }, dt, t * dt * 1000);
        }
      }

      const sent = (delayed ? 3 : 1) * dt * 1000;
      const predicted = guest.advance(s, 0, tap, dt, sent);
      assert.equal(at(predicted.p, 0).x, 5);

      if (delayed) {
        guest.receive(snapshot(s), 0, sent - dt * 1000);
        const replayed = guest.advance(s, 0, {}, dt, sent + dt * 1000);
        assert.equal(at(replayed.p, 0).x, 5);
      }

      step(s, [tap]);
      guest.receive(snapshot(s), 0, sent - 7);
      const confirmed = guest.advance(s, 0, {}, dt, sent + 2 * dt * 1000);
      assert.equal(at(confirmed.p, 0).x, a.x);
    }
  }
});

test("spell ranks track chosen slots through rounds and a timeout upgrades the primary", () => {
  const s = duel();
  at(s.p, 0).kit = kitForSpells(0, 1, 0);

  for (const pick of [1, 1, 2, undefined]) {
    s.phase = "fight";
    s.time = 60;
    at(s.p, s.round % 2).h = 0;
    step(s, []);
    assert.equal(s.phase, "pick");
    assert.equal(s.time, 12);
    s.time = 0;
    step(s, [{ pick }]);
  }

  const a = at(s.p, 0);
  assert.deepEqual(
    upgradesFor(a).map(({ spell, rank }) => [spell.name, rank]),
    [
      ["Flare", 2],
      ["Storm", 3],
      ["Nova", 2],
    ],
  );

  s.phase = "fight";
  s.time = 60;
  a.z = 1;
  const target = at(s.p, 1);
  target.z = -1;
  step(s, [primary]);

  for (let i = 0; i < 5; i += 1) {
    step(s, []);
  }

  assert.equal(target.h, 89);
  step(s, [{ ...nova, aim: { x: target.x, z: target.z } }]);

  for (let i = 0; i < 52; i += 1) {
    step(s, []);
  }

  assert.equal(target.h, 60);
  target.z = -1;
  step(s, [ultimate]);
  assert.equal(target.h, 43);
  assert.deepEqual(
    s.events.filter((e) => e.k === "hit").map((e) => [e.owner, e.damage]),
    [
      [0, 11],
      [0, 29],
      [0, 17],
    ],
  );
});

test("support ranks boost healing, protection and recharge without buffing other slots", () => {
  const effects = [0, 7, 3].map((kit) => {
    const s = duel();
    const a = at(s.p, 0);
    a.h = 30;
    a.kit = kit;
    a.up = [2, 2, 1];
    step(s, [ultimate]);

    return a;
  });

  assert.equal(at(effects, 0).h, 62);
  assert.ok(Math.abs(at(effects, 1).ward - 1.2) < 1e-6);
  assert.equal(at(effects, 2).cd[3], 3);
});

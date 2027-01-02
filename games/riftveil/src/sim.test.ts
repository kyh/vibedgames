import { GuestMotion } from "./prediction.ts";
import { cover, jumpHeight, jumpTime } from "./arena.ts";
import { predictMotion, ai, at, fresh, step, upgradesFor } from "./sim.ts";
import {
  heroes,
  heroFor,
  heroIndex,
  kitCount,
  kitForSpells,
  spellsFor,
  spellSlots,
} from "./heroes.ts";
import { inputPacket, worldPacket, snapshot, latchInput } from "./wire.ts";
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

test("chosen kits persist through draws and upgrades and default to Cael", () => {
  const s = fresh(3, [0, kitCount - 1]);
  const selected = [0, kitCount - 1, 2];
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

  assert.equal(kits.size, 720);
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
  const release = { keys: [false, false, false, false, false], jump: false, x: 0 };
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

test("legacy kits keep both spell bindings and give the remaining spell to R", () => {
  for (const [index, hero] of heroes.entries()) {
    for (const [q, e, r] of [
      [1, 2, 0],
      [0, 2, 1],
      [0, 1, 2],
    ] as const) {
      const kit = 3 * index + r;
      assert.equal(kitForSpells(index, q, e, r), kit);
      assert.equal(kitForSpells(index, e, q, r), kit + 18);
      assert.equal(spellsFor(kit)[4], hero.spells[r + 2]);
    }
  }
});

test("each fighter can equip and cast every ordered triple from a distinct six-spell book", () => {
  const ids = new Set<number>();
  const books = new Set<string>();

  for (const [index, hero] of heroes.entries()) {
    const [primarySpell, dodge, ...book] = hero.spells;
    const kinds = book.map(({ kind }) => kind);
    assert.equal(new Set(kinds).size, 6);
    books.add(kinds.toSorted().join(","));

    for (const q of book.keys()) {
      for (const e of book.keys()) {
        for (const r of book.keys()) {
          if (q === e || e === r || q === r) {
            continue;
          }

          const kit = kitForSpells(index, q, e, r);
          ids.add(kit);
          assert.deepEqual(spellSlots(kit), [q, e, r]);
          assert.equal(heroIndex(kit), index);
          assert.equal(heroFor(kit), hero);
          const equipped = spellsFor(kit);
          assert.deepEqual(equipped, [primarySpell, dodge, book[q], book[e], book[r]]);

          for (const slot of [2, 3, 4] as const) {
            const s = duel();
            const fighter = at(s.p, 0);
            fighter.kit = kit;
            const keys = equipped.map((_, i) => i === slot);
            step(s, [{ keys }]);
            assert.equal(at(s.events, 0).spell, equipped[slot].kind);
            assert.deepEqual(
              fighter.cd,
              equipped.map((skill, i) => (i === slot ? skill.cooldown : 0)),
            );
          }
        }
      }
    }
  }

  assert.equal(books.size, 6);
  assert.equal(ids.size, 720);
  assert.equal(kitCount, 720);
  assert.throws(() => kitForSpells(0, 1, 2, 1), RangeError);
  assert.throws(() => kitForSpells(0, 1, 2, 6), RangeError);
});

test("a short R tap and its upgrade survive the relay and hit with the equipped spell", () => {
  const s = fresh(8, [kitForSpells(1, 0, 1, 4)]);
  const packet = { t: 0, serial: 1, pick: 3, keys: [false, false, false, false, true] };
  const input = inputPacket.parse(packet);
  assert.equal(inputPacket.safeParse({ ...packet, pick: 4 }).success, false);
  assert.equal(inputPacket.safeParse({ ...packet, keys: packet.keys.slice(0, 4) }).success, false);
  s.phase = "pick";
  s.time = 0;
  step(s, [input]);
  const world = worldPacket.parse({ ack: [], serial: 1, seats: [], t: 0, s: snapshot(s) }).s;
  const caster = at(world.p, 0);
  const target = at(world.p, 1);
  const upgrade = at(upgradesFor(caster), 3);
  assert.equal(upgrade.slot, 4);
  assert.equal(upgrade.rank, 2);
  assert.equal(upgrade.spell.kind, "vortex");
  world.phase = "fight";
  world.time = 60;
  const aim = { x: target.x, z: target.z };
  step(world, [latchInput(input, { aim, keys: packet.keys.map(() => false) })]);
  assert.equal(at(world.marks, 0).pull, true);
  assert.equal(at(world.events, 0).spell, "vortex");
  advance(world, 40);
  assert.equal(target.h, 85);
  assert.ok(target.chill > 0);
  assert.equal(world.events.find((event) => event.k === "strike")?.spell, "vortex");
});

test("bots lead a ground strike on R and can upgrade that slot", () => {
  const s = fresh(2, [kitForSpells(0, 0, 2, 1)]);
  s.round = 3;
  s.phase = "pick";
  s.time = 0;
  step(s, [ai(s, 0)]);
  assert.equal(s.phase, "ready");
  const caster = at(s.p, 0);
  const upgrade = at(upgradesFor(caster), 3);
  assert.equal(upgrade.slot, 4);
  assert.equal(upgrade.spell.kind, "storm");
  assert.equal(upgrade.rank, 2);

  s.phase = "fight";
  s.time = 56;
  const target = at(s.p, 1);
  target.dx = 5;
  const expectedX = target.x + target.dx * 0.24;
  step(s, [ai(s, 0)]);
  const mark = at(s.marks, 0);
  assert.equal(mark.x, expectedX);
  assert.equal(mark.bonus, 4);
  assert.equal(caster.cd[4], 6);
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
  at(s.p, 0).kit = kitForSpells(0, 1, 0, 2);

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
      ["Mend", 1],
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

const advance = (s: ReturnType<typeof fresh>, frames: number) => {
  for (let tick = 0; tick < frames; tick += 1) {
    step(s, []);
  }
};

test("Shard, Vortex and Frost slow movement by 30% without weakening a dash", () => {
  for (const [cast, frames, duration] of [
    [primary, 3, 72],
    [nova, 39, 72],
    [ultimate, 1, 119],
  ] as const) {
    const s = duel();
    at(s.p, 0).kit = 8;
    const target = at(s.p, 1);
    step(s, [{ ...cast, aim: { x: target.x, z: target.z } }]);
    advance(s, frames - 1);
    assert.ok(Math.abs(target.chill - duration / 60) < 1e-6);
    const escaping = structuredClone(target);
    predictMotion(escaping, { ...dash, x: 1 }, 1 / 60, s.coverHp);
    assert.ok(Math.abs(escaping.x - target.x - 27 / 60) < 1e-6);

    for (let i = 0; i < duration; i += 1) {
      step(s, [{}, { x: 1 }]);
    }

    assert.ok(Math.abs(target.dx - 5.6 * 0.7) < 1e-6);
    assert.equal(target.chill, 0);
    step(s, [{}, { x: 1 }]);
    assert.ok(target.dx > 5.6 * 0.7);
  }
});

test("Salvo, Sunburst, Blast and Meteor burn once every half second without extra impulses", () => {
  for (const [kit, cast, frames, direct, ticks] of [
    [5, primary, 4, 15, 3],
    [11, primary, 3, 6, 3],
    [5, nova, 1, 23, 5],
    [5, ultimate, 72, 29, 5],
  ] as const) {
    const s = duel();
    at(s.p, 0).kit = kit;
    const target = at(s.p, 1);
    step(s, [{ ...cast, aim: { x: 0, z: target.z } }]);
    advance(s, frames - 1);
    assert.equal(target.h, 100 - direct);
    assert.equal(target.burn, ticks / 2);
    advance(s, 29);
    assert.equal(target.h, 100 - direct);
    advance(s, ticks * 30 - 29);
    assert.equal(target.h, 100 - direct - ticks);
    assert.equal(target.burn, 0);
    assert.equal(target.recovery, 0);
    const fire = s.events.filter((e) => e.k === "burn");
    assert.equal(fire.length, ticks);
    assert.ok(fire.every((e) => e.damage === 1 && e.owner === 0 && e.pushZ === undefined));
  }
});

test("rapid Sunburst hits refresh the burn without restarting or multiplying ticks", () => {
  const s = duel();
  at(s.p, 0).kit = 11;
  const target = at(s.p, 1);

  for (let i = 0; i < 100; i += 1) {
    step(s, [primary]);
  }

  assert.equal(s.events.filter((e) => e.k === "hit").length, 4);
  assert.equal(s.events.filter((e) => e.k === "burn").length, 3);
  assert.equal(target.h, 100 - 4 * 6 - 3);
  assert.ok(target.burn > 1);
});

test("reflecting a fire bolt transfers credit for a lethal burn and scores the round", () => {
  const s = duel();
  const attacker = at(s.p, 0);
  attacker.kit = 11;
  attacker.h = 21;
  step(s, [primary, nova]);
  assert.equal(attacker.h, 1);
  assert.equal(attacker.burnOwner, 1);
  advance(s, 30);
  assert.equal(attacker.h, 0);
  assert.equal(attacker.burn, 0);
  assert.ok(s.events.some((e) => e.k === "burn" && e.i === 0 && e.owner === 1));
  assert.equal(s.events.at(-1)?.k, "ko");
  assert.equal(s.win, 1);
  assert.deepEqual(s.score, [0, 1]);
});

test("Ward cleanses every element before a pending burn tick and blocks new effects", () => {
  const s = duel();
  at(s.p, 0).kit = 5;
  const target = at(s.p, 1);
  target.kit = 7;
  step(s, [nova]);
  advance(s, 29);
  target.chill = 1.2;
  target.shock = 1;
  target.z = -1;
  at(s.p, 0).kit = 8;
  step(s, [ultimate, ultimate]);
  assert.equal(target.h, 77);
  assert.deepEqual(
    [target.burn, target.burnTick, target.burnOwner, target.chill, target.shock],
    [0, 0, -1, 0, 0],
  );
  at(s.p, 0).kit = 5;
  step(s, [primary]);
  advance(s, 12);
  assert.equal(target.burn, 0);
  assert.equal(target.h, 77);
});

test("Storm halves attack recharge for two seconds while support and mobility stay ready", () => {
  for (const kit of [0, 3, 7]) {
    const s = duel();
    const target = at(s.p, 1);
    target.kit = kit;
    step(s, [{ ...ultimate, aim: { x: 0, z: target.z } }]);
    advance(s, 50);
    assert.equal(target.shock, 2);
    target.cd.fill(3);
    const predicted = structuredClone(target);

    for (let i = 0; i < 120; i += 1) {
      predictMotion(predicted, {}, 1 / 60, s.coverHp);
      step(s, []);
    }

    assert.equal(target.shock, 0);
    assert.deepEqual(target.cd.map(Math.round), [2, 1, 2, 1, 2]);
    assert.deepEqual(predicted.cd, target.cd);
    advance(s, 60);
    assert.ok(Math.abs(at(target.cd, 0) - 1) < 1e-6);
  }
});

test("a new host retains burn cadence, damage attribution and coexisting effects", () => {
  const s = fresh(8, [5]);
  s.phase = "fight";
  s.time = 60;
  Object.assign(at(s.p, 0), { x: 0, z: 1 });
  const target = at(s.p, 1);
  Object.assign(target, { x: 0, z: -1, chill: 2, shock: 2 });
  step(s, [nova]);
  advance(s, 29);
  const payload = { ack: [], serial: 0, seats: [], t: 0, s: snapshot(s) };
  const migrated = worldPacket.parse(payload).s;
  assert.equal(migrated.events.find((e) => e.k === "hit" && e.i === 1)?.spell, "blast");
  const copy = at(migrated.p, 1);
  assert.ok(copy.chill > 0 && copy.shock > 0 && copy.burn > 0);

  for (let i = 0; i < 121; i += 1) {
    step(s, []);
    step(migrated, []);
    assert.equal(copy.h, target.h);
  }

  assert.equal(copy.h, 72);
  assert.deepEqual([copy.burn, copy.shock, copy.chill], [0, 0, 0]);
  const ticks = migrated.events.filter((e) => e.k === "burn");
  assert.equal(ticks.length, 5);
  assert.ok(ticks.every((e) => e.owner === 0));
  at(payload.s.p, 1).shock = -1;
  assert.equal(worldPacket.safeParse(payload).success, false);
});

test("guest prediction matches chilled movement and Ward without predicting health loss", () => {
  const s = duel();
  const a = at(s.p, 0);
  Object.assign(a, { kit: 8, burn: 1.5, burnOwner: 1, chill: 1.2, shock: 2 });
  const guest = new GuestMotion();
  guest.receive(s, 0, null);

  for (let i = 0; i < 40; i += 1) {
    const input = i === 33 ? { keys: [false, false, false, false, true] } : { x: 1 };
    const display = guest.advance(s, 0, input, 1 / 60, ((i + 1) * 1000) / 60);
    const predicted = at(display.p, 0);
    assert.equal(predicted.h, a.h);
    step(s, [input]);
    assert.equal(predicted.x, a.x);
    assert.equal(predicted.chill, a.chill);
    assert.equal(predicted.shock, a.shock);
    assert.equal(predicted.burn, a.burn);
  }

  assert.equal(a.h, 99);
  assert.equal(a.chill, 0);
});

test("effects on a surviving fighter end when a fresh round starts", () => {
  const s = duel();
  Object.assign(at(s.p, 0), { burn: 1.5, burnOwner: 1, chill: 1.2, shock: 2 });
  at(s.p, 1).h = 0;
  step(s, []);
  s.time = 0;
  step(s, []);
  const a = at(s.p, 0);
  assert.deepEqual([a.burn, a.burnOwner, a.burnTick, a.chill, a.shock], [0, -1, 0, 0, 0]);
});

test("point-blank hits identify the firing bolt even when no in-flight frame reaches the guest", () => {
  const s = fresh();
  s.phase = "fight";
  s.time = 60;
  const [a, b] = s.p;
  assert.ok(a && b);
  a.x = 0;
  a.z = 0;
  b.x = 0;
  b.z = -1.6;
  step(s, [{ keys: [true], aim: { x: 0, z: -1 } }]);
  step(s, []);

  const { events, shots } = worldPacket.parse({
    ack: [],
    serial: 1,
    seats: [],
    t: 0,
    s: snapshot(s),
  }).s;

  const fired = events.find((e) => e.k === "flare");
  const hit = events.find((e) => e.k === "hit");
  assert.ok(fired && hit);
  assert.equal(hit.boltId, fired.id);
  assert.equal(hit.owner, fired.i);
  assert.equal(shots.length, 0);
});

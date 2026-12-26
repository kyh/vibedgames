import { test } from "node:test";
import assert from "node:assert/strict";
import { at, fresh, step } from "./sim.ts";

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
  at(s.p, 1).z = -13;
  step(s, []);
  assert.ok(at(s.p, 1).h < 16);
  step(s, [{}, { ...dash, z: 1 }]);

  for (let i = 0; i < 10; i += 1) {
    step(s, []);
  }

  assert.ok(at(s.p, 1).z > -12);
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

test("R cycles to new living opponent and only acts once per press", () => {
  const s = fresh();
  s.phase = "fight";
  s.time = 60;
  at(s.p, 5).h = 0;

  for (let k = 0; k < 10; k += 1) {
    step(s, [{ cycle: 1 }]);
  }

  assert.equal(at(s.p, 0).target, 6);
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

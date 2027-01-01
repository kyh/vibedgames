import assert from "node:assert/strict";
import { test } from "node:test";
import { setInterval } from "node:timers/promises";

import { Duel } from "../src/online.ts";
import { neutral } from "../src/types.ts";
import type { CombatEvent } from "../src/types.ts";

test("a malformed room code is rejected before dialing", () => {
  const wrong = new Duel("kiro", "A!?");
  assert.equal(wrong.status, "error");
  assert.match(wrong.message, /six/u);
});

const until = async (ready: () => boolean, tick: () => void) => {
  const deadline = performance.now() + 8000;

  for await (const advance of setInterval(8, tick)) {
    if (ready()) {
      return;
    }

    assert.ok(performance.now() < deadline, `Timed out waiting for ${String(ready)}`);
    advance();
  }
};

test(
  "two clients finish a duel and vote for a rematch",
  {
    skip: process.env.SKYBREAK_ONLINE !== "1",
  },
  async (t) => {
    const host = new Duel("bao", undefined, "moon");
    t.after(() => {
      host.close();
    });
    await until(
      () => host.status === "waiting",
      () => {
        host.tick(neutral);
      },
    );
    const guest = new Duel("kage", host.code.toLowerCase());
    t.after(() => {
      guest.close();
    });
    const guestFx: CombatEvent[] = [];

    const tick = () => {
      host.tick(neutral);
      guestFx.push(...guest.tick(neutral));
    };

    await until(() => guest.status === "playing", tick);
    assert.ok(host.countdown > 0 && guest.countdown > 0);
    assert.equal(guest.state?.stage, "moon");
    assert.deepEqual(
      guest.state?.fighters.map((f) => f.hero),
      ["bao", "kage"],
    );
    const extra = new Duel("yuna", host.code);
    t.after(() => {
      extra.close();
    });
    await until(
      () => extra.status === "error",
      () => {
        tick();
        extra.tick(neutral);
      },
    );
    assert.match(extra.message, /two players/u);
    await until(() => guest.countdown === 0, tick);
    assert.ok(host.state);
    const initial = host.state.fighters[1].x;
    guest.tick({ ...neutral, left: true });
    assert.equal(guest.state?.fighters[1].action, "run");
    assert.equal(host.state.fighters[1].x, initial, "guest pose is predicted before host response");
    await until(
      () => host.state?.fighters[1].action === "run",
      () => {
        host.tick(neutral);
        guest.tick({ ...neutral, left: true });
      },
    );
    await until(() => (guest.state?.fighters[1].x ?? initial) < initial, tick);
    guest.tick({ ...neutral, special: true });
    guest.tick(neutral);
    await until(() => guestFx.some((e) => e.type === "hit"), tick);
    assert.ok(host.state.fighters[0].damage > 0);
    assert.equal(guestFx.filter((e) => e.type === "special").length, 1);
    host.state.remaining = 3;
    await until(() => guest.status === "finished", tick);
    assert.equal(host.state.winner, 1);
    assert.equal(guest.state?.winner, 1);
    guest.rematch();
    await until(() => host.rivalVoted, tick);
    assert.equal(host.status, "finished");
    host.rematch();
    await until(() => guest.status === "playing", tick);
    assert.equal(guest.voted, false);
    assert.equal(host.rivalVoted, false);
    assert.equal(guest.state?.fighters[0].damage, 0);
    assert.ok(guest.countdown > 0);
    guest.close();
    await until(
      () => host.status === "error",
      () => {
        host.tick(neutral);
      },
    );
    assert.match(host.message, /disconnected/u);
  },
);

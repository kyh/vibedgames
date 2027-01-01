import assert from "node:assert/strict";
import { test } from "node:test";
import { setInterval } from "node:timers/promises";

import { MultiplayerClient, RECONNECT_GRACE_MS } from "@vibedgames/multiplayer";

import { Duel, findDuel } from "../src/online.ts";
import { neutral } from "../src/types.ts";
import type { CombatEvent } from "../src/types.ts";

test("a malformed room code is rejected before dialing", () => {
  const wrong = new Duel("kiro", "A!?");
  assert.equal(wrong.status, "error");
  assert.match(wrong.message, /six/u);
});

const until = async (ready: () => boolean, tick: () => void, timeout = 8000) => {
  const deadline = performance.now() + timeout;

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

test("a cancelled public search does not open a room", async (t) => {
  const controller = new AbortController();
  const waiting = Promise.withResolvers<Response>();
  t.mock.method(globalThis, "fetch", async () => await waiting.promise);
  const request = findDuel("kiro", "moon", controller.signal);
  controller.abort();
  await assert.rejects(request, { name: "AbortError" });
  waiting.resolve(Response.json({ room: "skybreak-duel-v1-12345678" }));
  await assert.rejects(findDuel("kiro", "moon", controller.signal), { name: "AbortError" });
});

test(
  "quick match pairs two public players and keeps a third out of the duel",
  { skip: process.env.SKYBREAK_ONLINE !== "1" },
  async (t) => {
    const controller = new AbortController();

    const [left, right] = await Promise.all([
      findDuel("kiro", "dusk", controller.signal),
      findDuel("yuna", "moon", controller.signal),
    ]);

    t.after(() => {
      left.close();
      right.close();
    });

    const tick = () => {
      left.tick(neutral);
      right.tick(neutral);
    };

    await until(() => left.status === "playing" && right.status === "playing", tick);
    assert.ok(left.isPublic && right.isPublic);
    assert.notEqual(left.side, right.side);
    assert.equal(left.state?.stage, left.side === 0 ? "dusk" : "moon");
    assert.equal(left.state?.stage, right.state?.stage);
    assert.equal(left.state?.fighters[left.side].hero, "kiro");
    assert.equal(right.state?.fighters[right.side].hero, "yuna");

    const extra = await findDuel("kage", "summit", controller.signal);
    t.after(() => {
      extra.close();
    });
    await until(
      () => extra.status === "waiting",
      () => {
        tick();
        extra.tick(neutral);
      },
    );
    assert.equal(extra.side, 0);
    assert.equal(extra.state, null);
    assert.equal(left.status, "playing");
    assert.equal(right.status, "playing");
  },
);

test(
  "transport drops pause both seats, preserve state, then time out without a role swap",
  { skip: process.env.SKYBREAK_ONLINE !== "1" },
  async (t) => {
    const updates = t.mock.method(MultiplayerClient.prototype, "updateMyState");
    const host = new Duel("kiro");
    t.after(() => {
      host.close();
    });
    await until(
      () => host.status === "waiting",
      () => {
        host.tick(neutral);
      },
    );

    const guest = new Duel("yuna", host.code);
    t.after(() => {
      guest.close();
    });

    const tick = () => {
      host.tick(neutral);
      guest.tick(neutral);
    };

    await until(() => (guest.state?.tick ?? 0) > 2, tick);
    const a = updates.mock.calls[0]?.this;
    const b = updates.mock.calls[1]?.this;
    assert.ok(a instanceof MultiplayerClient && a.isHost);
    assert.ok(b instanceof MultiplayerClient && !b.isHost);
    assert.ok(host.state);
    host.state.fighters[0].damage = 35;
    await until(() => guest.state?.fighters[0].damage === 35, tick);

    const recover = async (connection: MultiplayerClient) => {
      connection.dropConnection();
      await until(() => host.reconnecting && guest.reconnecting, tick);
      assert.ok(guest.reconnectSeconds > 0 && host.reconnectSeconds > 0);
      const frame = host.state?.tick ?? 0;
      const time = guest.state?.remaining;
      host.tick({ ...neutral, right: true });
      guest.tick({ ...neutral, jump: true });
      assert.equal(host.state?.tick, frame);
      assert.equal(guest.state?.remaining, time);

      if (connection === a) {
        await until(() => b.isHost, tick, 12_000);
        assert.equal(host.state?.tick, frame);
        assert.equal(guest.side, 1);
        assert.ok(guest.reconnecting);
      }

      connection.redial();
      await until(
        () => !host.reconnecting && !guest.reconnecting && (guest.state?.tick ?? 0) > frame,
        tick,
      );
      assert.equal(guest.state?.fighters[0].damage, 35);
      assert.equal(host.state?.fighters[1].action, "idle");
      assert.equal(guest.side, 1);
      assert.equal(host.side, 0);
    };

    await recover(a);
    assert.ok(b.isHost && !a.isHost);
    await recover(b);
    await until(
      () => host.state?.fighters[1].action === "shield",
      () => {
        host.tick(neutral);
        guest.tick({ ...neutral, shield: true });
      },
    );
    b.dropConnection();
    await until(() => host.reconnecting && guest.reconnecting, tick);
    const expired = performance.now() + RECONNECT_GRACE_MS + 10;
    const clock = t.mock.method(performance, "now", () => expired);
    tick();
    clock.mock.restore();
    assert.equal(host.status, "error");
    assert.equal(guest.status, "error");
    assert.match(host.message, /timed out/u);
  },
);

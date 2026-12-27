import assert from "node:assert/strict";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

import { flagValue, inSequence, poll, startVite } from "@repo/smoke";
import { EVICTION_TIMEOUT_MS, RECONNECT_GRACE_MS } from "@vibedgames/multiplayer";
import { chromium } from "playwright-core";
import type { Browser, BrowserContext, Page } from "playwright-core";

const gameDir = path.resolve(import.meta.dirname, "..");
const urlFlag = flagValue("--url", process.argv);
const room = `t${process.pid}-${Date.now().toString(36)}`;

const RIVALS_LAG_MS = 80;

const NO_DRAW =
  "WebGLRenderingContext.prototype.drawArrays = WebGLRenderingContext.prototype.drawElements = () => {};";

const startDev = async () => {
  const port = 5400 + Math.floor(Math.random() * 400);
  const child = await startVite({ gameDir, port, timeoutMs: 60_000 });

  return { stop: () => child.kill(), url: `http://localhost:${port}` };
};

const untilArg = async <R, A>(
  page: Page,
  fn: Parameters<typeof page.evaluate<R, A>>[0],
  label: string,
  arg: A,
  timeoutMs = 15_000,
) => {
  const found = await poll(async () => await page.evaluate(fn, arg), Boolean, {
    intervalMs: 100,
    timeoutMs,
  });

  if (found === null) {
    throw new Error(`timeout: ${label}`);
  }

  return found;
};

const until = async <R,>(
  page: Page,
  fn: Parameters<typeof page.evaluate<R, null>>[0],
  label: string,
  timeoutMs = 15_000,
) => await untilArg(page, fn, label, null, timeoutMs);

const net = async (page: Page) =>
  await page.evaluate(() => {
    const c = window.__starfall?.client;

    if (c === null || c === undefined) {
      throw new Error("window.__starfall has no client");
    }

    return { hostId: c.hostId, id: c.playerId ?? "", isHost: c.isHost, status: c.connectionStatus };
  });

const summary = async (page: Page) => {
  const found = await page.evaluate(() => window.__starfall?.summary() ?? null);

  if (found === null) {
    throw new Error("window.__starfall is missing: run the game in dev mode");
  }

  return found;
};

const ship = async (page: Page) =>
  await page.evaluate(() => ({
    x: window.__starfall?.scene.shipX ?? 0,
    y: window.__starfall?.scene.shipY ?? 0,
  }));

const flyTo = async (page: Page, other: Page) => {
  const at = await ship(other);
  await page.evaluate(([x, y]) => window.__starfall?.warp(x, y), [at.x + 150, at.y] as const);
};

const enemyIds = async (page: Page) =>
  await page.evaluate(() => window.__starfall?.scene.world.enemies.map((e) => e.id) ?? []);

const key = async (page: Page, type: string, k: string) =>
  await page.evaluate(([t, name]) => window.dispatchEvent(new KeyboardEvent(t, { key: name })), [
    type,
    k,
  ] as const);

const dropLink = async (page: Page, ms: number) => {
  await page.evaluate((holdMs) => {
    const client = window.__starfall?.client;
    client?.dropConnection(4000);
    setTimeout(() => client?.redial(), holdMs);
  }, ms);
};

const assertTicking = async (page: Page, ms: number, label: string) => {
  const read = async () =>
    await page.evaluate(
      () =>
        [
          window.__starfall?.summary().now ?? 0,
          window.__starfall?.scene.world.asteroids[0]?.x ?? 0,
        ] as const,
    );

  const a = await read();

  await sleep(ms);

  const b = await read();

  assert.ok(
    b[0] > a[0] && b[1] !== a[1],
    `${label}: world frozen (${a.join("/")} → ${b.join("/")})`,
  );
};

const errors: string[] = [];

const delayed = async (context: BrowserContext, lagMs: number) => {
  await context.routeWebSocket(/\/parties\//u, (ws) => {
    const server = ws.connectToServer();
    ws.onMessage((m) => {
      setTimeout(() => {
        server.send(m);
      }, lagMs / 2);
    });
    server.onMessage((m) => {
      setTimeout(() => {
        ws.send(m);
      }, lagMs / 2);
    });
  });
};

const open = async (browser: Browser, url: string, name: string, rivals = 0) => {
  const context = await browser.newContext();

  if (rivals > 0) {
    await delayed(context, RIVALS_LAG_MS);
    await context.addInitScript({ content: NO_DRAW });
  }

  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(`${name}: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !m.text().includes("Failed to load resource")) {
      errors.push(`${name}: ${m.text()}`);
    }
  });
  await page.goto(`${url}/?room=${room}${rivals > 0 ? "-rivals" : ""}&rivals=${rivals}`);
  await until(
    page,
    () => window.__starfall?.client?.connectionStatus === "connected",
    `${name} connected`,
  );

  return page;
};

const startPlay = async (page: Page, name: string) => {
  await key(page, "keyup", "Shift");
  await until(page, () => window.__starfall?.summary().alive, `${name} spawned`);
};

const join = async (
  browser: Browser,
  url: string,
  name: string,
  expectHost: boolean,
  rivals = 0,
) => {
  const page = await open(browser, url, name, rivals);
  const n = await net(page);
  assert.equal(n.isHost, expectHost, `${name} host role`);
  await startPlay(page, name);

  return page;
};

const rockAt = ([x, y]: readonly [number, number]) => window.__starfall?.rock(x, y) ?? 0;

interface Presence {
  present: boolean;
  alive?: boolean;
}

const seesPeer = async (page: Page, id: string, want: Presence, label: string) =>
  await untilArg(
    page,
    ([peerId, expected]) => {
      const p = window.__starfall?.client?.players[peerId];

      return (
        p !== undefined &&
        (p.connected ?? true) &&
        p.state?.present === expected.present &&
        (expected.alive === undefined || p.state.alive === expected.alive)
      );
    },
    label,
    [id, want] as const,
  );

const namedIn = ([field, id]: readonly [string, string]) => {
  const text = JSON.stringify(window.__starfall?.client?.sharedState?.[field] ?? {});

  return text.includes(`"${id}"`) ? text : null;
};

const CHUNK_PX = 320;
const MAP_PX = 17_920;

const solidChunk = () => {
  const rock = window.__starfall?.rock;

  for (let id = 0; id < 56 * 56; id += 1) {
    const [x, y] = [(id % 56) * 320, Math.floor(id / 56) * 320];

    const solid = [10, 90, 170, 250, 310].every((dx) =>
      [10, 90, 170, 250, 310].every((dy) => (rock?.(x + dx, y + dy) ?? 0) > 20),
    );

    if (solid) {
      return { id, x, y };
    }
  }

  return null;
};

const rockOver = ([x0, y0, size, gap]: readonly [number, number, number, number]) => {
  const out: number[] = [];

  for (let y = y0 + gap / 2; y < y0 + size; y += gap) {
    for (let x = x0 + gap / 2; x < x0 + size; x += gap) {
      out.push(window.__starfall?.rock(x, y) ?? 0);
    }
  }

  return out;
};

const rivalsOnline = async (browser: Browser, url: string) => {
  const host = await join(browser, url, "rival host", true, 4);
  const guest = await join(browser, url, "rival guest", false, 4);
  await until(host, () => (window.__starfall?.rivals().size ?? 0) >= 2, "rivals join");
  await until(
    host,
    () =>
      [...(window.__starfall?.rivals().values() ?? [])].some(
        ({ pilot }) => (pilot.hold.get(1) ?? 0) >= 12 || pilot.skills.size > 0,
      ),
    "a rival banks the ore it digs, over a slow link",
    90_000,
  );
  step("rivals bank what they dig over a slow link");

  const before = await summary(guest);

  const prey = await host.evaluate(() => {
    const [r] = window.__starfall?.rivals().values() ?? [];
    const now = window.__starfall?.summary().now ?? 0;

    if (r) {
      r.pilot.alive = true;
      r.pilot.skills.clear();
      r.pilot.invulnUntil = now;
      r.pilot.foughtAt = now + 60_000;
      r.hull.hp = 1;
    }

    return r?.id ?? "";
  });

  await guest.evaluate(
    ([id, n]) => window.__starfall?.scene.netSendEvent("intents", { n, r: [[id, 40, 0, 0, 0, 0]] }),
    [prey, before.round.idx] as const,
  );
  await untilArg(
    guest,
    (had) => (window.__starfall?.summary().runPoints ?? 0) >= had + 45,
    "the guest is paid for a rival it brought down",
    before.runPoints,
  );
  step("a guest's hits bring a rival down, and it gets the credit");

  const flown = await host.evaluate(() => {
    const r = [...(window.__starfall?.rivals().values() ?? [])].find((one) => one.pilot.alive);

    if (r) {
      r.score = 123_456;
      r.pilot.skills.add("twin");
    }

    return r?.id ?? "";
  });

  await untilArg(
    guest,
    (id) => {
      const rows = Object.entries(window.__starfall?.client?.sharedState?.rv ?? {});
      const row: unknown = rows.find(([rowId]) => rowId === id)?.[1];

      return Array.isArray(row) && Number(row[4]) >= 123_456;
    },
    "the guest has the rival's new score and skill",
    flown,
  );
  await host.context().close();
  await until(
    guest,
    () => window.__starfall?.client?.isHost,
    "guest takes over the rivals",
    40_000,
  );
  await untilArg(
    guest,
    (id) => {
      const r = window.__starfall?.rivals().get(id);

      return r !== undefined && r.score >= 123_456 && r.pilot.skills.has("twin");
    },
    "the rival flies on with its score and skills",
    flown,
  );
  step("host leaves → the next one flies the same rivals on");
  await guest.context().close();
};

const step = (name: string, note?: string) => {
  console.log(`PASS ${name}${note !== undefined && note !== "" ? ` — ${note}` : ""}`);
};

const vite = urlFlag === null ? await startDev() : { stop: null, url: urlFlag };

const browser = await chromium.launch({
  args: [
    "--disable-background-timer-throttling",
    "--disable-backgrounding-occluded-windows",
    "--disable-renderer-backgrounding",
  ],
  channel: "chrome",
  headless: true,
});

try {
  const host = await join(browser, vite.url, "host", true);
  const guest = await join(browser, vite.url, "guest", false);
  const hostNet = await net(host);
  const hostId = hostNet.id;
  const guestNet = await net(guest);
  const guestId = guestNet.id;
  await flyTo(guest, host);
  await seesPeer(host, guestId, { present: true }, "host sees guest");
  await seesPeer(guest, hostId, { present: true }, "guest sees host");
  step("join + mutual presence");

  const g = await ship(guest);

  const droneId = await host.evaluate(
    ([x, y]) => window.__starfall?.spawnEnemy("drone", x + 400, y) ?? null,
    [g.x, g.y] as const,
  );

  await untilArg(
    guest,
    (id) => window.__starfall?.scene.world.enemies.some((e) => e.id === id),
    "drone on guest",
    droneId,
  );
  await guest.evaluate(
    (id) => window.__starfall?.scene.netSendEvent("intents", { h: [["e", id, 1e6]] }),
    droneId,
  );
  await untilArg(
    host,
    (id) => window.__starfall?.scene.world.enemies.some((e) => e.id === id) !== true,
    "host killed drone",
    droneId,
  );
  await untilArg(
    guest,
    (id) => window.__starfall?.scene.world.enemies.some((e) => e.id === id) !== true,
    "guest saw kill",
    droneId,
  );
  step("gameplay events cross the wire");

  const face = await guest.evaluate(
    ([x, y]) => window.__starfall?.survey(x, y, 1500).face ?? null,
    [g.x, g.y] as const,
  );

  assert.ok(face, "no rock near the guest");
  const pit = [face.x, face.y] as const;
  const solid = await guest.evaluate(rockAt, pit);
  assert.ok(solid > 0 && (await host.evaluate(rockAt, pit)) === solid, "same rock on both");
  await guest.evaluate(([x, y]) => {
    for (let i = 0; i < 6; i += 1) {
      window.__starfall?.cut(x, y, 60, 40);
    }
  }, pit);
  const opened = await guest.evaluate(rockAt, pit);
  assert.ok(opened <= 0, "the guest cut the rock open");
  await untilArg(
    host,
    ([x, y, want]) => window.__starfall?.rock(x, y) === want,
    "host sees the guest's cut",
    [...pit, opened] as const,
  );
  step("one player's digging opens the rock for everyone");

  const seam = await host.evaluate(solidChunk);
  assert.ok(seam, "no solid chunk on the map");

  const digging = await host.evaluate(({ x, y }) => {
    let n = 0;

    return Number(
      setInterval(() => {
        n += 1;
        window.__starfall?.cut(x + 60 + ((n * 67) % 200), y + 60 + ((n * 41) % 200), 60, 2);
      }, 60),
    );
  }, seam);

  const railgunId = await host.evaluate(
    ([x, y]) => window.__starfall?.spawnItem("weapon", "RAILGUN", x, y) ?? null,
    [g.x, g.y] as const,
  );

  await until(
    guest,
    () => window.__starfall?.summary().weapon === "RAILGUN",
    "guest holds RAILGUN",
  );
  await untilArg(
    host,
    (id) => window.__starfall?.scene.world.items.some((it) => it.id === id) !== true,
    "host removed item",
    railgunId,
  );
  const hostSummary = await summary(host);
  assert.notEqual(hostSummary.weapon, "RAILGUN", "host kept its own weapon");

  const mastery = await until(
    guest,
    () => {
      const el = document.querySelector("#weapon-mastery");

      return el instanceof HTMLElement && el.hidden === false ? el.textContent : null;
    },
    "guest mastery HUD",
  );

  step("pickup ownership (guest RAILGUN + mastery HUD)", mastery);

  await key(guest, "keydown", "Escape");
  await until(guest, () => window.__starfall?.scene.paused, "guest paused");
  await seesPeer(host, guestId, { present: false }, "host sees guest docked");
  await assertTicking(host, 400, "host during guest pause");
  await key(guest, "keydown", "Escape");
  await until(
    guest,
    () => window.__starfall?.scene.paused !== true && window.__starfall?.summary().alive,
    "guest resumed",
  );
  await seesPeer(host, guestId, { present: true }, "host sees guest back");
  step("pause on one side does not freeze the other");

  await inSequence(
    [
      { id: guestId, name: "guest", other: host, page: guest },
      { id: hostId, name: "host", other: guest, page: host },
    ],
    async ({ id, name, other, page }) => {
      await until(page, () => window.__starfall?.summary().alive, `${name} alive`);
      await page.evaluate(() => window.__starfall?.setShield(0));
      await until(page, () => window.__starfall?.summary().alive === false, `${name} died`);
      await seesPeer(other, id, { alive: false, present: true }, `${name} death seen`);
      await until(page, () => window.__starfall?.summary().alive, `${name} re-entered`);
      await flyTo(page, other);
      await seesPeer(other, id, { alive: true, present: true }, `${name} re-entry seen`);
    },
  );

  step("restart from each side", "death → re-entry (no rematch concept)");

  await until(guest, () => window.__starfall?.summary().alive, "guest flying");
  await guest.evaluate(() => {
    window.__starfall?.grantOre(40, 0, 0);
    window.__starfall?.setShield(0);
  });
  const wreck = await ship(guest);
  await until(host, () => (window.__starfall?.summary().shards ?? 0) > 0, "the hold spilled");
  assert.deepEqual(
    Object.values(await guest.evaluate(() => window.__starfall?.summary().hold ?? {})),
    [0, 0, 0],
    "the dead ship kept its ore",
  );
  await host.evaluate(([x, y]) => window.__starfall?.warp(x, y), [wreck.x, wreck.y] as const);
  await until(host, () => (window.__starfall?.summary().hold.IRON ?? 0) > 0, "host looted it");
  await until(guest, () => window.__starfall?.summary().alive, "guest back after the raid");
  step("a death drops the hold for a rival to take");

  const pauseAndBack = async () => {
    await key(guest, "keydown", "Escape");
    await until(guest, () => window.__starfall?.scene.paused, "guest paused with ore");
    await key(guest, "keydown", "Escape");
    await until(
      guest,
      () => window.__starfall?.scene.paused !== true && window.__starfall?.summary().alive,
      "guest back from the pause",
    );

    return await guest.evaluate(() => window.__starfall?.summary().hold.IRON);
  };

  await guest.evaluate(() => {
    window.__starfall?.grantOre(20, 0, 0);
    window.__starfall?.setShield(60);
  });
  assert.equal(await pauseAndBack(), 0, "pausing mid-fight kept the ore");
  await guest.evaluate(() => window.__starfall?.grantOre(20, 0, 0));
  const parked = await ship(guest);
  assert.ok(((await pauseAndBack()) ?? 0) >= 20, "pausing in peace lost the ore");
  const returned = await ship(guest);
  assert.ok(
    Math.hypot(returned.x - parked.x, returned.y - parked.y) < 250,
    "pausing in peace moved the ship",
  );
  step("pausing drops the hold mid-fight, and keeps it and the spot in peace");

  await untilArg(
    host,
    (chunk) =>
      JSON.stringify(window.__starfall?.client?.sharedState?.tr ?? {}).includes(`"${chunk}":`),
    "host saved a chunk it was still digging",
    seam.id,
    40_000,
  );
  await host.evaluate((timer) => {
    clearInterval(timer);
  }, digging);
  const dug = await host.evaluate(rockOver, [seam.x, seam.y, CHUNK_PX, 20] as const);
  await poll(
    async () => await guest.evaluate(rockOver, [seam.x, seam.y, CHUNK_PX, 20] as const),
    (seen) => seen.every((v, i) => v === dug[i]),
    { intervalMs: 200, timeoutMs: 6000 },
  );
  assert.deepEqual(
    await guest.evaluate(rockOver, [seam.x, seam.y, CHUNK_PX, 20] as const),
    dug,
    "a save wore the guest's rock twice",
  );
  step("a save taken mid-dig leaves both with the same rock");

  const h = await ship(host);

  const bossId = await host.evaluate(
    ([x, y]) => window.__starfall?.spawnEnemy("dreadnought", x + 900, y + 900) ?? null,
    [h.x, h.y] as const,
  );

  if (bossId === null || droneId === null || railgunId === null) {
    throw new Error("the dev hooks spawned nothing");
  }

  await untilArg(
    guest,
    (id) => window.__starfall?.scene.world.enemies.some((e) => e.id === id),
    "boss on guest",
    bossId,
  );
  const epoch = await guest.evaluate(() => window.__starfall?.scene.world.arenaEpoch);
  await host.context().close();
  await until(
    guest,
    () => window.__starfall?.client?.isHost === true && window.__starfall.scene.wasHost,
    "guest promoted",
    30_000,
  );
  assert.equal(
    await guest.evaluate(() => window.__starfall?.scene.world.arenaEpoch),
    epoch,
    "epoch kept",
  );
  const guestEnemies = await enemyIds(guest);
  assert.ok(guestEnemies.includes(bossId), "boss kept across migration");
  await untilArg(
    guest,
    (id) => !(id in (window.__starfall?.client?.players ?? {})),
    "departed host left the roster",
    hostId,
    RECONNECT_GRACE_MS + EVICTION_TIMEOUT_MS,
  );
  step("host leaves → guest promoted, world continues");

  const late = await join(browser, vite.url, "late", false);
  const lateNet = await net(late);
  const lateId = lateNet.id;
  await untilArg(
    late,
    (id) => window.__starfall?.scene.world.enemies.some((e) => e.id === id),
    "late sees boss",
    bossId,
  );
  await seesPeer(guest, lateId, { present: true }, "new host sees late joiner");
  await untilArg(
    late,
    ([x, y, want]) => window.__starfall?.rock(x, y) === want,
    "late joiner gets the worn rock",
    [...pit, opened] as const,
  );
  step("late join");

  await dropLink(late, 1500);
  await until(
    late,
    () => window.__starfall?.client?.connectionStatus !== "connected",
    "late dropped",
  );
  await assertTicking(late, 400, "guest during blip");
  await until(
    late,
    () => window.__starfall?.client?.connectionStatus === "connected",
    "late readmitted",
  );
  await untilArg(
    late,
    (id) => window.__starfall?.scene.world.enemies.some((e) => e.id === id),
    "late reconciled",
    bossId,
  );
  await dropLink(guest, 1500);
  await until(
    guest,
    () => window.__starfall?.client?.connectionStatus !== "connected",
    "host dropped",
  );
  assert.ok(
    (await guest.evaluate(() => window.__starfall?.summary().isHost)) === true,
    "host keeps authority through the blip",
  );
  await assertTicking(guest, 400, "host during blip");
  await until(
    guest,
    () => window.__starfall?.client?.connectionStatus === "connected",
    "host readmitted",
  );
  assert.deepEqual(
    await guest.evaluate(() => [
      window.__starfall?.client?.isHost,
      window.__starfall?.scene.hostSnapshotReady,
      window.__starfall?.scene.world.arenaEpoch,
    ]),
    [true, true, epoch],
    "host resumed without re-adopting",
  );

  const before = await late.evaluate(
    (id) => window.__starfall?.scene.world.enemies.find((e) => e.id === id)?.x,
    bossId,
  );

  await untilArg(
    late,
    ([id, x]) => window.__starfall?.scene.world.enemies.find((e) => e.id === id)?.x !== x,
    "guest streams again",
    [bossId, before ?? null] as const,
  );
  step("reconnect: prediction during blip, host continuity");

  await late.evaluate(() => {
    const spot = window.__starfall?.summary().shops[1];
    window.__starfall?.grantOre(60, 0, 0);
    window.__starfall?.warp(spot?.x ?? 0, spot?.y ?? 0);
  });
  await until(late, () => window.__starfall?.summary().docked, "late docked");
  assert.equal(
    await late.evaluate(() => window.__starfall?.buy("tractor")),
    true,
    "bought a skill",
  );
  await untilArg(
    guest,
    (id) =>
      JSON.stringify(window.__starfall?.client?.players[id]?.state ?? {}).includes('"up":4096'),
    "host sees the bought skill",
    lateId,
  );
  step("a shop sells an upgrade and everyone sees it");

  await guest.evaluate(() => {
    const game = window.__starfall;
    game?.setArenaEpoch(game.summary().now - 599_000);
  });
  await inSequence([guest, late], async (page) => {
    await until(page, () => window.__starfall?.summary().round.idx === 1, "round turned");
    await until(page, () => window.__starfall?.summary().alive, "dropped into the new round");
    const { hold, round, skills } = await summary(page);
    assert.deepEqual(skills, [], "skills start over");
    assert.equal(Object.keys(hold).length, 0, "the hold starts over");
    assert.equal(round.score, 0, "the score starts over");
  });
  const turnedMap = [0, 0, MAP_PX, 140] as const;
  assert.deepEqual(
    await late.evaluate(rockOver, turnedMap),
    await guest.evaluate(rockOver, turnedMap),
    "both on the same new map",
  );
  const block = await late.evaluate(solidChunk);
  assert.ok(block, "no solid chunk on the new map");
  const vein = [block.x + 150, block.y + 150] as const;
  await late.evaluate(([x, y]) => {
    for (let i = 0; i < 4; i += 1) {
      window.__starfall?.cut(x, y, 60, 40);
    }
  }, vein);
  const worn = await late.evaluate(rockAt, vein);
  await untilArg(
    guest,
    ([x, y, want]) => window.__starfall?.rock(x, y) === want,
    "digging carries over in the new round",
    [...vein, worn] as const,
  );
  await untilArg(
    guest,
    (chunk) => {
      const saved = JSON.stringify(window.__starfall?.client?.sharedState?.tr ?? {});

      return saved.includes('"n":1') && saved.includes(`"${chunk}":`);
    },
    "the new round's wear is saved as its own",
    block.id,
    40_000,
  );
  step("a new round: new map, fresh ships, nothing carried over");

  const whole = [0, 0, MAP_PX, 60] as const;

  const standing = async () => {
    const all = await guest.evaluate(rockOver, whole);

    return all.filter((v) => v > 0).length;
  };

  const intact = await standing();

  const bait = await guest.evaluate(
    ([x, y]) => window.__starfall?.spawnEnemy("drone", x + 500, y) ?? null,
    [h.x, h.y] as const,
  );

  await untilArg(
    late,
    (id) => window.__starfall?.scene.world.enemies.some((e) => e.id === id),
    "bait on the tampered client",
    bait,
  );

  await late.evaluate(
    ([id, size]) => {
      const client = window.__starfall?.client;
      const t = (client?.serverNow() ?? 0) - 5000;

      for (let y = 200; y < size; y += 400) {
        const c: number[] = [];

        for (let x = 200; x < size; x += 400) {
          if ((window.__starfall?.rock(x, y) ?? 0) > 0) {
            c.push(x, y, 460, 62, x, y, 460, 62);
          }
        }

        client?.sendEvent("cut", { c, n: 1, t });
      }

      window.__starfall?.scene.netSendEvent("intents", { h: [["e", id, 1e6]] });
    },
    [bait, MAP_PX] as const,
  );
  await untilArg(
    guest,
    (id) => window.__starfall?.scene.world.enemies.some((e) => e.id === id) !== true,
    "the tampered client's messages arrived",
    bait,
  );
  const left = (await standing()) / intact;
  assert.ok(left < 1 && left > 0.8, `one tampered client left ${left} of the rock standing`);
  step("one tampered client cannot wipe the map");

  const lode = await late.evaluate(solidChunk);
  assert.ok(lode, "no solid chunk left to dig loudly in");

  const loudDig = await late.evaluate(({ x, y }) => {
    let n = 0;
    window.__starfall?.setNoise(0.999);

    return Number(
      setInterval(() => {
        n += 1;
        window.__starfall?.setShield(100);
        window.__starfall?.cut(x + 60 + ((n * 67) % 200), y + 60 + ((n * 41) % 200), 60, 6);
      }, 60),
    );
  }, lode);

  const calls = ["sw", lateId] as const;
  await untilArg(guest, namedIn, "the host hears the loud guest and calls a swarm", calls);
  const heard = await untilArg(late, namedIn, "the guest is told where from", calls);
  await untilArg(late, namedIn, "the loud guest is on everyone's map", ["ld", lateId] as const);
  await until(
    late,
    () => (window.__starfall?.scene.world.enemies.length ?? 0) >= 4,
    "the swarm reaches the guest",
  );
  await until(
    late,
    () => (window.__starfall?.noise() ?? 1) < 1,
    "the noise drops once the swarm is in",
  );
  assert.equal(await late.evaluate(namedIn, calls), heard, "one full meter calls one swarm");
  await late.evaluate((timer) => {
    clearInterval(timer);
  }, loudDig);
  step("a guest's loud digging calls one swarm, and shows on maps");

  await guest.context().close();
  await late.context().close();
  await rivalsOnline(browser, vite.url);

  assert.deepEqual(errors, [], "console errors");
  console.log("PASS no console errors on any client");
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser.close();
  vite.stop?.();
  process.exit(process.exitCode ?? 0);
}

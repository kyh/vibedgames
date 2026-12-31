import assert from "node:assert/strict";
import path from "node:path";
import { setTimeout as wait } from "node:timers/promises";

import { flagValue, poll, SKIP_DRAWING, startVite } from "@repo/smoke";
import { chromium } from "playwright-core";
import type { Browser, Page } from "playwright-core";

import { MAX_PLAYERS } from "../src/data/config.ts";

interface Client {
  context: Awaited<ReturnType<Browser["newContext"]>>;
  name: string;
  page: Page;
}

const gameDir = path.resolve(import.meta.dirname, "..");
const urlArg = flagValue("--url");
const PORT = 5313;
const room = `tc${process.pid.toString(36)}${Date.now().toString(36).slice(-4)}`;
const errors: string[] = [];

const openClient = async (
  browser: Browser,
  base: string,
  name: string,
  prepare?: (page: Page) => Promise<void>,
) => {
  const context = await browser.newContext({ viewport: { height: 360, width: 640 } });
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(`${name}: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") {
      errors.push(`${name}: ${m.text()}`);
    }
  });
  await page.addInitScript(SKIP_DRAWING);
  await prepare?.(page);
  await page.goto(`${base}/?online=1&room=${room}&name=${name}`);

  return { context, name, page } satisfies Client;
};

const diag = async (page: Page) => {
  const read = await page.evaluate(() => structuredClone(window.__GAME_DIAGNOSTICS__) ?? null);

  if (read === null) {
    throw new Error("window.__GAME_DIAGNOSTICS__ is missing");
  }

  return read;
};

const onlineOf = async (page: Page) => {
  const { online } = await diag(page);

  if (online === null) {
    throw new Error("not online");
  }

  return online;
};

const until = async <T,>(read: () => Promise<T>, label: string, timeout = 20_000) => {
  const value = await poll(read, Boolean, { intervalMs: 100, timeoutMs: timeout });

  if (value === null) {
    throw new Error(`timeout: ${label}`);
  }

  return value;
};

const joined = async (client: Client) =>
  await until(
    async () =>
      await client.page.evaluate(() => {
        const d = window.__GAME_DIAGNOSTICS__;

        return d?.online?.connection === "connected" && d.player !== undefined
          ? d.online.playerId
          : null;
      }),
    `${client.name} joined`,
    45_000,
  );

const unitOf = async (page: Page, id: string) =>
  await page.evaluate((unitId) => {
    const u = window.__ba?.world.units.get(`h-${unitId}`);

    return u ? { alive: u.alive, hp: u.hp, x: u.x, y: u.y } : null;
  }, id);

const hasUnit = async (page: Page, id: string) =>
  await page.evaluate((unitId) => window.__ba?.world.units.has(`h-${unitId}`) === true, id);

const key = async (page: Page, type: string, code: string, keyName = code) =>
  await page.evaluate(
    (ev) =>
      window.dispatchEvent(
        new KeyboardEvent(ev.type, { bubbles: true, code: ev.code, key: ev.key }),
      ),
    { code, key: keyName, type },
  );

const gameTime = async (page: Page) => await page.evaluate(() => window.__ba?.world.gameTime ?? 0);

const clockAdvances = async (page: Page, label: string) => {
  const t0 = await gameTime(page);
  await until(async () => (await gameTime(page)) - t0 > 0.5, label);
};

const isPaused = async (page: Page) =>
  await page.evaluate(() => window.__ba?.controlsPaused ?? false);

const endMatch = async (page: Page) => {
  await page.evaluate(() => {
    const scene = window.__ba;

    if (scene === undefined) {
      return;
    }

    const w = scene.world;
    w.phase = "ended";
    w.winner = w.units.get(scene.localId)?.team ?? null;
  });
};

const rematchLabel = async (page: Page) =>
  await page.evaluate(() => {
    const b = document.querySelector<HTMLButtonElement>('#hud [data-act="again"]');

    return b ? { disabled: b.disabled, text: b.textContent } : null;
  });

const rematchReady = async (page: Page) =>
  await page.evaluate(() => {
    const again = document.querySelector('#hud [data-act="again"]');

    return again?.textContent === "START REMATCH" && again.closest(".fresh") === null;
  });

const movesOnKey = async (page: Page, id: string, sim = page, letter: "S" | "W" = "W") => {
  const code = `Key${letter}`;
  const keyName = letter.toLowerCase();
  const before = await unitOf(sim, id);
  assert.ok(before, "unit present");
  await key(page, "keydown", code, keyName);

  try {
    await until(async () => {
      const at = await unitOf(sim, id);

      return at !== null && Math.hypot(at.x - before.x, at.y - before.y) > 0.5;
    }, `moved on ${code}`);
  } finally {
    await key(page, "keyup", code, keyName);
  }
};

const dropTransport = async (page: Page) => {
  await page.evaluate(() => {
    window.__ba?.net?.dropConnection(4000);
  });
};

const restoreTransport = async (page: Page) => {
  await page.evaluate(() => {
    window.__ba?.net?.redial();
  });
};

const showsStatus = async (page: Page, text: string, label: string) =>
  await until(
    async () =>
      await page.evaluate((expected) => window.__ba?.statusEl.textContent === expected, text),
    label,
    45_000,
  );

const matchGeneration = async (page: Page) => {
  const online = await onlineOf(page);

  return online.matchGeneration;
};

const rematchStarted = async (page: Page, previous: number | null) =>
  await page.evaluate(
    (gen) =>
      window.__ba?.world.phase === "playing" &&
      window.__GAME_DIAGNOSTICS__?.online?.matchGeneration === (gen ?? 0) + 1,
    previous,
  );

const run = async (base: string) => {
  const browser = await chromium.launch({
    args: [
      process.platform === "darwin" ? "--use-angle=metal" : "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
      "--ignore-gpu-blocklist",
      "--mute-audio",
      "--disable-background-timer-throttling",
      "--disable-backgrounding-occluded-windows",
      "--disable-renderer-backgrounding",
    ],
    ...(process.env.SMOKE_BROWSER === undefined || process.env.SMOKE_BROWSER === ""
      ? { channel: "chrome" }
      : { executablePath: process.env.SMOKE_BROWSER }),
    headless: true,
  });

  const results: string[] = [];

  const step = async (label: string, body: () => Promise<void>) => {
    const started = Date.now();
    await body();
    results.push(`${label}: pass (${((Date.now() - started) / 1000).toFixed(1)}s)`);
  };

  try {
    const host = await openClient(browser, base, "Host");
    const hostId = await joined(host);
    const guest = await openClient(browser, base, "Guest");
    const guestId = await joined(guest);
    await step("join", async () => {
      const online = await onlineOf(host.page);
      assert.equal(online.authority, true, "first player hosts");
    });
    await step("both see each other", async () => {
      await until(async () => await hasUnit(host.page, guestId), "host sees guest");
      await until(async () => await hasUnit(guest.page, hostId), "guest sees host");
      assert.ok(await unitOf(host.page, guestId));
      assert.ok(await unitOf(guest.page, hostId));
    });
    await step("guest input crosses the wire", async () => {
      const jumped = async (page: Page) =>
        await page.evaluate(
          (id) => (window.__ba?.world.units.get(`h-${id}`)?.jumpUntil ?? 0) > 0,
          guestId,
        );

      await wait(1500);
      await movesOnKey(guest.page, guestId, host.page);
      await key(guest.page, "keydown", "Space", " ");
      await key(guest.page, "keyup", "Space", " ");
      await until(async () => await jumped(host.page), "guest jump reached host");
      await until(async () => await jumped(guest.page), "jump echoed to guest");
    });
    await step("host pause does not freeze the guest", async () => {
      await key(host.page, "keydown", "Escape", "Escape");
      await until(async () => await isPaused(host.page), "host paused");
      await clockAdvances(guest.page, "guest clock advances while host pauses");
      assert.equal(await isPaused(host.page), true, "host still paused");
      await key(host.page, "keydown", "Escape", "Escape");
      await until(async () => !(await isPaused(host.page)), "host resumed");
      assert.equal(await isPaused(host.page), false);
    });
    await step("a guest's own drop reads Reconnecting…, then it plays on", async () => {
      await dropTransport(guest.page);
      await showsStatus(guest.page, "Reconnecting…", "guest shows its own drop");
      await until(
        async () =>
          await host.page.evaluate(
            (id) => window.__ba?.net?.players[id]?.connected === false,
            guestId,
          ),
        "host holds the guest's seat",
      );
      await restoreTransport(guest.page);
      await until(
        async () =>
          await guest.page.evaluate(
            () => window.__GAME_DIAGNOSTICS__?.online?.connection === "connected",
          ),
        "guest back in the room",
      );
      await showsStatus(guest.page, "", "guest back in the match");
      await movesOnKey(guest.page, guestId, host.page, "S");
    });
    await step("a host's own drop: the guest waits, the host keeps the role", async () => {
      await dropTransport(host.page);
      await showsStatus(host.page, "Reconnecting…", "host shows its own drop");
      await showsStatus(guest.page, "Host reconnecting…", "guest waits for the host");
      await restoreTransport(host.page);
      await until(
        async () =>
          await host.page.evaluate((id) => {
            const d = window.__GAME_DIAGNOSTICS__?.online;

            return d?.authority === true && d.hostId === id && d.takeover === "own";
          }, hostId),
        "host carries the match on from its own world",
      );
      await showsStatus(guest.page, "", "guest plays on");
      await movesOnKey(guest.page, guestId, host.page);
    });
    await step("rematch from the host", async () => {
      await endMatch(host.page);
      await until(
        async () => await guest.page.evaluate(() => window.__ba?.world.phase === "ended"),
        "guest sees the result",
      );
      assert.deepEqual(await rematchLabel(guest.page), {
        disabled: true,
        text: "WAITING FOR HOST",
      });
      await until(async () => await rematchReady(host.page), "host may rematch", 60_000);
      const gen = await matchGeneration(guest.page);
      await host.page.click('#hud [data-act="again"]');
      await until(async () => await rematchStarted(guest.page, gen), "guest joins the rematch");
      assert.ok(await unitOf(guest.page, guestId), "guest keeps a seat");
    });
    await step("host leaves, guest is promoted and plays on", async () => {
      await host.context.close();
      await until(
        async () =>
          await guest.page.evaluate((id) => {
            const online = window.__GAME_DIAGNOSTICS__?.online;

            return online?.hostId === id && online.authority;
          }, guestId),
        "guest promoted within seconds",
        10_000,
      );
      await until(
        async () => !(await hasUnit(guest.page, hostId)),
        "departed host removed",
        10_000,
      );
      await clockAdvances(guest.page, "promoted guest simulates");
      await movesOnKey(guest.page, guestId);
    });
    await step("rematch from the promoted guest", async () => {
      const gen = await matchGeneration(guest.page);
      await endMatch(guest.page);
      await until(async () => await rematchReady(guest.page), "promoted guest may rematch", 60_000);
      await guest.page.click('#hud [data-act="again"]');
      await until(async () => await rematchStarted(guest.page, gen), "rematch started");
    });
    await step("late join into the running match", async () => {
      await wait(2000);
      const late = await openClient(browser, base, "Late");
      const lateId = await joined(late);
      await until(async () => await hasUnit(late.page, guestId), "late sees the host");
      await until(async () => await hasUnit(guest.page, lateId), "host sees late");
      assert.ok((await gameTime(late.page)) > 1, "late joiner lands in a live clock");
      await late.context.close();
    });
    await step("no room admits: Connecting…, then a match vs bots, offline", async () => {
      const lone = await openClient(browser, base, "Lone", async (page) => {
        await page.routeWebSocket(/\/parties\//u, async (ws) => {
          await ws.close({ code: 1011 });
        });
      });

      await showsStatus(lone.page, "Connecting…", "no room yet");
      await until(
        async () =>
          await lone.page.evaluate(() => {
            const d = window.__GAME_DIAGNOSTICS__;

            return (
              d?.online?.connection === "offline" && d.online.authority && d.player !== undefined
            );
          }),
        "hosts its own room of one",
        60_000,
      );
      await until(
        async () =>
          await lone.page.evaluate(
            () =>
              document.querySelector("#ba-toasts")?.textContent.includes("SERVER UNREACHABLE") ===
              true,
          ),
        "says why",
      );

      const heroes = await lone.page.evaluate(
        () =>
          [...(window.__ba?.world.units.values() ?? [])].filter((u) => u.kind === "hero").length,
      );

      assert.equal(heroes, MAX_PLAYERS, "bots fill the arena");
      await movesOnKey(lone.page, "solo");
      await key(lone.page, "keydown", "Escape", "Escape");
      await until(async () => await isPaused(lone.page), "paused");
      const t0 = await gameTime(lone.page);
      await wait(1000);
      assert.equal(await gameTime(lone.page), t0, "frozen while paused");
      await key(lone.page, "keydown", "Escape", "Escape");
      await until(async () => !(await isPaused(lone.page)), "resumed");
      await lone.context.close();
    });
  } finally {
    console.log(results.join("\n"));
    await browser.close();
  }

  if (errors.length > 0) {
    throw new Error(`console errors:\n${errors.join("\n")}`);
  }
};

const vite = urlArg === null ? await startVite({ gameDir, port: PORT }) : null;

try {
  await run(urlArg ?? `http://localhost:${PORT}`);
  console.log("two-client: ok");
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  vite?.kill();
  process.exit(process.exitCode ?? 0);
}

import assert from "node:assert/strict";
import path from "node:path";

import { flagValue, poll, reachable, SKIP_DRAWING, startVite } from "@repo/smoke";
import type { Diagnostics } from "@vibedgames/playtest";
import { chromium } from "playwright-core";
import type { Browser, Page } from "playwright-core";

import type { RiftDiagnostics } from "../src/rift/playtest.ts";

const gameDir = path.resolve(import.meta.dirname, "..");
const partyHost = "http://localhost:8787";
const port = 5300 + (process.pid % 600);
const url = flagValue("--url");
const errors: string[] = [];

const open = async (browser: Browser, name: string, fighter: string) => {
  const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
  page.on("pageerror", (error) => errors.push(`${name}: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") {
      errors.push(`${name}: ${message.text()}`);
    }
  });
  await page.addInitScript(SKIP_DRAWING);
  await page.goto(url ?? `http://localhost:${port}`, { waitUntil: "domcontentloaded" });
  await page.locator("#rift-loader").waitFor({ state: "detached", timeout: 90_000 });

  if (await page.locator("#pressany").isVisible()) {
    await page.locator("#pressany").click();
  }

  await page.locator("#duel").click();
  await page.locator(`#duel-picks [data-fighter="${fighter}"]`).click();

  return page;
};

const isRift = (game: Diagnostics | undefined): game is RiftDiagnostics =>
  game !== undefined &&
  "mode" in game &&
  "side" in game &&
  "stage" in game &&
  "fighter" in game &&
  "countdown" in game;

const snapshot = async (page: Page) => {
  const game = await page.evaluate(() => window.__GAME_DIAGNOSTICS__);
  assert.ok(isRift(game), "Missing Rift diagnostics");

  return game;
};

const seated = async (page: Page, side: number, fighter: string) => {
  const game = await poll(
    async () => await snapshot(page),
    (d) => d.mode === "online" && Boolean(d.net?.self) && d.countdown <= 0 && d.frame > 0,
    { timeoutMs: 90_000 },
  );

  if (!game?.net?.self) {
    throw new Error(
      `Could not seat ${fighter}: ${await page.locator("#duel-status").textContent()}`,
    );
  }

  assert.equal(game.side, side);
  assert.equal(game.fighter, fighter);
  assert.equal(game.stage, 3);

  return { id: game.net.id, x: game.net.self.x };
};

const move = async (
  player: Page,
  rival: Page,
  start: { id: string; x: number },
  key: "a" | "d",
) => {
  const direction = key === "d" ? 1 : -1;
  await player.keyboard.down(key);

  try {
    const seen = await poll(
      async () => {
        const [local, remote] = await Promise.all([snapshot(player), snapshot(rival)]);
        const self = local.net?.self;
        const drawn = remote.net?.drawn[start.id];

        return (
          self && drawn && (self.x - start.x) * direction > 3 && (drawn.x - start.x) * direction > 3
        );
      },
      Boolean,
      { timeoutMs: 15_000 },
    );

    assert.equal(seen, true, `both fighters should see ${start.id} move with ${key}`);
  } finally {
    await player.keyboard.up(key);
  }
};

const play = async (browser: Browser) => {
  const host = await open(browser, "host", "bolt");
  await host.locator("#duel-map").selectOption("3");
  await host.locator("#duel-create").click();
  await host.locator("#duel-pin").waitFor();
  const code = (await host.locator("#duel-pin").textContent()) ?? "";
  assert.match(code, /^[A-Z0-9]{6}$/u);

  const guest = await open(browser, "guest", "kira");
  await guest.locator("#duel-code").fill(code);
  await guest.locator("#duel-join").click();
  const [left, right] = await Promise.all([seated(host, 0, "bolt"), seated(guest, 1, "kira")]);
  assert.notEqual(left.id, right.id);
  console.log("Both players joined the host's stage with their chosen fighters.");

  await move(host, guest, left, "d");
  await move(guest, host, right, "a");
  console.log("Each player saw the other's keyboard input move the right fighter.");

  await guest.keyboard.press("Escape");
  await guest.locator("#quit").click();
  await host.locator("#duel-room[open]").waitFor();
  assert.match((await host.locator("#duel-status").textContent()) ?? "", /disconnected/iu);
  await guest.locator("#duel").waitFor();
  console.log("Quitting returned the guest to the menu and the host to matchmaking.");
};

assert.ok(await reachable(partyHost), "Start the local server with pnpm dev:party");

const vite = url === null ? await startVite({ gameDir, partyHost, port }) : null;

try {
  const browser = await chromium.launch({
    args: [
      "--disable-background-timer-throttling",
      "--disable-backgrounding-occluded-windows",
      "--disable-renderer-backgrounding",
      "--enable-unsafe-swiftshader",
    ],
    executablePath: process.env.CHROMIUM_PATH ?? process.env.CHROME_PATH,
  });

  try {
    await play(browser);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
} finally {
  vite?.kill();
}

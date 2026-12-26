import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--disable-dev-shm-usage"],
});
const open = async (url) => {
  const page = await browser.newPage({
    viewport: { width: 850, height: 500 },
    deviceScaleFactor: 0.5,
  });
  page.setDefaultTimeout(180000);
  page.on("pageerror", (e) => console.log("ERROR", e.message));
  await page.goto(url);
  return page;
};
const host = await open("http://localhost:5198/");
await host.click("#online");
await host.waitForSelector("#copy");
const guest = await open(host.url());
await host.waitForFunction(() =>
  document.querySelector("#status")?.textContent.startsWith("2 / 8"),
);
await host.click("#start");
await guest.waitForFunction(() => window.__GAME_DIAGNOSTICS__.playing);
const current = (await host.evaluate(() => window.__GAME_DIAGNOSTICS__.host)) ? host : guest;
// Exercise the final hit, results UI and live reset without replaying a whole tournament.
await current.evaluate(() => {
  const s = window.__GAME_DIAGNOSTICS__.state;
  s.score[0] = 2;
  s.p.slice(1).forEach((a) => (a.h = 0));
  s.phase = "fight";
});
await Promise.all(
  [host, guest].map((page) => page.waitForFunction(() => window.__GAME_DIAGNOSTICS__.complete)),
);
console.log("Both rendered clients reached results");
await current.click("#again");
for (const p of [host, guest]) {
  await p.waitForFunction(() => window.__GAME_DIAGNOSTICS__.state.score.every((n) => n === 0));
  assert.equal(await p.evaluate(() => window.__GAME_DIAGNOSTICS__.state.round), 1);
}
console.log("Both rendered clients enter round one");
await browser.close();

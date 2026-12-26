import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const errors = [];
let b = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--disable-dev-shm-usage"],
});
let url = process.env.TEST_URL ?? "http://localhost:5198/";
async function open(url) {
  let p = await b.newPage({
    viewport: { width: 840, height: 500 },
    deviceScaleFactor: process.argv[2] === "net" ? 0.25 : 1,
  });
  p.setDefaultTimeout(180000);
  if (process.argv[2] === "net") {
    // Software rasterization of 8 concurrent canvases. Limit presentation only.
    await p.addInitScript(() => {
      const frame = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (fn) =>
        fn.name === "frame" ? setTimeout(() => frame(fn), 2500) : frame(fn);
    });
  }
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  p.on("console", (m) => {
    if (["warning", "error"].includes(m.type())) console.log(m.text().slice(0, 140));
  });
  if (["relay", "migration", "handoff"].includes(process.argv[2]))
    await p.route("**/src/view.js*", (r) =>
      r.fulfill({
        contentType: "application/javascript",
        body: "export function draw(s,i){return Math.atan2(s.p[i].fx,-s.p[i].fz)} export function reset(){}",
      }),
    );
  if (process.env.PORTABLE)
    await p.route("**/*", (r) =>
      r.request().isNavigationRequest()
        ? r.fulfill({ path: process.env.PORTABLE, contentType: "text/html" })
        : r.abort(),
    );
  await p.goto(url);
  return p;
}
let p = await open(url);
const status = (p) =>
  p.evaluate(() => {
    let { state: s, me, status, playing } = window.__GAME_DIAGNOSTICS__;
    return [status, playing, me, s.t, s.phase, s.p.map((p) => p.h), s.score];
  });
if (process.argv[2] === "migration") {
  await p.click("#online");
  await p.waitForSelector("#copy");
  const q = await open(p.url()),
    r = await open(p.url());
  await p.waitForFunction(() => document.querySelector("#status")?.textContent.startsWith("3 / 8"));
  await p.click("#start");
  await q.waitForFunction(() => window.__GAME_DIAGNOSTICS__.state.t > 3);
  const before = await status(q);
  const seat = (await status(r))[2];
  const room = p.url();
  await r.close();
  const newcomer = await open(room);
  await newcomer.waitForFunction(() => window.__GAME_DIAGNOSTICS__.playing);
  const assigned = (await status(newcomer))[2];
  console.log("Dropped seat", seat, "new seat", assigned);
  assert.notEqual(seat, assigned);
  const t = (await status(q))[3];
  await p.close();
  await q.waitForFunction((t) => window.__GAME_DIAGNOSTICS__.state.t > t + 3, t, {
    timeout: 45000,
  });
  const after = await status(q);
  console.log("Host left. Continuing", before, after);
  assert.equal(before[2], after[2]);
  assert.ok(after[3] > t);
} else if (process.argv[2]) {
  await p.click("#online");
  await p.waitForSelector("#copy");
  const pages = [p, ...(await Promise.all(Array.from({ length: 7 }, () => open(p.url()))))];
  for (const page of pages) page.setDefaultTimeout(360000);
  await p.waitForFunction(() => document.querySelector("#status")?.textContent.startsWith("8 / 8"));
  await p.click("#start");
  const slots = await Promise.all(
    pages.map(async (page) => {
      await page.waitForFunction(() => window.__GAME_DIAGNOSTICS__.playing);
      return (await status(page))[2];
    }),
  );
  assert.deepEqual(slots.slice().sort(), [0, 1, 2, 3, 4, 5, 6, 7]);
  console.log("Live seats", slots);
  // All seven guests walk backward into lava. Only the host stays on the platform.
  await Promise.all(pages.slice(1).map((page) => page.keyboard.down("s")));
  for (let i = 1; i <= 3; i++) {
    await Promise.all(
      pages.map(async (page, index) => {
        await page.waitForFunction((i) => {
          let s = window.__GAME_DIAGNOSTICS__.state;
          return s.score[0] === i && s.phase === (i === 3 ? "end" : "pick");
        }, i);
        const st = await status(page);
        console.log(index, st[4], st[6].join("-"));
        if (i < 3) await page.evaluate(() => document.querySelector("#pick0")?.click());
      }),
    );
  }
  if (process.argv[2] === "handoff") {
    const flags = await Promise.all(
      pages.map((q) => q.evaluate(() => window.__GAME_DIAGNOSTICS__.host)),
    );
    const [former] = pages.splice(flags.indexOf(true), 1);
    await former.close();
    console.log("Host left after round three");
  }
  let current;
  for (let attempt = 0; attempt < 100 && !current; attempt++) {
    const flags = await Promise.all(
      pages.map((q) =>
        q.evaluate(
          () => window.__GAME_DIAGNOSTICS__.host && Boolean(document.querySelector("#again")),
        ),
      ),
    );
    current = pages[flags.indexOf(true)];
    if (!current) await pages[0].waitForTimeout(200);
  }
  assert.ok(current, "No current host with a rematch control");
  console.log("Rematch controlled by seat", (await status(current))[2]);
  await current.click("#again");
  await Promise.all(
    pages.map(async (page) => {
      await page.waitForFunction(() => window.__GAME_DIAGNOSTICS__.state.score.every((n) => !n));
      assert.deepEqual((await status(page))[6], Array(8).fill(0));
    }),
  );
  console.log(pages.length, "clients reset for rematch");
} else {
  await p.screenshot({ path: "/tmp/title.png" });
  await p.click("#solo");
  await p.waitForTimeout(1600);
  await p.screenshot({ path: "/tmp/arena.png" });
  await p.keyboard.down("f");
  await p.keyboard.down("e");
  await p.waitForFunction(() => window.__GAME_DIAGNOSTICS__.state.t > 3.9);
  await p.screenshot({ path: "/tmp/fight.png" });
  console.log(await status(p));
}
await b.close();

assert.deepEqual(errors, []);

import assert from "node:assert/strict";
import type { Browser, Page } from "playwright-core";
import { baseURL, run } from "./browser.mts";

const mode = process.argv[2] ?? "";
const portable = process.env.PORTABLE ?? "";

const openPage = async (browser: Browser, url: string, hero = 0) => {
  const reduced = ["relay", "migration", "handoff", "net"].includes(mode);

  const page = await browser.newPage({
    viewport: { width: 840, height: 500 },
    deviceScaleFactor: reduced ? 0.2 : 1,
  });

  page.setDefaultTimeout(180_000);

  if (reduced) {
    await page.addInitScript(() => {
      const frame = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (fn) =>
        fn.name === "frame"
          ? window.setTimeout(() => {
              frame(fn);
            }, 2500)
          : frame(fn);
    });
  }

  page.on("console", (message) => {
    if (["warning", "error"].includes(message.type())) {
      console.log(message.text().slice(0, 140));
    }
  });

  if (portable) {
    await page.route("**/*", async (route) => {
      if (!route.request().isNavigationRequest()) {
        await route.abort();

        return;
      }

      await route.fulfill({ path: portable, contentType: "text/html" });
    });
  }

  await page.goto(url);

  if (new URL(url).searchParams.has("room")) {
    await page.locator("#heroes button").nth(hero).click();
    await page.click("#confirm");
  }

  return page;
};

const snapshot = async (page: Page) =>
  await page.evaluate(() => {
    const { state, me, status, playing } = window.__GAME_DIAGNOSTICS__;

    return {
      status,
      playing,
      me,
      time: state.t,
      phase: state.phase,
      hp: state.p.map((fighter) => fighter.h),
      score: state.score,
    };
  });

const migration = async (browser: Browser, host: Page) => {
  const room = host.url();
  const spectator = await openPage(browser, room);
  const departing = await openPage(browser, room);
  await host.waitForFunction(() =>
    document.querySelector("#status")?.textContent.startsWith("3 / 8"),
  );
  await host.click("#start");
  await spectator.waitForFunction(() => window.__GAME_DIAGNOSTICS__.state.t > 3);
  const before = await snapshot(spectator);
  const { me: seat } = await snapshot(departing);
  await departing.close();
  const newcomer = await openPage(browser, room);
  await newcomer.waitForFunction(() => window.__GAME_DIAGNOSTICS__.playing);
  const { me: assigned } = await snapshot(newcomer);
  console.log("Dropped seat", seat, "new seat", assigned);
  assert.notEqual(seat, assigned);
  const { time } = await snapshot(spectator);
  await host.close();
  await spectator.waitForFunction(
    (previous) => window.__GAME_DIAGNOSTICS__.state.t > previous + 3,
    time,
    { timeout: 45_000 },
  );
  const after = await snapshot(spectator);
  console.log("Host left. Continuing", before, after);
  assert.equal(before.me, after.me);
  assert.ok(after.time > time);
};

const awaitRound = async (pages: Page[], round: number) => {
  await Promise.all(
    pages.map(async (page, index) => {
      await page.waitForFunction((expected) => {
        const s = window.__GAME_DIAGNOSTICS__.state;

        return s.score[0] === expected && s.phase === (expected === 3 ? "end" : "pick");
      }, round);
      const { phase, score } = await snapshot(page);
      console.log(index, phase, score.join("-"));

      if (round < 3) {
        await page.evaluate(() => {
          document.querySelector<HTMLButtonElement>("#pick0")?.click();
        });
      }
    }),
  );
};

const rematchHost = async (pages: Page[]) =>
  await Promise.any(
    pages.map(async (page) => {
      await page.waitForFunction(
        () =>
          window.__GAME_DIAGNOSTICS__.host === true && document.querySelector("#again") !== null,
        undefined,
        { timeout: 45_000 },
      );

      return page;
    }),
  );

const tournament = async (browser: Browser, host: Page) => {
  const guests = await Promise.all(
    Array.from({ length: 7 }, async (_, i) => await openPage(browser, host.url(), (i + 1) % 6)),
  );

  const pages = [host, ...guests];

  for (const page of pages) {
    page.setDefaultTimeout(360_000);
  }

  await host.waitForFunction(() =>
    document.querySelector("#status")?.textContent.startsWith("8 / 8"),
  );
  await host.click("#start");

  const slots = await Promise.all(
    pages.map(async (page, index) => {
      await page.waitForFunction(() => window.__GAME_DIAGNOSTICS__.playing);
      const kit = await page.evaluate(() => window.__GAME_DIAGNOSTICS__.player?.kit);
      assert.equal(kit, index % 6);

      const { me } = await snapshot(page);

      return me;
    }),
  );

  assert.deepEqual(
    slots.toSorted((a, b) => a - b),
    [0, 1, 2, 3, 4, 5, 6, 7],
  );
  console.log("Live seats", slots);
  const [guest] = guests;
  assert.ok(guest);
  const seat = await guest.evaluate(() => window.__GAME_DIAGNOSTICS__.me);
  await guest.waitForFunction(() => window.__GAME_DIAGNOSTICS__.state.phase === "fight");
  await guest.keyboard.press("Space");
  await host.waitForFunction(
    (index) =>
      window.__GAME_DIAGNOSTICS__.state.events.some((e) => e.i === index && e.k === "jump"),
    seat,
    { timeout: 30_000 },
  );
  console.log("Host confirmed jump from seat", seat);

  await Promise.all(
    guests.map(async (page) => {
      await page.keyboard.down("s");
    }),
  );
  await awaitRound(pages, 1);
  await awaitRound(pages, 2);
  await awaitRound(pages, 3);

  if (mode === "handoff") {
    const former = await rematchHost(pages);
    pages.splice(pages.indexOf(former), 1);
    await former.close();
    console.log("Host left after round three");
  }

  const current = await rematchHost(pages);
  const { me } = await snapshot(current);
  console.log("Rematch controlled by seat", me);
  await current.click("#again");
  await Promise.all(
    pages.map(async (page) => {
      await page.waitForFunction(() =>
        window.__GAME_DIAGNOSTICS__.state.score.every((n) => n === 0),
      );
      const { score } = await snapshot(page);
      assert.deepEqual(
        score,
        Array.from({ length: 8 }, () => 0),
      );
    }),
  );
  console.log(pages.length, "clients reset for rematch");
};

const checkArtwork = async (page: Page, selector: string) => {
  const loaded = await page
    .locator(selector)
    .first()
    .evaluate(async (node) => {
      const background = getComputedStyle(node).backgroundImage;

      if (!background.startsWith('url("')) {
        return false;
      }

      const picture = new Image();
      picture.src = background.slice(5, -2);
      await picture.decode();

      return picture.naturalWidth > 0;
    });

  assert.ok(loaded, selector);
};

const checkUpgrades = async (page: Page) => {
  await page.evaluate(() => {
    const { state, me } = window.__GAME_DIAGNOSTICS__;

    for (const [i, fighter] of state.p.entries()) {
      fighter.h = i === me ? 100 : 0;
    }
  });
  await page.waitForSelector("#pick1");
  assert.equal(await page.textContent("#pick1 b"), "Crescent");
  assert.equal(await page.textContent("#pick2 b"), "Bladefall");
  assert.equal(await page.textContent("#pick3 b"), "Mirror Guard");
  await page.keyboard.press("4");
  await page.waitForFunction(() => window.__GAME_DIAGNOSTICS__.state.round === 2);
  assert.deepEqual(await page.evaluate(() => window.__GAME_DIAGNOSTICS__.player?.up), [3]);
  await page.waitForFunction(
    () => document.querySelector("#spells button:nth-child(5) em")?.textContent === "+1",
  );
};

const practice = async (page: Page) => {
  await checkArtwork(page, "main");
  await page.screenshot({ path: "/tmp/title.png" });
  await page.click("#solo");
  await checkArtwork(page, ".splash div");
  await page.click("#modelView");
  await page.waitForSelector("#studio #world");
  await page.click("#dodgeModel");
  await page.click("#comboModel");
  await page.waitForSelector('#comboModel[aria-pressed="true"]');
  await page.waitForSelector('#comboModel[aria-pressed="false"]');
  await page.click("#runModel");
  await page.click("#fireModel");
  await page.click("#jumpModel");
  await page.click("#runModel");
  await page.click("#strikeModel");
  await page.click("#zoomModel");
  assert.equal(await page.getAttribute("#zoomModel", "aria-pressed"), "true");
  await page.keyboard.press("Escape");
  await page.waitForSelector("body > #world");
  assert.ok(await page.isVisible("#heroes"));
  await checkArtwork(page, "#choices i");
  const cards = page.locator("#choices button");
  const roster = page.locator("#heroes button");
  const labels = page.locator("#choices kbd");
  assert.equal(await roster.count(), 6);

  const books = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLButtonElement>("#heroes button")].map((fighter) => {
      fighter.click();
      const names = [...document.querySelectorAll("#choices b")].map((n) => n.textContent);

      return {
        names,
        equipped: document.querySelectorAll('#choices [aria-pressed="true"]').length,
        ready: document.querySelector("#confirm:enabled") !== null,
      };
    }),
  );

  for (const book of books) {
    assert.equal(new Set(book.names).size, 6);
    assert.equal(book.equipped, 3);
    assert.ok(book.ready);
  }

  assert.equal(new Set(books.map((book) => book.names.toSorted().join(","))).size, 6);
  await roster.first().click();
  await page.keyboard.press("r");
  await cards.last().click();
  assert.deepEqual(await labels.allTextContents(), ["Q", "E", "+", "+", "+", "R"]);
  await cards.first().click();
  assert.ok(await page.isDisabled("#confirm"));
  await roster.nth(1).click();
  assert.ok(await page.isEnabled("#confirm"));
  await roster.first().click();
  assert.ok(await page.isDisabled("#confirm"));
  assert.deepEqual(await labels.allTextContents(), ["+", "E", "+", "+", "+", "R"]);
  await cards.nth(1).click();
  await page.locator("#bindings button").first().click();
  await cards.nth(1).click();
  await cards.first().click();
  assert.deepEqual(await labels.allTextContents(), ["E", "Q", "+", "+", "+", "R"]);
  await page.click("#confirm");
  await page.waitForFunction(() => window.__GAME_DIAGNOSTICS__.state.t > 1.6);
  await page.screenshot({ path: "/tmp/arena.png" });
  await page.keyboard.press("Escape");
  await page.click("#resume");
  assert.ok(await page.isHidden("#resume"));
  assert.deepEqual(await page.locator("#spells small").allTextContents(), [
    "Flare",
    "Dash",
    "Storm",
    "Nova",
    "Ward",
    "Jump",
  ]);
  await page.waitForFunction(() => window.__GAME_DIAGNOSTICS__.state.phase === "fight");
  await page.keyboard.press("r");
  await page.waitForFunction(() =>
    window.__GAME_DIAGNOSTICS__.state.events.some(
      (event) => event.i === 0 && event.spell === "ward",
    ),
  );
  assert.equal(await page.evaluate(() => window.__GAME_DIAGNOSTICS__.player?.air), 0);
  await page.keyboard.down("f");
  await page.keyboard.down("e");
  await page.waitForFunction(() => window.__GAME_DIAGNOSTICS__.state.t > 3.9);
  await page.waitForFunction(() =>
    window.__GAME_DIAGNOSTICS__.state.events.some((event) => event.i === 0 && event.k === "flare"),
  );
  await page.screenshot({ path: "/tmp/fight.png" });
  await page.keyboard.up("f");
  await page.keyboard.up("e");
  await page.keyboard.press("Tab");
  assert.ok(await page.isVisible("#radar"));
  await page.keyboard.press("Tab");
  assert.ok(await page.isHidden("#radar"));
  await checkUpgrades(page);
  console.log(await snapshot(page));
};

await run(async (browser) => {
  const page = await openPage(browser, baseURL);

  if (!mode) {
    await practice(page);

    return;
  }

  await page.click("#online");
  await page.click("#confirm");
  await page.waitForSelector("#copy");

  const exercise = mode === "migration" ? migration : tournament;
  await exercise(browser, page);
});

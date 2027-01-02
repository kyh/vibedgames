import assert from "node:assert/strict";
import type { Browser, Page } from "playwright-core";
import { heroes, spellsFor } from "../src/heroes.ts";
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
        await page.waitForFunction(
          () =>
            document.querySelector("#pick0") !== null ||
            window.__GAME_DIAGNOSTICS__.state.phase !== "pick",
        );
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
      const seated = await page.waitForFunction(() => {
        const { player } = window.__GAME_DIAGNOSTICS__;

        return player && { kit: player.kit };
      });

      assert.deepEqual(await seated.jsonValue(), { kit: index % 6 });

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

const inTurn = async <Item,>(items: readonly Item[], act: (item: Item) => Promise<void>) => {
  const queue = items.values();

  const advance = async () => {
    const { done, value } = queue.next();

    if (done !== true) {
      await act(value);
      await advance();
    }
  };

  await advance();
};

const names = (hero: number, from: number) =>
  spellsFor(hero)
    .slice(from)
    .map(({ name }) => name);

const checkSelection = async (page: Page) => {
  await page.click("#solo");
  await checkArtwork(page, ".splash div");
  await checkArtwork(page, "#heroes i");
  const roster = page.locator("#heroes button");
  const kit = page.locator("#kit li b");
  assert.equal(await roster.count(), heroes.length);

  await inTurn([...heroes.entries()], async ([i, { name }]) => {
    await roster.nth(i).click();
    assert.deepEqual(await kit.allTextContents(), names(i, 2));
    assert.equal(await page.textContent("#confirm"), `Fight as ${name}`);
  });

  await page.keyboard.press("ArrowRight");
  assert.deepEqual(await kit.allTextContents(), names(0, 2));
  await page.click("#cancel");
  assert.ok(await page.isVisible("#solo"));
  await page.click("#solo");
  await roster.first().click();
  await page.click("#confirm");
};

const lastOneStanding = async (page: Page, rounds: number) => {
  await page.evaluate((won) => {
    const { state, me } = window.__GAME_DIAGNOSTICS__;
    state.phase = "fight";
    state.score[me] = won;

    for (const [i, fighter] of state.p.entries()) {
      fighter.h = i === me ? 100 : 0;
    }
  }, rounds);
};

const holdFoes = async (page: Page) => {
  await page.evaluate(() => {
    const { state } = window.__GAME_DIAGNOSTICS__;
    state.time = 74;

    for (const [i, fighter] of state.p.entries()) {
      fighter.root = i === 1 ? 60 : 0;
      fighter.h = i < 2 ? 100 : 0;
    }
  });
};

const awaitEvent = async (page: Page, kind: string, spell: string) => {
  await page.waitForFunction(
    ([k, name]) => {
      const { state, me } = window.__GAME_DIAGNOSTICS__;

      return state.events.some((e) => e.i === me && e.k === k && e.spell === name);
    },
    [kind, spell],
  );
};

const countCasts = async (page: Page) =>
  await page.evaluate(() => {
    const { state, me } = window.__GAME_DIAGNOSTICS__;

    return state.events.filter((e) => e.i === me && e.k === "cast").length;
  });

const checkSpells = async (page: Page) => {
  const slots = page.locator("#spells button");

  assert.deepEqual(
    await slots.evaluateAll((nodes) => nodes.map((node) => node.getAttribute("aria-label"))),
    [...names(0, 0), "Jump"],
  );

  await inTurn(["Escape", "Digit2", "right"], async (away) => {
    await page.keyboard.press("2");
    await page.waitForSelector("#spells .armed");

    await (away === "right"
      ? page.mouse.click(420, 180, { button: "right" })
      : page.keyboard.press(away));

    await page.waitForFunction(() => document.querySelector("#spells .armed") === null);
  });

  assert.ok(await page.isHidden("aside"));
  assert.equal(await countCasts(page), 0);

  await inTurn([...spellsFor(0).slice(2).entries()], async ([i, { kind }]) => {
    await holdFoes(page);
    await page.keyboard.press(String(i + 1));
    await page.waitForSelector(`#spells button:nth-child(${i + 3}).armed`);
    await page.mouse.click(420, 180);
    await awaitEvent(page, "release", kind);
    console.log("Cast", kind);
    await page.waitForFunction(() => window.__GAME_DIAGNOSTICS__.player?.castSlot === -1);
  });

  await page.screenshot({ path: "/tmp/fight.png" });
  await page.keyboard.down("f");
  await awaitEvent(page, "fire", spellsFor(0)[0].kind);
  await page.keyboard.up("f");
};

const checkUpgrades = async (page: Page) => {
  await lastOneStanding(page, 0);
  await page.waitForFunction(() => {
    if (window.__GAME_DIAGNOSTICS__.state.phase !== "pick") {
      return false;
    }

    for (const code of ["Digit1", "Digit2", "Digit3", "Digit4"]) {
      window.dispatchEvent(new KeyboardEvent("keydown", { code }));
    }

    return true;
  });
  await page.waitForSelector("#pick4");
  const [attack, , ...spells] = names(0, 0);
  assert.deepEqual(await page.locator(".perk b").allTextContents(), [attack, ...spells]);
  await page.keyboard.press("4");
  await page.waitForFunction(() => window.__GAME_DIAGNOSTICS__.state.round === 2);
  assert.deepEqual(await page.evaluate(() => window.__GAME_DIAGNOSTICS__.player?.up), [4]);
  await page.waitForFunction(
    () => document.querySelector("#spells button:nth-child(6) em")?.textContent === "+1",
  );
};

const checkResults = async (page: Page) => {
  await lastOneStanding(page, 2);
  await page.waitForSelector("#again");
  assert.equal(await page.textContent("aside h2"), "Victory");
  assert.equal(await page.locator(".final li").count(), 8);
  await page.screenshot({ path: "/tmp/results.png" });
  await page.click("#again");
  await page.waitForFunction(() => {
    const { score, round } = window.__GAME_DIAGNOSTICS__.state;

    return round === 1 && score.every((n) => n === 0);
  });
  assert.ok(await page.isHidden("aside"));
  assert.deepEqual(await page.evaluate(() => window.__GAME_DIAGNOSTICS__.player?.up), []);
};

const practice = async (page: Page) => {
  await checkArtwork(page, "main");
  await page.screenshot({ path: "/tmp/title.png" });
  await checkSelection(page);
  await page.waitForFunction(() => window.__GAME_DIAGNOSTICS__.state.phase === "fight");
  await holdFoes(page);
  await page.screenshot({ path: "/tmp/arena.png" });
  await page.keyboard.press("Escape");
  await page.click("#resume");
  assert.ok(await page.isHidden("aside"));
  await checkSpells(page);
  await page.keyboard.press("Tab");
  assert.ok(await page.isVisible("#radar"));
  await page.keyboard.press("Tab");
  assert.ok(await page.isHidden("#radar"));
  await checkUpgrades(page);
  await checkResults(page);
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

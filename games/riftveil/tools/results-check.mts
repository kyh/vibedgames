import assert from "node:assert/strict";
import { baseURL, run } from "./browser.mts";

await run(async (browser) => {
  const openPage = async (url: string) => {
    const page = await browser.newPage({
      viewport: { width: 850, height: 500 },
      deviceScaleFactor: 0.5,
    });

    page.setDefaultTimeout(180_000);
    await page.goto(url);

    if (new URL(url).searchParams.has("room")) {
      await page.click("#next");
      await page.click("#confirm");
    }

    return page;
  };

  const host = await openPage(baseURL);
  await host.click("#online");
  await host.click("#next");
  await host.click("#confirm");
  await host.waitForSelector("#copy");
  const guest = await openPage(host.url());
  await host.waitForFunction(() =>
    document.querySelector("#status")?.textContent.startsWith("2 / 8"),
  );
  await host.click("#start");
  await guest.waitForFunction(() => window.__GAME_DIAGNOSTICS__.playing);

  const current = (await host.evaluate(() => window.__GAME_DIAGNOSTICS__.host === true))
    ? host
    : guest;

  await current.evaluate(() => {
    const s = window.__GAME_DIAGNOSTICS__.state;
    s.score[0] = 2;

    for (const fighter of s.p.slice(1)) {
      fighter.h = 0;
    }

    s.phase = "fight";
  });
  await Promise.all(
    [host, guest].map(
      async (page) => await page.waitForFunction(() => window.__GAME_DIAGNOSTICS__.complete),
    ),
  );
  console.log("Both rendered clients reached results");
  await current.click("#again");
  await Promise.all(
    [host, guest].map(async (page) => {
      await page.waitForFunction(() =>
        window.__GAME_DIAGNOSTICS__.state.score.every((n) => n === 0),
      );
      assert.equal(await page.evaluate(() => window.__GAME_DIAGNOSTICS__.state.round), 1);
    }),
  );
  console.log("Both rendered clients enter round one");
});

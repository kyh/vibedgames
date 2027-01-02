import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { run, baseURL } from "./browser.mts";

await run(async (browser) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const shaderErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error" && /WebGL|Shader Error/iu.test(message.text())) {
      shaderErrors.push(message.text());
    }
  });
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(1000);
  await page.goto(baseURL);
  await page.evaluate(async () => {
    await window.__GAME_TEST_HOOKS__?.setState("active-play");
  });

  const poses = await page.evaluate(async () => {
    const { fresh, step, ai } = await import("../src/sim.ts");
    const { draw } = await import("../src/view.ts");
    const canvas = document.querySelector("canvas");

    if (!canvas || !window.__GAME_DIAGNOSTICS__.playing) {
      throw new Error("Arena UI did not load");
    }

    const s = window.__GAME_DIAGNOSTICS__.state;
    Object.assign(s, fresh(8, [2, 5, 8, 11, 14, 17, 2, 8]));

    const capture = (ticks: number) => {
      for (let j = 0; j < ticks; j += 1) {
        step(
          s,
          s.p.map((_, i) =>
            i === 0 ? { keys: [true, false, false, s.t > 3.4, s.t > 4] } : ai(s, i),
          ),
        );
      }

      draw(s, 0, s.t, 0.073, (cue) => {
        console.debug(cue);
      });

      return canvas.toDataURL("image/png").slice("data:image/png;base64,".length);
    };

    const fight = {
      lineup: capture(148),
      flare: capture(11),
      crossfire: capture(26),
      runes: capture(33),
      impact: capture(40),
    };

    const { drawCombat } = await import("../src/hud.ts");
    const [player] = s.p;

    if (!player) {
      throw new Error("Missing local fighter");
    }

    Object.assign(player, { h: 100, air: 0, dash: 0, ward: 0 });
    drawCombat(s, 0, 0);
    player.h = 99.9;
    drawCombat(s, 0, 0);

    if (
      document.querySelector<HTMLElement>("#bar i")?.style.width !== "99.9%" ||
      document.querySelector("#mine")?.textContent !== "100"
    ) {
      throw new Error("Fractional damage lost in the health bar");
    }

    s.marks = [
      {
        id: s.id + 1,
        i: 1,
        x: player.x,
        z: player.z,
        radius: 4.3,
        duration: 1.2,
        life: 0.6,
        pull: false,
      },
    ];
    Object.assign(player, { burn: 1.5, chill: 1.2, shock: 2, burnOwner: 1, h: 80 });

    return fight;
  });

  // WARNING: Render one frame before the first 60 Hz simulation tick changes the timers.
  await page.clock.runFor(16);
  assert.ok(await page.locator("#spells button").first().isVisible());
  const fuse = page.locator("#threat i");
  assert.ok(await fuse.isVisible());
  assert.equal(
    await fuse.evaluate((bar) => getComputedStyle(bar).transformOrigin.split(" ")[0]),
    "0px",
  );
  assert.equal(await fuse.evaluate((bar) => bar.style.transform), "scaleX(0.5)");
  assert.ok(await page.locator("#conditions").isVisible());
  assert.deepEqual(await page.locator("#conditions span:visible b").allTextContents(), [
    "1.5",
    "1.2",
    "2.0",
  ]);
  await page.screenshot({ path: "/tmp/conditions.png", timeout: 120_000 });
  await page.evaluate(async () => {
    const { drawCombat } = await import("../src/hud.ts");
    const { state, player } = window.__GAME_DIAGNOSTICS__;

    if (!player) {
      throw new Error("Lost local fighter");
    }

    state.marks = [];
    Object.assign(player, { burn: 0, chill: 0, shock: 0, burnOwner: -1 });
    drawCombat(state, 0, 0);
  });
  assert.ok(await page.locator("#conditions").isHidden());
  assert.ok(await fuse.isHidden());
  assert.deepEqual(shaderErrors, []);

  for (const [name, data] of Object.entries(poses)) {
    writeFileSync(`/tmp/${name}.png`, Buffer.from(data, "base64"));
    console.log(name);
  }
});

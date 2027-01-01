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
  await page.goto(baseURL);

  const poses = await page.evaluate(async () => {
    const { fresh, step, ai } = await import("../src/sim.ts");
    const { draw } = await import("../src/view.ts");
    const main = document.querySelector("main");
    const canvas = document.querySelector("canvas");

    if (!main || !canvas) {
      throw new Error("Arena UI did not load");
    }

    main.hidden = true;
    const s = fresh(8, [2, 5, 8, 11, 14, 17, 2, 8]);

    const pose = (ticks: number) => {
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
      lineup: pose(148),
      flare: pose(11),
      crossfire: pose(26),
      runes: pose(33),
      impact: pose(40),
    };

    const { drawCombat } = await import("../src/hud.ts");
    const [player] = s.p;

    if (!player) {
      throw new Error("Missing local fighter");
    }

    Object.assign(player, { burn: 1.5, chill: 1.2, shock: 2, burnOwner: 1, h: 80 });
    drawCombat(s, 0, 0);
    const timers = [...document.querySelectorAll("#conditions span:not([hidden]) b")];

    if (timers.map((timer) => timer.textContent).join(",") !== "1.5,1.2,2.0") {
      throw new Error("Missing elemental countdowns");
    }

    pose(0);
    pose(0);
    const conditions = pose(0);
    Object.assign(player, { burn: 0, chill: 0, shock: 0, burnOwner: -1 });
    drawCombat(s, 0, 0);

    if (!document.querySelector("#conditions[hidden]")) {
      throw new Error("Expired effects still visible");
    }

    return { ...fight, conditions };
  });

  assert.deepEqual(shaderErrors, []);

  for (const [name, data] of Object.entries(poses)) {
    writeFileSync(`/tmp/${name}.png`, Buffer.from(data, "base64"));
    console.log(name);
  }
});

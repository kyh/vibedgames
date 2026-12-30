import { writeFileSync } from "node:fs";
import { run, baseURL } from "./browser.mts";

await run(async (browser) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.goto(baseURL);

  const poses = await page.evaluate(async () => {
    const { fresh, step, ai } = await import("../src/sim.ts");
    const { draw } = await import("../src/view.ts");
    const main = document.querySelector("main");
    const mute = document.querySelector<HTMLElement>("#mute");
    const canvas = document.querySelector("canvas");

    if (!main || !mute || !canvas) {
      throw new Error("Arena UI did not load");
    }

    main.hidden = true;
    mute.hidden = true;
    const s = fresh(8, [2, 5, 8, 11, 14, 17, 2, 8]);

    const pose = (ticks: number) => {
      for (let j = 0; j < ticks; j += 1) {
        step(
          s,
          s.p.map((_, i) => (i === 0 ? { keys: [true, false, false, s.t > 3.4] } : ai(s, i))),
        );
      }

      draw(s, 0, s.t, 0.073, (cue) => {
        console.debug(cue);
      });

      return canvas.toDataURL("image/png").slice("data:image/png;base64,".length);
    };

    return {
      lineup: pose(148),
      flare: pose(11),
      crossfire: pose(26),
      runes: pose(33),
      impact: pose(40),
    };
  });

  for (const [name, data] of Object.entries(poses)) {
    writeFileSync(`/tmp/${name}.png`, Buffer.from(data, "base64"));
    console.log(name);
  }
});

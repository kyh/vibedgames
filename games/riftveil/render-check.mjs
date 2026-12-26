import { chromium } from "playwright-core";
import { writeFileSync } from "node:fs";
const b = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--disable-dev-shm-usage"],
});
const page = await b.newPage({ viewport: { width: 1280, height: 720 } });
page.on("pageerror", (e) => console.log(e.message));
await page.goto("http://localhost:5198/");
await page.evaluate(async () => {
  const { fresh, step, ai } = await import("/src/sim.js");
  const { draw } = await import("/src/view.js");
  document.querySelector("main").hidden = true;
  document.querySelector("#mute").hidden = true;
  const s = fresh();
  // Advance the real fixed-step simulator. Render sampled poses in isolation, without HUD.
  window.pose = (ticks) => {
    for (let j = 0; j < ticks; j++)
      step(
        s,
        s.p.map((_, i) => (i ? ai(s, i) : { keys: [true, false, false, s.t > 3.4] })),
      );
    draw(s, 0, s.t, 0.073, () => {});
    return document.querySelector("canvas").toDataURL("image/png");
  };
});
for (const [name, n] of [
  ["lineup", 148],
  ["flare", 11],
  ["crossfire", 26],
  ["runes", 33],
  ["impact", 40],
]) {
  const d = await page.evaluate((n) => window.pose(n), n);
  writeFileSync("/tmp/" + name + ".png", Buffer.from(d.split(",")[1], "base64"));
  console.log(name);
}
await b.close();

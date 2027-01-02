import { randomInt } from "node:crypto";
import { mkdir, realpath, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";

import { runInOrder } from "@repo/contract/run-in-order";
import { chromium } from "playwright-core";
import type { Browser, Page, Route } from "playwright-core";
import { z } from "zod";

import { benchmarkChromium } from "./env.ts";

const usage =
  "node scripts/visual-benchmark.ts <arcade|puzzle|depth|rail> <baseline-dir> <candidate-dir> <new-output-dir> [--stepped]";

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { stepped: { default: false, type: "boolean" } },
});

const origin = "http://game.test";

const devices = [
  { name: "phone", touch: true, viewport: { height: 844, width: 390 } },
  { name: "desktop", touch: false, viewport: { height: 900, width: 1440 } },
];

const inputs = (puzzle: boolean) => [
  ...(puzzle ? [{ name: "wrong", x: 0.25 }] : []),
  { name: "first", x: 0.5 },
  { name: "second", x: puzzle ? 0.25 : 0.5 },
  { name: "outcome", x: puzzle ? 0.75 : 0.5 },
  { name: "restart", x: 0.5 },
];

const serve = async (root: string, route: Route) => {
  const url = new URL(route.request().url());

  if (url.origin !== origin) {
    await route.abort();

    return;
  }

  const file = await realpath(
    path.join(root, decodeURIComponent(url.pathname === "/" ? "index.html" : url.pathname)),
  ).catch(() => null);

  const info = file !== null && file.startsWith(root + path.sep) ? await stat(file) : null;

  if (file === null || info === null || !info.isFile()) {
    await route.fulfill({ status: 404 });

    return;
  }

  await route.fulfill({ path: file });
};

const frameAt = async (page: Page, folder: string, name: string, time: number) => {
  if (values.stepped) {
    const remaining = time - (await page.evaluate(() => performance.now()));
    const ticks = Math.ceil(remaining / 100);
    await runInOrder(Array.from({ length: ticks }), async (_, index) => {
      await page.clock.fastForward(Math.min(100, remaining - index * 100));
    });
  } else {
    await page.waitForFunction((target) => performance.now() >= target, time);
  }

  const requestedAt = await page.evaluate(() => performance.now());
  await page.screenshot({ path: path.join(folder, `${name}.png`) });

  const completedAt = await page.evaluate(() => performance.now());

  return { completedAt, name, requestedAt };
};

const capture = async (
  browser: Browser,
  root: string,
  folder: string,
  device: (typeof devices)[number],
  puzzle: boolean,
) => {
  const context = await browser.newContext({
    hasTouch: device.touch,
    isMobile: device.touch,
    serviceWorkers: "block",
    viewport: device.viewport,
  });

  const errors: string[] = [];

  try {
    await context.route("**/*", async (route) => {
      await serve(root, route);
    });
    const page = await context.newPage();
    page.setDefaultTimeout(90_000);
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") {
        errors.push(message.text());
      }
    });
    page.on("response", (response) => {
      if (!response.ok()) {
        errors.push(`${response.status()} ${response.url()}`);
      }
    });
    page.on("requestfailed", (request) => errors.push(request.url()));

    if (values.stepped) {
      const epoch = Date.UTC(2026, 0, 1);
      await page.clock.install({ time: epoch });
      await page.clock.pauseAt(epoch + 60_000);
    }

    await page.goto(origin);
    await page.locator("canvas:visible").first().waitFor({ state: "visible" });
    const now = async () => await page.evaluate(() => performance.now());
    const opening = await frameAt(page, folder, "opening", (await now()) + 1000);

    const viewport = await page.evaluate(() => ({
      bodyGradient: getComputedStyle(document.body).backgroundImage.includes("gradient("),
      bodyHeight: document.body.getBoundingClientRect().height,
      characterSet: document.characterSet,
      height: window.innerHeight,
      scale: window.visualViewport?.scale,
      width: window.innerWidth,
    }));

    if (viewport.bodyGradient && viewport.bodyHeight === 0) {
      errors.push("Body gradient has zero height. Size the backdrop or move it to the game stage.");
    }

    if (viewport.width !== device.viewport.width || viewport.height !== device.viewport.height) {
      errors.push("Unexpected layout size. Check viewport metadata and page overflow.");
    }

    const steps = await runInOrder(inputs(puzzle), async ({ name, x }) => {
      const left = Math.round(x * device.viewport.width);
      const top = Math.round((puzzle && name !== "restart" ? 0.65 : 0.5) * device.viewport.height);

      const inputRequestedAt = await now();
      await (device.touch ? page.touchscreen.tap(left, top) : page.mouse.click(left, top));

      const start = await now();
      const action = await frameAt(page, folder, `${name}-action`, start + 300);

      const motion = values.stepped
        ? await runInOrder(
            [800, 1400],
            async (ms) => await frameAt(page, folder, `${name}-${ms}`, start + ms),
          )
        : [];

      const end = await frameAt(page, folder, name, start + 1600);

      return { action, end, inputRequestedAt, left, motion, start, top };
    });

    return { errors, opening, stepped: values.stepped, steps, viewport };
  } catch (error) {
    errors.push(String(error));

    return { errors };
  } finally {
    await context.close();
  }
};

const gallery = (game: string) => {
  const frames = [
    "opening",
    ...inputs(game === "puzzle").flatMap(({ name }) => [
      `${name}-action`,
      ...(values.stepped ? [`${name}-800`, `${name}-1400`] : []),
      name,
    ]),
  ];

  const sections = devices.map(({ name }) => {
    const rows = frames.map((frame) => {
      const pair = ["A", "B"].map((label) => {
        const url = `${label}/${name}/${frame}.png`;

        return `<a href="${url}"><img src="${url}" loading="lazy" alt="${label} · ${name} · ${frame}"></a>`;
      });

      return `<figure><figcaption>${frame}</figcaption>${pair.join("")}</figure>`;
    });

    return `<section id="${name}"><h2>${name}</h2>${rows.join("\n")}</section>`;
  });

  return `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Blind review · ${game}</title>
<style>
body{margin:auto;max-width:1500px;background:#15171a;color:#fafafa;font:16px system-ui}
header,figure{display:grid;grid-template-columns:1fr 1fr;gap:10px;text-align:center;margin:0 12px}
header{position:sticky;top:0;padding:12px;background:#15171a}
figcaption{grid-column:1/-1;color:#ccc}h2,figcaption{text-transform:capitalize}
img{width:100%;max-height:78vh;object-fit:contain}section{padding:1rem;scroll-margin-top:50px}
nav{padding:1rem}a{color:#a9dafa}figure{margin-bottom:2rem}
</style><nav>${game}${values.stepped ? " · Simulated time (ms)" : ""} · <a href="#phone">Phone</a> · <a href="#desktop">Desktop</a> · Open any frame at full size</nav>
<header><strong>A</strong><strong>B</strong></header>${sections.join("\n")}</html>`;
};

const main = async () => {
  const parsed = z
    .tuple([z.enum(["arcade", "puzzle", "depth", "rail"]), z.string(), z.string(), z.string()])
    .safeParse(positionals);

  if (!parsed.success) {
    throw new Error(usage);
  }

  const [game, before, after, out] = parsed.data;
  const baseline = await realpath(before);
  const candidate = await realpath(after);

  if (baseline === candidate) {
    throw new Error("Supply two distinct builds.");
  }

  await mkdir(out);
  await mkdir(path.join(out, "blind"));
  await writeFile(path.join(out, "blind", "index.html"), gallery(game));
  const flip = randomInt(2) === 1;

  const builds = [
    { label: "A", root: flip ? candidate : baseline },
    { label: "B", root: flip ? baseline : candidate },
  ];

  const browser = await chromium.launch({ executablePath: benchmarkChromium() });

  try {
    await writeFile(
      path.join(out, "key.json"),
      JSON.stringify({
        builds,
        candidateLabel: flip ? "A" : "B",
        game,
        stepped: values.stepped,
        version: browser.version(),
      }),
    );
    await runInOrder(builds, async ({ label, root }) => {
      await runInOrder(devices, async (device) => {
        const folder = path.join(out, "blind", label, device.name);
        await mkdir(folder, { recursive: true });
        const data = await capture(browser, root, folder, device, game === "puzzle");
        await writeFile(path.join(folder, "run.json"), JSON.stringify(data, null, 2));

        if (data.errors.length > 0) {
          process.exitCode = 1;
        }

        console.log(game, label, device.name, data.errors);
      });
    });
  } finally {
    await browser.close();
  }
};

await main();

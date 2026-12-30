import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { runInOrder } from "@repo/contract/run-in-order";
import { chromium } from "playwright-core";
import type { Page } from "playwright-core";
import { createServer } from "vite";

const HERE = import.meta.dirname;
const EFFECTS = path.join(HERE, "../effects");
const FPS = 30;
const TICKS = 2;
const COLUMNS = 4;

const only = process.argv.slice(2).filter((argument) => !argument.startsWith("--"));
const check = process.argv.includes("--check");

const ids = readdirSync(EFFECTS, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && (only.length === 0 || only.includes(entry.name)))
  .map((entry) => entry.name);

const film = async (page: Page, url: string) => {
  await page.goto(url);
  await page.waitForFunction(() => globalThis.window.lab !== undefined);

  return await page.evaluate(
    ({ fps, ticks }) => {
      const { lab } = globalThis.window;

      if (!lab) {
        throw new Error("The lab did not start");
      }

      const frames: string[] = [];
      let calls = 0;

      for (let i = 0; i < Math.ceil(lab.duration * fps); i += 1) {
        for (let tick = 0; tick < ticks; tick += 1) {
          lab.step(1 / fps / ticks);
        }

        calls = Math.max(calls, lab.calls() ?? 0);
        frames.push(lab.canvas.toDataURL("image/jpeg", 0.95));
      }

      return { calls, frames, sheet: lab.sheet };
    },
    { fps: FPS, ticks: TICKS },
  );
};

const compose = async (page: Page, cells: { frame: string; label: string }[], columns: number) =>
  await page.evaluate(
    async ({ across, tiles }) => {
      const wide = 320;
      const tall = 180;
      const canvas = document.createElement("canvas");
      canvas.width = wide * across;
      canvas.height = tall * Math.ceil(tiles.length / across);
      const context = canvas.getContext("2d");

      if (!context) {
        throw new Error("No 2D canvas");
      }

      context.font = "600 15px sans-serif";

      const images = await Promise.all(
        tiles.map(async ({ frame, label }) => {
          const image = new Image();
          image.src = frame;
          await image.decode();

          return { image, label };
        }),
      );

      for (const [i, { image, label }] of images.entries()) {
        const x = (i % across) * wide;
        const y = Math.floor(i / across) * tall;
        context.drawImage(image, x, y, wide, tall);
        context.fillStyle = "rgba(0,0,0,0.7)";
        context.fillRect(x, y, context.measureText(label).width + 12, 22);
        context.fillStyle = "#fff";
        context.fillText(label, x + 6, y + 16);
      }

      return canvas.toDataURL("image/jpeg", 0.82);
    },
    { across: columns, tiles: cells },
  );

const bytes = (dataUrl: string) => Buffer.from(dataUrl.split(",")[1] ?? "", "base64");

const spread = (count: number, from: number, until: number) =>
  Array.from({ length: count }, (_, i) => from + (until - from) * (i / (count - 1)) ** 1.3);

const server = await createServer({ logLevel: "error", root: HERE, server: { port: 4721 } });

await server.listen();

const [origin = ""] = server.resolvedUrls?.local ?? [];

const browser = await chromium.launch({
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  executablePath: process.env.CHROMIUM_PATH,
});

try {
  await runInOrder(ids, async (id) => {
    const page = await browser.newPage({ viewport: { height: 360, width: 640 } });
    const problems: string[] = [];
    page.on("pageerror", (error) => problems.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") {
        problems.push(message.text());
      }
    });

    const at = (scene: string) => `${origin}?effect=${id}&scene=${scene}&stepped`;
    const day = await film(page, at("day"));
    const dark = await film(page, at("dark"));
    const busy = await film(page, at("busy"));
    const total = day.frames.length;

    const pick = (source: string[], index: number, scene: string) => ({
      frame: source[index] ?? "",
      label: `${Math.round(((index + 1) / FPS) * 1000)} ms${scene}`,
    });

    const { from, peaks, until } = day.sheet ?? { from: 0, peaks: [0.1, 0.2], until: total / FPS };

    const at30 = (seconds: number) =>
      Math.min(total - 1, Math.max(0, Math.round(seconds * FPS) - 1));

    const story = spread(8, from, until).map(at30);
    const others = peaks.map(at30);

    const sheet = await compose(
      page,
      [
        ...story.map((index) => pick(day.frames, index, "")),
        ...others.map((index) => pick(dark.frames, index, " dark")),
        ...others.map((index) => pick(busy.frames, index, " busy")),
      ],
      COLUMNS,
    );

    const out = check ? path.join(tmpdir(), "effects-check") : path.join(EFFECTS, id);
    mkdirSync(out, { recursive: true });
    writeFileSync(path.join(out, check ? `${id}.jpg` : "sheet.jpg"), bytes(sheet));

    if (!check) {
      const scratch = mkdtempSync(path.join(tmpdir(), "effect-frames-"));

      for (const [index, frame] of day.frames.entries()) {
        writeFileSync(path.join(scratch, `${String(index).padStart(4, "0")}.jpg`), bytes(frame));
      }

      const input = ["-framerate", String(FPS), "-i", path.join(scratch, "%04d.jpg")];
      const encode = ["-c:v", "libx264", "-crf", "23", "-preset", "veryslow"];
      const web = ["-pix_fmt", "yuv420p", "-movflags", "+faststart", "-vf", "scale=480:-2"];
      const preview = path.join(out, "preview.mp4");
      execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...input, ...encode, ...web, preview]);
      rmSync(scratch, { force: true, recursive: true });
    }

    process.stdout.write(`${id}: ${day.calls} draw calls at most, ${total} frames\n`);

    if (problems.length > 0) {
      throw new Error(`${id}: ${problems.join("\n")}`);
    }

    await page.close();
  });
} finally {
  await browser.close();
  await server.close();
}

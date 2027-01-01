import { cpuInput } from "./cpu.ts";
import { drawShowcase } from "./render.ts";
import { createMatch, step } from "./sim.ts";

const portrait = matchMedia("(orientation: portrait)");
const reduce = matchMedia("(prefers-reduced-motion: reduce)");

const pair = (odd: boolean) =>
  odd ? createMatch("yuna", "kage", "moon") : createMatch("kiro", "bao", "dusk");

let alternate = false;
let demo = pair(false);
let focus = 640;
let time = 0;
let last = -1;

const nextPair = () => {
  alternate = !alternate;
  demo = pair(alternate);
  time = 0;
  focus = 640;
};

export const exhibition = (ctx: CanvasRenderingContext2D, frame: number) => {
  if (portrait.matches || document.hidden) {
    return;
  }

  const label = document.querySelector("#demo-label b");
  const reduced = reduce.matches;

  if (!reduced && frame !== last) {
    step(demo, cpuInput(demo, "hard", 0), cpuInput(demo, "hard", 1));
    time += 1;

    if (demo.winner !== null || time > 1320 || demo.events.some((e) => e.type === "ko")) {
      nextPair();
    }
  }

  if (label) {
    const name = alternate ? "Yuna vs Kage" : "Kiro vs Bao";

    if (label.textContent !== name) {
      label.textContent = name;
    }
  }

  if (!reduced && frame - last < 2 && frame >= last) {
    return;
  }

  last = frame;
  const [a, b] = demo.fighters;
  const target = Math.max(410, Math.min(870, (a.x + b.x) * 0.5));
  focus = reduced ? 640 : focus + (target - focus) * 0.11;
  ctx.save();
  ctx.fillStyle = "#091326";
  ctx.fillRect(0, 0, 1280, 720);
  const size = Math.max(1.05, Math.min(1.48, 800 / (Math.abs(a.x - b.x) + 290)));
  const zoom = reduced ? 1.12 : size;
  ctx.translate(
    Math.max(1280 - 1280 * zoom, Math.min(270, 865 - focus * zoom)),
    -1 * (zoom - 1) * 530,
  );
  ctx.scale(zoom, zoom);
  drawShowcase(ctx, demo, reduced);
  ctx.restore();
};

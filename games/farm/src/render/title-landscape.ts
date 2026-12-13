// Art is rasterized once per viewport size. Integer steps keep the distant
// hills, crop rows and clouds on the same grid as the animated foreground.
type Brush = CanvasRenderingContext2D;
const noise = (n: number) => {
  const v = Math.sin(n * 71.83) * 2342.61;
  return v - Math.floor(v);
};

const oval = (ctx: Brush, x: number, y: number, rx: number, ry: number, color: string) => {
  ctx.fillStyle = color;
  for (let j = -ry; j <= ry; j += 1) {
    const span = Math.round(rx * Math.sqrt(1 - (j / (ry + 0.25)) ** 2));
    ctx.fillRect(Math.round(x) - span, Math.round(y) + j, 2 * span + 1, 1);
  }
};

const sky = (ctx: Brush, w: number, h: number) => {
  const skyColor = ctx.createLinearGradient(0, 0, 0, h * 0.55);
  skyColor.addColorStop(0, "#4eadda");
  skyColor.addColorStop(0.6, "#9ee4ee");
  skyColor.addColorStop(1, "#ffeab0");
  ctx.fillStyle = skyColor;
  ctx.fillRect(0, 0, w, h);
  const x = w * 0.84;
  const y = h * 0.29;
  const r = Math.round(Math.min(w * 0.063, h * 0.066));
  oval(ctx, x, y, r + 10, r + 10, "#fff6ce38");
  oval(ctx, x, y, r + 5, r + 5, "#fff6ce73");
  oval(ctx, x, y, r, r, "#fffbd2");
  for (const [cx, cy, n] of [
    [0.01, 0.19, 16],
    [0.18, 0.29, 8],
    [0.96, 0.1, 12],
    [0.91, 0.37, 16],
    [0.34, 0.09, 5],
    [0.06, 0.41, 12],
    [0.7, 0.21, 7],
  ] as const) {
    for (const offset of [2, 0]) {
      for (let i = 0; i < 6; i += 1) {
        const size = Math.round(n * (0.35 + 0.65 * Math.sin(i * 0.65)));
        oval(
          ctx,
          w * cx + (i - 2) * n * 0.83,
          h * cy + offset - size / 2,
          size,
          Math.ceil(size * 0.7),
          offset === 0 ? "#fffcea" : "#ceeef0",
        );
      }
    }
  }
};

const ridge = (ctx: Brush, w: number, h: number, band: number, color: string, shade: string) => {
  const peak = (x: number) =>
    Math.round(h * (band + Math.sin(x / 26 + band * 80) * 0.055 + Math.cos(x / 11) * 0.014));
  for (let i = 0; i < w; i += 1) {
    const top = peak(i);
    ctx.fillStyle = color;
    ctx.fillRect(i, top, 1, h - top);
    if (peak(i - 1) < peak(i)) {
      ctx.fillStyle = shade;
      ctx.fillRect(i, top, 1, Math.round(h * 0.045));
    }
  }
  ctx.fillStyle = color;
  for (let i = 0; i < w; i += 2) {
    const height = 2 + Math.floor(noise(i * band) * 7);
    for (let j = 0; j < height; j += 1) {
      const reach = Math.floor(j / 3);
      ctx.fillRect(i - reach, peak(i) - height + 1 + j, reach * 2 + 1, 1);
    }
  }
};

const meadow = (ctx: Brush, w: number, h: number) => {
  for (let x = 0; x < w; x += 1) {
    const horizon = Math.floor(h * (0.575 + 0.025 * Math.sin(x * 0.064)));
    ctx.fillStyle = "#d3df65";
    ctx.fillRect(x, horizon, 1, h - horizon);
    ctx.fillStyle = "#a5cb55";
    ctx.fillRect(x, horizon + 3, 1, h - horizon);
    const edge = Math.round(h * (0.63 + 0.017 * Math.cos(x * 0.05)));
    ctx.fillStyle = "#81bf50";
    ctx.fillRect(x, edge, 1, h - edge);
  }
  // The track gets wider towards the camera.
  for (let y = Math.floor(h * 0.55); y < h; y += 1) {
    const t = (y / h - 0.55) / 0.45;
    const radius = Math.floor((0.012 + 0.12 * t) * w);
    const mid = Math.round(w * (0.5 + 0.037 * Math.sin(t * 6)));
    ctx.fillStyle = "#c6cb62";
    ctx.fillRect(mid - radius - 2, y, radius * 2 + 4, 1);
    ctx.fillStyle = "#e8b779";
    ctx.fillRect(mid - radius, y, radius * 2, 1);
    for (let i = 0; i < w / 12; i += 1) {
      const x = Math.floor(noise(y * 47 + i) * w);
      const onTrail = Math.abs(x - mid) < radius;
      const lit = noise(x * 7 + y) > 0.5;
      const turf = lit ? "#add857" : "#72ad48";
      const dirt = lit ? "#f6cf8c" : "#d79c66";
      ctx.fillStyle = onTrail ? dirt : turf;
      ctx.fillRect(x, y, 2, 1);
      if (!onTrail && lit) {
        ctx.fillRect(x - 1, y - 1, 1, 1);
      }
    }
  }
};

export const paintLandscape = (ctx: Brush, w: number, h: number) => {
  sky(ctx, w, h);
  ridge(ctx, w, h, 0.45, "#79b9ba", "#71b1b6");
  ridge(ctx, w, h, 0.513, "#549c93", "#478c85");
  ridge(ctx, w, h, 0.553, "#46886b", "#357961");
  meadow(ctx, w, h);
};

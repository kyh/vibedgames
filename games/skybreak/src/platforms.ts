import type { Platform, Stage } from "./types.ts";
import { stages } from "./types.ts";

type Pen = CanvasRenderingContext2D;

type Paint = string | CanvasGradient;

const ink = "#0f1226";
const shine = "#fff4aa";

const light = {
  dusk: { edge: "#ffe593", glaze: "#ed9d77", rim: "#ff6d37", tile: "#73516a" },
  moon: { edge: "#d5fbff", glaze: "#93cbfe", rim: "#359dff", tile: "#474c9a" },
  summit: { edge: "#fff5bf", glaze: "#91c5ce", rim: "#ffbc41", tile: "#365772" },
};

const rect = (c: Pen, fill: Paint, x: number, y: number, w: number, h: number) => {
  c.fillStyle = fill;
  c.fillRect(x, y, w, h);
};

const path = (c: Pen, fill: Paint, d: string | Path2D, outline = 0) => {
  const p = d instanceof Path2D ? d : new Path2D(d);

  if (outline) {
    c.strokeStyle = ink;
    c.lineWidth = outline * 2;
    c.stroke(p);
  }

  c.fillStyle = fill;
  c.fill(p);
};

const disc = (c: Pen, color: Paint, x: number, y: number, r: number) => {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fillStyle = color;
  c.fill();
};

const shade = (c: Pen, start: number, end: number, colors: string[], horizontal = false) => {
  const g = horizontal
    ? c.createLinearGradient(start, 0, end, 0)
    : c.createLinearGradient(0, start, 0, end);

  for (const [i, color] of colors.entries()) {
    g.addColorStop(i / (colors.length - 1), color);
  }

  return g;
};

const gilt = (c: Pen, y: number, end: number) =>
  shade(c, y, end, [shine, "#ffc34c", "#eb8020", "#944224", "#fba42c"]);

const grain = (c: Pen, width: number, y: number, height: number) => {
  for (let i = 0; i < (width * height) / 15; i += 1) {
    const x = Math.abs(Math.sin(136.84 * i + height)) * (width - 30);
    const start = y + ((i * 0.71828) % 1) * height;
    rect(c, i % 3 ? "#220b3228" : "#ffd18f25", x, start, 3 + (i % 26), 0.4 + (i % 5) * 0.16);
  }
};

const ends = (c: Pen, width: number, draw: () => void) => {
  draw();
  c.save();
  c.translate(width, 0);
  c.scale(-1, 1);
  draw();
  c.restore();
};

const column = (c: Pen, x: number) => {
  c.save();
  c.translate(x, 0);
  rect(c, ink, -28, 70, 56, 330);
  rect(
    c,
    shade(c, -26, 26, ["#95222b", "#ec4326", "#b22322", "#64172c", "#301328"], true),
    -26,
    70,
    52,
    330,
  );
  rect(c, "#fc784839", -21, 90, 2, 175);
  rect(c, "#12091c66", 9, 90, 7, 210);
  path(c, "#68172a", "M-68 72H68L54 95H40V106H-40V95H-54Z", 2);
  rect(c, "#bd2721", -55, 89, 110, 4);
  rect(c, gilt(c, 98, 104), -39, 98, 78, 6);
  path(c, ink, "M-31 106H31V124L14 129L0 141L-14 129L-31 124Z", 1);
  path(c, gilt(c, 109, 137), "M-28 114H28V119L12 124L0 136L-12 124L-28 119Z");
  disc(c, "#401821", 0, 120, 7);
  disc(c, shine, 0, 119, 3);
  c.restore();
};

const shrine = (c: Pen, w: number) => {
  const inset = w * 0.13;
  rect(c, shade(c, 80, 226, ["#0c0c21", "#561a2c", "#0b132b"]), inset, 59, w - inset * 2, 341);

  for (let x = inset; x < w - inset; x += 20) {
    rect(c, ink, x, 80, 6, 320);
    rect(c, "#e85e342a", x + 6, 100, 2, 220);
  }

  for (let y = 96; y < 400; y += 36) {
    rect(c, ink, inset, y, w - inset * 2, 5);
  }

  ends(c, w, () => {
    column(c, inset);
    column(c, w * 0.34);
    path(c, "#76202a", "M35 54H120V163L97 146V131L72 118V100L56 97Z", 3);
    path(c, "#32142a", "M43 60L119 79V129L91 107L71 92Z");
    path(c, "#c43520", "M47 69L61 89L72 93V106L101 124V134L86 127L66 118V101L54 99Z", 2);
    path(c, gilt(c, 75, 132), "M49 76L58 81L67 96L82 103V113L107 130V136L76 117V106L62 99Z");
  });
  rect(c, "#100d24a8", inset - 29, 70, w - 2 * inset + 58, 41);
  rect(c, shade(c, 120, 241, ["#110f2a00", "#100e28cb"]), inset - 29, 120, w - 2 * inset + 58, 280);
};

const crest = (c: Pen, x: number, y: number, r: number, stage: Stage) => {
  c.save();
  c.translate(x, y);
  c.scale(r / 30, r / 30);
  disc(c, ink, 0, 0, 32);
  disc(c, gilt(c, -30, 30), 0, 0, 29);
  disc(c, "#431c2a", 0, 0, 25);
  disc(c, "#eca344", 0, 0, 23.5);
  disc(c, "#151a32", 0, 0, 21.5);

  if (stage === "moon") {
    disc(c, shade(c, -18, 16, ["#deffff", "#85faff", "#4199fe"]), 0, 0, 17);
    disc(c, "#151a32", 6, -5, 15);
    path(c, shine, "M7 -13L9 -6L15 -3L9 -1L7 6L5 -1L-2 -3L5 -6Z");
  } else if (stage === "dusk") {
    path(
      c,
      shade(c, -18, 16, ["#fff190", "#ff901f", "#ef3411"]),
      "M0 -20L4 -8L7 -11L6 -5L15 -12L12 -3L16 -4L11 2L19 3L6 8L11 13L4 11L1 9L1 17H-1L-1 9L-4 11L-11 13L-6 8L-19 3L-11 2L-16 -4L-12 -3L-15 -12L-6 -5L-7 -11L-4 -8Z",
    );
  } else {
    for (let i = 0; i < 5; i += 1) {
      path(c, gilt(c, -20, -3), "M0 -4Q-13 -13 -2 -20L0 -16L2 -20Q13 -13 0 -4");
      c.rotate(Math.PI * 0.4);
    }

    disc(c, "#f47821", 0, 0, 4.5);
    disc(c, shine, -1, -1, 3);
  }

  c.restore();
};

const trim = (c: Pen, w: number, stage: Stage) => {
  rect(c, ink, 24, 32, w - 48, 54);
  rect(
    c,
    shade(c, 42, 82, ["#651832", "#ba2e25", "#df3920", "#9c211f", "#61132a"]),
    29,
    40,
    w - 58,
    42,
  );
  rect(c, "#160d29", 28, 42, w - 56, 12);
  rect(c, gilt(c, 52, 58), 26, 52, w - 52, 6);
  rect(c, "#ffac52", 33, 77, w - 66, 1.5);
  c.save();
  c.translate(32, 0);
  grain(c, w - 64, 59, 16);
  c.restore();
  ends(c, w, () => {
    for (const x of [w * 0.13, w * 0.34]) {
      path(c, ink, `M${x - 32} 37h64l-9 47l-23 10l-23 -10Z`);
      rect(c, gilt(c, 57, 91), x - 19, 56, 38, 26);
      rect(c, "#39142b", x - 14, 56, 28, 24);
      disc(c, gilt(c, 59, 76), x, 68, 7);
      disc(c, shine, x - 2, 66, 2.5);
    }

    c.save();
    c.translate(w / 2, 0);
    path(c, ink, "M0 36H-50L-74 55L-127 59L-94 80H-61L-40 91L0 94Z");
    path(
      c,
      gilt(c, 49, 89),
      "M0 47L-42 50L-58 64L-114 61L-94 69L-48 72L-34 63L-38 75L-78 74L-54 81L-31 84L-14 68Z",
    );
    c.restore();
  });
  crest(c, w / 2, 68, 31, stage);
};

const tiles = (c: Pen, w: number, stage: Stage, raised: boolean) => {
  const palette = light[stage];
  const h = raised ? 15 : 39;
  const n = Math.round(w / (raised ? 19 : 35));
  const pitch = w / n;
  rect(c, ink, 0, 0, w, h + 2);
  const ceramic = shade(c, 2, 39, [palette.glaze, palette.tile, "#18243f", "#141932"]);
  const edge = shade(c, 0, 39, ["#e4e9d8", palette.glaze, palette.tile, "#22344d"]);
  const face = shade(c, h - 9, h + 9, [palette.glaze, palette.tile, ink]);

  for (let i = 0; i < n; i += 1) {
    c.save();
    c.translate(i * pitch, 0);
    c.scale(pitch / 35, h / 39);
    path(c, ceramic, "M0 2H35V30Q18 44 0 30Z");
    path(c, "#05122d92", "M0 5H11L15 32L4 34Z");
    path(c, "#f2edcc42", "M11 7L26 5L12 10L17 18Z");
    path(c, edge, "M0 2H6L12 29Q6 37 -3 31Z", 1.2);
    path(c, "#ffeed75e", "M0 6L2 6L4 22L0 18Z");
    c.restore();
  }

  if (!raised) {
    for (let i = 1; i < n; i += 1) {
      const x = i * pitch + 3;
      disc(c, ink, x, h - 5, 10);
      disc(c, face, x, h - 5, 8.5);
      disc(c, "#101c34", x, h - 5, 6);
      disc(c, i % 3 ? "#668699" : "#d9983f", x, h - 5, 3.6);
      disc(c, "#ffe9b985", x - 1, h - 6, 1.5);
    }

    grain(c, w, 6, 16);
  }

  ends(c, w, () => {
    c.save();

    if (raised) {
      c.scale(0.47, 0.46);
    }

    path(c, gilt(c, 0, 43), "M-4 -5Q13 11 57 21L36 27L50 39L20 37L12 49Q-3 39 -4 -5Z", 2);
    path(c, "#3b2030", "M0 6Q13 15 42 21L24 24L35 32L14 30L10 38Z");
    path(c, "#ffe697", "M4 16L19 22L8 24Z");
    c.restore();
  });
  rect(c, ink, 0, -0.5, w, raised ? 4 : 7);
  rect(c, palette.rim, 0, 0, w, raised ? 2.8 : 5);
  rect(c, palette.edge, 0, 0, w, raised ? 1.7 : 2.5);
};

const ledge = (c: Pen, w: number) => {
  path(c, ink, `M4 7H${w - 4}L${w - 17} 24H${w - 33}L${w - 49} 28H49L33 24H17Z`, 1);
  rect(c, shade(c, 15, 24, ["#751927", "#f0441d", "#771023"]), 16, 16, w - 32, 7);
  rect(c, gilt(c, 21, 25), 28, 21, w - 56, 2);
  ends(c, w, () => {
    path(c, gilt(c, 13, 28), "M6 12L17 20H40L34 26H17Z");
    path(c, "#cd3221", "M46 25L56 30H80L93 23Z", 1);
  });
};

const tassel = () =>
  [
    new Path2D("M-4 0H4Q4 20 8 39L1 35L-3 38L-10 34Q-5 17 -4 0Z"),
    new Path2D("M-3 4H1L0 33L-3 29L-8 33Z"),
    new Path2D("M-3 8L-2 21L-6 31Z"),
  ] satisfies [Path2D, Path2D, Path2D];

let strands: ReturnType<typeof tassel> | undefined;

const silk = (c: Pen, x: number, y: number, tick: number, size: number) => {
  const gust = Math.sin(tick * 0.036 + x * 0.015);
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  c.rotate(0.14 + gust * 0.075);
  rect(c, "#602133", -1.4, 0, 3, 15);
  disc(c, ink, 0, 15, 6.3);
  disc(c, "#f5b849", 0, 15, 5);
  disc(c, "#a5311c", 0, 15, 2.7);
  c.translate(0, 20);
  c.rotate(gust * 0.11 + 0.1 * Math.sin(tick * 0.058 + x));
  strands ??= tassel();
  path(c, "#98122a", strands[0], 1);
  path(c, "#f34222", strands[1]);
  path(c, "#ff8254", strands[2]);
  rect(c, "#6b1927", -5, 0, 10, 7);
  rect(c, "#ffbd43", -5, 1, 10, 3);
  c.restore();
};

const scale = 2;
const surfaces = new WeakMap<Platform, HTMLCanvasElement>();

const surface = (p: Platform, stage: Stage, raised: boolean) => {
  const cached = surfaces.get(p);

  if (cached) {
    return cached;
  }

  const canvas = document.createElement("canvas");
  canvas.width = (p.w + 32) * scale;
  canvas.height = (raised ? 54 : 410) * scale;
  const c = canvas.getContext("2d");

  if (!c) {
    throw new Error("Canvas unavailable");
  }

  c.scale(scale, scale);
  c.translate(16, 8);
  c.lineJoin = "round";

  if (raised) {
    ledge(c, p.w);
  } else {
    shrine(c, p.w);
    trim(c, p.w, stage);
  }

  tiles(c, p.w, stage, raised);

  if (raised) {
    crest(c, p.w / 2, 20, 12, stage);
  }

  if (stage !== "summit") {
    c.globalCompositeOperation = "source-atop";
    rect(c, stage === "moon" ? "#45338e44" : "#ba2a121a", -16, 5, p.w + 32, 400);
  }

  surfaces.set(p, canvas);

  return canvas;
};

export const drawPlatforms = (ctx: Pen, stage: Stage, tick: number) => {
  for (const [i, p] of stages[stage].entries()) {
    const raised = i > 0;
    const canvas = surface(p, stage, raised);
    const anchor = raised ? 20 : 39;

    for (const x of [p.x + anchor, p.x + p.w - anchor]) {
      silk(ctx, x, p.y + (raised ? 18 : 72), tick, raised ? 0.49 : 1.15);
    }

    ctx.drawImage(canvas, p.x - 16, p.y - 8, canvas.width / scale, canvas.height / scale);
  }
};

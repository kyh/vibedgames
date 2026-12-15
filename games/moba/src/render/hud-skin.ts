import type Phaser from "phaser";

const metal = (c: CanvasRenderingContext2D, h: number) => {
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, "#fff6c8");
  g.addColorStop(0.22, "#cf9551");
  g.addColorStop(0.44, "#ffe9ac");
  g.addColorStop(0.85, "#805334");
  g.addColorStop(1, "#ecbe75");

  return g;
};

const plate = (c: CanvasRenderingContext2D) => {
  const { width: w, height: h } = c.canvas;
  const gold = metal(c, h);
  const enamel = c.createLinearGradient(0, 0, 0, h);
  enamel.addColorStop(0, "#235366");
  enamel.addColorStop(0.22, "#152e44");
  enamel.addColorStop(0.8, "#081327");
  enamel.addColorStop(1, "#1a3949");

  const drawPath = c.fill.bind(c);

  const bevel = (d: number, fill: string | CanvasGradient) => {
    const a = 12;
    const b = w - a;

    const path = new Path2D(
      `M ${a} ${d} H ${b} L ${w - d} ${a} V ${h - a} L ${b} ${h - d} H ${a} L ${d} ${h - a} V ${a} Z`,
    );

    c.fillStyle = fill;
    drawPath(path);
  };

  bevel(0, "#040b19");
  bevel(1, gold);
  bevel(3, "#091625");
  bevel(5, "#987951");
  bevel(6, enamel);

  for (const x of [10, w - 10]) {
    for (const y of [10, h - 10]) {
      c.save();
      c.translate(x, y);
      c.rotate(Math.PI / 4);
      c.fillStyle = gold;
      c.fillRect(-3, -3, 6, 6);
      c.fillStyle = "#42e6df";
      c.fillRect(-1.6, -1.6, 3.2, 3.2);
      c.restore();
    }
  }
};

export const createHudSkin = (textures: Phaser.Textures.TextureManager) => {
  const paint = (
    key: string,
    w: number,
    h: number,
    draw: (c: CanvasRenderingContext2D) => void,
  ) => {
    if (textures.exists(key)) {
      return;
    }

    const texture = textures.createCanvas(key, w, h);

    if (!texture) {
      return;
    }

    draw(texture.context);
    texture.refresh();
  };

  paint("hud-plate", 96, 72, plate);
  paint("hud-slot", 64, 64, plate);
  paint("hud-avatar", 96, 96, (c) => {
    const glow = c.createRadialGradient(48, 48, 4, 48, 48, 40);
    glow.addColorStop(0, "#55dab4");
    glow.addColorStop(1, "#123953");

    for (const [r, color] of [
      [47, "#07101e"],
      [45, metal(c, 96)],
      [41, "#081833"],
      [39, glow],
    ] satisfies [number, string | CanvasGradient][]) {
      c.beginPath();
      c.arc(48, 48, r, 0, 2 * Math.PI);
      c.fillStyle = color;
      c.fill();
    }

    c.strokeStyle = "#f8d591";

    for (let i = 0; i < 32; i += 1) {
      c.beginPath();
      c.arc(48, 48, 37, (i * Math.PI) / 16, (i * Math.PI) / 16 + 0.05);
      c.stroke();
    }
  });
  paint("hud-score", 252, 60, (c) => {
    const drawPath = c.fill.bind(c);
    const gold = metal(c, 60);

    for (const left of [true, false]) {
      c.save();

      if (!left) {
        c.translate(252, 0);
        c.scale(-1, 1);
      }

      const wing = new Path2D("M 2 5 H 126 V 58 L 107 48 H 28 L 21 41 H 29 L 12 24 H 20 Z");
      const tint = c.createLinearGradient(0, 0, 105, 10);
      tint.addColorStop(0, left ? "#118e9e" : "#c13f53");
      tint.addColorStop(1, "#071526");
      c.fillStyle = tint;
      drawPath(wing);
      c.strokeStyle = "#061125";
      c.lineWidth = 4;
      c.stroke(wing);
      c.strokeStyle = gold;
      c.lineWidth = 2;
      c.stroke(wing);
      c.stroke(new Path2D("M 15 11 H 116 M 25 15 L 52 42 H 102 M 36 15 L 56 35"));
      c.restore();
    }

    const shield = new Path2D("M 109 14 L 126 6 L 143 14 V 30 Q 143 40 126 51 Q 109 40 109 30 Z");
    c.fillStyle = "#0e1e31";
    drawPath(shield);
    c.strokeStyle = gold;
    c.lineWidth = 2;
    c.stroke(shield);
    c.fillStyle = gold;
    drawPath(new Path2D("M126 13 L129 24 L138 27 L129 30 L126 43 L123 30 L114 27 L123 24 Z"));
  });
};

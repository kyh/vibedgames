import { CORNER, HEIGHT, HOOP, MID_Y, NET_X, WIDTH } from "./sport.ts";

type Brush = CanvasRenderingContext2D;

type Random = () => number;

const circle = (ctx: Brush, x: number, y: number, radius: number) => {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
};

const hardwood = (ctx: Brush, random: Random) => {
  for (let y = -5; y < HEIGHT + 4; y += 6) {
    for (let x = -Math.floor(random() * 50); x < WIDTH + 3;) {
      const length = 34 + Math.floor(random() * 37);
      ctx.fillStyle =
        ["#dd9c56", "#d99151", "#dda564", "#eba965", "#e7a359"][Math.floor(random() * 5)] ??
        "#df9d54";
      ctx.fillRect(x, y, length, 6);
      ctx.fillStyle = "#6a24332e";
      ctx.fillRect(x, y, length, 0.5);
      ctx.fillRect(x, y, 0.5, 6);
      ctx.fillStyle = "#ffde961e";

      for (let i = 0; i < 10; i += 1) {
        const offset = random() * length;
        ctx.fillRect(x + offset, y + 6 * random(), random() * (length - offset), 0.6);
      }

      x += length;
    }
  }

  const boundary = new Path2D();
  boundary.roundRect(11, 11, WIDTH - 22, HEIGHT - 22, CORNER - 11);
  ctx.fillStyle = "#1a2450";
  ctx.fillRect(CORNER, 0, WIDTH - 2 * CORNER, 11);
  ctx.fillRect(CORNER, HEIGHT - 11, WIDTH - 2 * CORNER, 11);

  for (const color of ["#1456ab", "#c34924"]) {
    ctx.fillStyle = color;
    ctx.fillRect(CORNER, 0, NET_X - CORNER, 4);
    ctx.fillRect(CORNER, HEIGHT - 4, NET_X - CORNER, 4);
    ctx.strokeStyle = color;
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.moveTo(CORNER, 5.5);
    ctx.arcTo(5.5, 5.5, 5.5, MID_Y, CORNER - 5.5);
    ctx.arcTo(5.5, HEIGHT - 5.5, CORNER, HEIGHT - 5.5, CORNER - 5.5);
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.save();
    ctx.clip(boundary);
    ctx.fillStyle = "#fae3b03c";
    ctx.beginPath();
    ctx.arc(HOOP.inset, MID_Y, MID_Y - 32, -Math.PI / 2, Math.PI / 2);
    ctx.lineTo(11, HEIGHT - 32);
    ctx.lineTo(11, 32);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#663828";
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = color;
    ctx.strokeStyle = "#fff4d9";
    ctx.fillRect(11, MID_Y - 52, 129, 104);
    ctx.strokeRect(11, MID_Y - 52, 129, 104);
    ctx.beginPath();
    ctx.arc(140, MID_Y, 40, -Math.PI / 2, Math.PI / 2);
    ctx.strokeStyle = "#663828";
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(140, MID_Y, 40, Math.PI / 2, Math.PI * 1.5);
    ctx.setLineDash([5, 5]);
    ctx.strokeStyle = "#fff4d9";
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(HOOP.inset, MID_Y, HOOP.radius, -Math.PI / 2, Math.PI / 2);
    ctx.lineTo(HOOP.boardInset, MID_Y + HOOP.radius);
    ctx.moveTo(HOOP.boardInset, MID_Y - HOOP.radius);
    ctx.lineTo(HOOP.inset, MID_Y - HOOP.radius);
    ctx.stroke();

    for (const offset of [32, 60, 88, 116]) {
      ctx.fillStyle = "#663828";
      ctx.fillRect(offset, MID_Y - 60, 2.5, 7);
      ctx.fillRect(offset, MID_Y + 53, 2.5, 7);
    }

    ctx.fillStyle = "#290e2538";
    ctx.fillRect(2, MID_Y - 41, 16, 82);
    circle(ctx, HOOP.inset, MID_Y, HOOP.radius);
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#43193459";
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.translate(WIDTH, 0);
    ctx.scale(-1, 1);
  }

  ctx.strokeStyle = "#fff4d9";
  ctx.stroke(boundary);
  ctx.fillStyle = "#542f2a";
  ctx.fillRect(NET_X - 1, 12, 2, HEIGHT - 24);
  ctx.save();
  ctx.translate(NET_X, MID_Y);
  circle(ctx, 0, 0, 58);
  ctx.fillStyle = "#19274b";
  ctx.fill();
  ctx.stroke();
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = "#f79d40";
  circle(ctx, 0, 0, 51);
  ctx.stroke();
  ctx.fillStyle = "#fff6d0";
  ctx.beginPath();
  ctx.moveTo(-3, -39);
  ctx.lineTo(-29, 5);
  ctx.lineTo(-3, 5);
  ctx.lineTo(-14, 41);
  ctx.lineTo(29, -7);
  ctx.lineTo(2, -7);
  ctx.lineTo(22, -39);
  ctx.fill();
  ctx.restore();

  for (const x of [61, 94, WIDTH - 94, WIDTH - 61]) {
    const sheen = ctx.createLinearGradient(x - 14, 0, x + 14, 0);
    sheen.addColorStop(0, "#ffe7bf00");
    sheen.addColorStop(0.5, "#fff7db3d");
    sheen.addColorStop(1, "#ffe7bf00");
    ctx.fillStyle = sheen;
    ctx.fillRect(x - 14, 0, 28, HEIGHT);
  }
};

const sand = (ctx: Brush, random: Random) => {
  ctx.fillStyle = "#f5c77d";
  ctx.fillRect(-30, -30, WIDTH + 60, HEIGHT + 60);
  ctx.fillStyle = "#ffdb9770";
  ctx.beginPath();
  ctx.roundRect(13, 14, WIDTH - 26, HEIGHT - 28, CORNER - 13);
  ctx.fill();

  for (let i = 0; i < (WIDTH * HEIGHT) / 48; i += 1) {
    const x = Math.floor(random() * (WIDTH + 46) - 23);
    const y = Math.floor(random() * (HEIGHT + 48) - 24);
    const span = Math.round(2 + random() * 7);
    ctx.fillStyle = "#c277403b";
    ctx.fillRect(x, y, span, 1);
    ctx.fillRect(x + span, y + 1, span / 2, 1);
    ctx.fillStyle = "#fff5c766";
    ctx.fillRect(x, y - 1, span, 1);
  }

  for (let i = 0; i < (WIDTH * HEIGHT) / 80; i += 1) {
    ctx.fillStyle = i % 2 ? "#9f604436" : "#fffee77d";
    ctx.fillRect(Math.floor(random() * WIDTH), Math.floor(random() * HEIGHT), 1, 1);
  }

  for (const trim of ["#1764bb", "#ed5924"]) {
    ctx.beginPath();
    ctx.moveTo(NET_X, 14);
    ctx.arcTo(13, 14, 13, MID_Y, CORNER - 13);
    ctx.arcTo(13, HEIGHT - 14, NET_X, HEIGHT - 14, CORNER - 13);
    ctx.lineTo(NET_X, HEIGHT - 14);
    ctx.lineWidth = 5;
    ctx.strokeStyle = "#6d493f8e";
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.strokeStyle = trim;
    ctx.stroke();
    ctx.fillStyle = "#fff7d5";
    ctx.fillRect(CORNER - 4, 10, 8, 8);
    ctx.fillRect(CORNER - 4, HEIGHT - 18, 8, 8);
    ctx.fillStyle = trim;
    ctx.globalAlpha = 0.3;
    ctx.fillRect((NET_X * 2) / 3, 16, 2, HEIGHT - 32);
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#dfab6885";

    for (let i = 0; i < 3; i += 1) {
      const x = NET_X - 82 + i * 10;
      ctx.beginPath();
      ctx.moveTo(x, MID_Y - 30);
      ctx.lineTo(x + 4, MID_Y - 30);
      ctx.lineTo(x + 25, MID_Y);
      ctx.lineTo(x + 4, MID_Y + 30);
      ctx.lineTo(x, MID_Y + 30);
      ctx.lineTo(x + 21, MID_Y);
      ctx.fill();
    }

    ctx.translate(WIDTH, 0);
    ctx.scale(-1, 1);
  }

  ctx.fillStyle = "#70525757";

  for (const z of [12, MID_Y - 58, MID_Y + 58, HEIGHT - 12]) {
    ctx.save();
    ctx.translate(WIDTH - 12, z);

    for (let i = 0; i < 10; i += 1) {
      ctx.rotate(Math.PI / 5);
      const length = 18 + random() * 16;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(length * 0.45, -5);
      ctx.lineTo(length, -1);
      ctx.lineTo(length * 0.58, 1);
      ctx.lineTo(length * 0.43, 4);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  ctx.fillStyle = "#87504a32";
  ctx.fillRect(NET_X - 12, 0, 10, HEIGHT);
  ctx.fillStyle = "#603c4d65";
  ctx.fillRect(NET_X - 12, 0, 1.8, HEIGHT);

  for (const z of [6, HEIGHT - 6]) {
    circle(ctx, NET_X, z, 5.5);
    ctx.fill();
    ctx.fillRect(NET_X - 23, z - 2, 23, 4);
  }
};

export const paintCourt = (ctx: Brush, basketball: boolean, random: Random) => {
  ctx.fillStyle = basketball ? "#151633" : "#dbab66";
  ctx.fillRect(-30, -30, WIDTH + 60, HEIGHT + 60);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(-1, -1, WIDTH + 2, HEIGHT + 2, CORNER + 1);
  ctx.clip();

  if (basketball) {
    hardwood(ctx, random);
  } else {
    sand(ctx, random);
  }

  ctx.strokeStyle = "#412c4e30";
  ctx.lineWidth = 13;
  ctx.beginPath();
  ctx.roundRect(-1, -1, WIDTH + 2, HEIGHT + 2, CORNER + 1);
  ctx.stroke();
  ctx.restore();
};

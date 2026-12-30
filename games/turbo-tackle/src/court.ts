import { HOOP, NET_X } from "./sport.ts";

type Brush = CanvasRenderingContext2D;

type Random = () => number;

const circle = (ctx: Brush, x: number, y: number, radius: number) => {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
};

const hardwood = (ctx: Brush, random: Random) => {
  for (let y = -5; y < 244; y += 6) {
    for (let x = -Math.floor(random() * 50); x < 403;) {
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

  ctx.fillStyle = "#1a2450";
  ctx.fillRect(0, 0, 400, 11);
  ctx.fillRect(0, 229, 400, 11);
  ctx.lineWidth = 2;

  for (const color of ["#1456ab", "#c34924"]) {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 11, 240);
    ctx.fillRect(8, 0, 192, 4);
    ctx.fillRect(8, 236, 192, 4);
    ctx.fillStyle = "#fae3b03c";
    ctx.beginPath();
    ctx.arc(HOOP.inset, 120, 94, -Math.PI / 2, Math.PI / 2);
    ctx.lineTo(11, 214);
    ctx.lineTo(11, 26);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#663828";
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.strokeStyle = "#fff4d9";
    ctx.fillRect(11, 87, 81, 66);
    ctx.strokeRect(11, 87, 81, 66);
    ctx.beginPath();
    ctx.arc(92, 120, 26, -Math.PI / 2, Math.PI / 2);
    ctx.strokeStyle = "#663828";
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(92, 120, 26, Math.PI / 2, Math.PI * 1.5);
    ctx.setLineDash([5, 5]);
    ctx.strokeStyle = "#fff4d9";
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(HOOP.inset, 120, HOOP.radius, -Math.PI / 2, Math.PI / 2);
    ctx.lineTo(HOOP.boardInset, 120 + HOOP.radius);
    ctx.moveTo(HOOP.boardInset, 120 - HOOP.radius);
    ctx.lineTo(HOOP.inset, 120 - HOOP.radius);
    ctx.stroke();

    for (const offset of [21, 38, 56, 73]) {
      ctx.fillStyle = "#663828";
      ctx.fillRect(offset, 81, 2.5, 5);
      ctx.fillRect(offset, 154, 2.5, 5);
    }

    ctx.fillStyle = "#290e2538";
    ctx.fillRect(2, 79, 16, 82);
    circle(ctx, HOOP.inset, 120, HOOP.radius);
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#43193459";
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.translate(400, 0);
    ctx.scale(-1, 1);
  }

  ctx.strokeStyle = "#fff4d9";
  ctx.strokeRect(11, 11, 378, 218);
  ctx.fillStyle = "#542f2a";
  ctx.fillRect(199, 12, 2, 216);
  circle(ctx, 200, 120, 35);
  ctx.fillStyle = "#19274b";
  ctx.fill();
  ctx.stroke();
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = "#f79d40";
  circle(ctx, 200, 120, 30);
  ctx.stroke();
  ctx.fillStyle = "#fff6d0";
  ctx.beginPath();
  ctx.moveTo(198, 97);
  ctx.lineTo(183, 123);
  ctx.lineTo(198, 123);
  ctx.lineTo(192, 144);
  ctx.lineTo(217, 116);
  ctx.lineTo(201, 116);
  ctx.lineTo(213, 97);
  ctx.fill();

  for (const x of [61, 94, 306, 339]) {
    const sheen = ctx.createLinearGradient(x - 14, 0, x + 14, 0);
    sheen.addColorStop(0, "#ffe7bf00");
    sheen.addColorStop(0.5, "#fff7db3d");
    sheen.addColorStop(1, "#ffe7bf00");
    ctx.fillStyle = sheen;
    ctx.fillRect(x - 14, 0, 28, 240);
  }
};

const sand = (ctx: Brush, random: Random) => {
  ctx.fillStyle = "#f5c77d";
  ctx.fillRect(-30, -30, 460, 300);
  ctx.fillStyle = "#ffdb9770";
  ctx.fillRect(13, 14, 374, 212);

  for (let i = 0; i < 2050; i += 1) {
    const x = Math.floor(random() * 446 - 23);
    const y = Math.floor(random() * 288 - 24);
    const span = Math.round(2 + random() * 7);
    ctx.fillStyle = "#c277403b";
    ctx.fillRect(x, y, span, 1);
    ctx.fillRect(x + span, y + 1, span / 2, 1);
    ctx.fillStyle = "#fff5c766";
    ctx.fillRect(x, y - 1, span, 1);
  }

  for (let i = 0; i < 1200; i += 1) {
    ctx.fillStyle = i % 2 ? "#9f604436" : "#fffee77d";
    ctx.fillRect(Math.floor(random() * 400), Math.floor(random() * 240), 1, 1);
  }

  for (const trim of ["#1764bb", "#ed5924"]) {
    ctx.beginPath();
    ctx.moveTo(NET_X, 14);
    ctx.lineTo(13, 14);
    ctx.lineTo(13, 226);
    ctx.lineTo(NET_X, 226);
    ctx.lineWidth = 5;
    ctx.strokeStyle = "#6d493f8e";
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.strokeStyle = trim;
    ctx.stroke();
    ctx.fillStyle = "#fff7d5";
    ctx.fillRect(11, 11, 8, 8);
    ctx.fillRect(11, 221, 8, 8);
    ctx.fillStyle = "#dfab6885";

    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.moveTo(128 + i * 8, 96);
      ctx.lineTo(131 + i * 8, 96);
      ctx.lineTo(148 + i * 8, 120);
      ctx.lineTo(131 + i * 8, 144);
      ctx.lineTo(128 + i * 8, 144);
      ctx.lineTo(145 + i * 8, 120);
      ctx.fill();
    }

    ctx.translate(400, 0);
    ctx.scale(-1, 1);
  }

  ctx.fillStyle = "#70525757";

  for (const z of [12, 223]) {
    ctx.save();
    ctx.translate(388, z);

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
  ctx.fillRect(NET_X - 12, 0, 10, 240);
  ctx.fillStyle = "#603c4d65";
  ctx.fillRect(NET_X - 12, 0, 1.8, 240);

  for (const z of [7, 233]) {
    circle(ctx, NET_X, z, 5.5);
    ctx.fill();
    ctx.fillRect(NET_X - 23, z - 2, 23, 4);
  }
};

export const paintCourt = (ctx: Brush, basketball: boolean, random: Random) => {
  ctx.fillStyle = basketball ? "#151633" : "#dbab66";
  ctx.fillRect(-30, -30, 460, 300);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(-1, -1, 402, 242, 30);
  ctx.clip();

  if (basketball) {
    hardwood(ctx, random);
  } else {
    sand(ctx, random);
  }

  ctx.strokeStyle = "#412c4e30";
  ctx.lineWidth = 13;
  ctx.beginPath();
  ctx.roundRect(-1, -1, 402, 242, 30);
  ctx.stroke();
  ctx.restore();
};

/** A colour as red, green and blue, 0–255. */
export type Rgb = readonly [number, number, number];

/** One round control as it is painted: its rim, its plate and what is on it. */
export interface Face {
  size: number;
  rim: Rgb;
  plate: Rgb;
  /** A ring gauge inside the rim, 0–1, or -1 for none. */
  gauge: number;
  gaugeOn: Rgb;
  /** How much of the face is lit, clockwise from the top: under 1 is a cooldown. */
  sweep: number;
  icon: readonly string[] | null;
  iconRgb: Rgb;
  pressed: boolean;
  flash: boolean;
}

export const EDGE: Rgb = [21, 21, 32];
export const PLATE: Rgb = [42, 40, 54];
export const SOCKET: Rgb = [30, 29, 45];
const LIP: Rgb = [86, 86, 100];
export const INK: Rgb = [255, 240, 200];
export const DIM: Rgb = [140, 132, 122];
export const HAZARD: Rgb = [244, 185, 58];
const WHITE: Rgb = [255, 255, 255];
const SHADOW = 2;
const RIM = 2;
const GAUGE = 3;
const SHADE = 0.7;
const BACK = 0.22;
const RIM_SHADE = 0.3;
const TURN = Math.PI * 2;

/** A `#rrggbb` colour as numbers. */
export const rgbOf: (css: string) => Rgb = (css) => {
  const hex = css.replace("#", "");
  const at = (i: number) => Number.parseInt(hex.slice(i, i + 2), 16) || 0;

  return [at(0), at(2), at(4)];
};

const mix: (p: Rgb, q: Rgb, k: number) => Rgb = (p, q, k) => [
  Math.round(p[0] + (q[0] - p[0]) * k),
  Math.round(p[1] + (q[1] - p[1]) * k),
  Math.round(p[2] + (q[2] - p[2]) * k),
];

const lit = (icon: readonly string[], x: number, y: number) => (icon[y] ?? "").charAt(x) === "#";

const iconTone = (face: Face, x: number, y: number, inner: number) => {
  const scale = Math.max(1, Math.floor((inner * 1.3) / 8));
  const from = Math.round(face.size / 2 - scale * 4);
  const ix = Math.floor((x - from) / scale);
  const iy = Math.floor((y - from) / scale);

  if (!face.icon || ix < 0 || ix >= 8 || iy < 0 || iy >= 8) {
    return null;
  }

  if (lit(face.icon, ix, iy)) {
    return face.iconRgb;
  }

  return lit(face.icon, ix, iy - 1) ? mix(face.plate, EDGE, 0.5) : null;
};

const faceTone = (face: Face, x: number, y: number, r: number, turn: number) => {
  const radius = face.size / 2;
  const inner = radius - RIM - (face.gauge >= 0 ? GAUGE + 1 : 0);
  const dy = y + 0.5 - radius;

  if (r > radius - RIM) {
    return face.sweep < 1 && turn <= face.sweep ? mix(HAZARD, EDGE, RIM_SHADE) : face.rim;
  }

  if (r > inner) {
    if (r <= inner + 1) {
      return EDGE;
    }

    return turn < face.gauge ? face.gaugeOn : SOCKET;
  }

  const plate = dy < 0 && r > inner - 1.5 ? LIP : face.plate;
  const tone = iconTone(face, x, y, inner) ?? plate;

  if (face.sweep < 1) {
    const gap = Math.min(Math.abs(turn - face.sweep), turn) * TURN * r;

    if (gap < 0.75 && r > 2) {
      return INK;
    }

    return turn > face.sweep ? mix(tone, EDGE, SHADE) : mix(tone, INK, BACK);
  }

  return tone;
};

const paint = (ctx: CanvasRenderingContext2D, face: Face) => {
  const { size } = face;
  const image = ctx.createImageData(size, size + SHADOW);
  const radius = size / 2;
  const drop = face.pressed ? 1 : 0;

  const put = (x: number, y: number, tone: Rgb, alpha: number) => {
    const at = (y * size + x) * 4;
    const [red, green, blue] = tone;
    image.data[at] = red;
    image.data[at + 1] = green;
    image.data[at + 2] = blue;
    image.data[at + 3] = alpha;
  };

  for (let pass = 0; pass < 2; pass += 1) {
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const dx = x + 0.5 - radius;
        const dy = y + 0.5 - radius;
        const r = Math.hypot(dx, dy);

        if (r <= radius) {
          if (pass === 0) {
            put(x, y + SHADOW, EDGE, 120);
          } else {
            const turn = (Math.atan2(dx, -dy) / TURN + 1) % 1;
            let tone = faceTone(face, x, y, r, turn);

            if (face.flash) {
              tone = mix(tone, WHITE, 0.65);
            } else if (face.pressed) {
              tone = mix(tone, WHITE, 0.32);
            }

            put(x, y + drop, tone, 255);
          }
        }
      }
    }
  }

  ctx.putImageData(image, 0, 0);
};

const ringOf = (ctx: CanvasRenderingContext2D, size: number, tone: Rgb, fill: number) => {
  const image = ctx.createImageData(size, size);
  const radius = size / 2;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const r = Math.hypot(x + 0.5 - radius, y + 0.5 - radius);

      if (r <= radius) {
        const at = (y * size + x) * 4;
        const edge = r > radius - RIM;
        image.data[at] = edge ? EDGE[0] : tone[0];
        image.data[at + 1] = edge ? EDGE[1] : tone[1];
        image.data[at + 2] = edge ? EDGE[2] : tone[2];
        image.data[at + 3] = edge ? 200 : fill;
      }
    }
  }

  ctx.putImageData(image, 0, 0);
};

/** One round control: a small canvas of art pixels, repainted only when what it shows changes. */
export class Dial {
  readonly canvas = document.createElement("canvas");
  private readonly ctx: CanvasRenderingContext2D | null;
  private key = "";
  private placed = "";

  constructor(parent: HTMLElement, name: string) {
    this.canvas.dataset.dial = name;
    this.canvas.hidden = true;
    this.ctx = this.canvas.getContext("2d");
    parent.append(this.canvas);
  }

  draw(face: Face, key: string) {
    const full = `${face.size}:${key}`;

    if (full !== this.key && this.ctx) {
      if (this.canvas.width !== face.size) {
        this.canvas.width = face.size;
        this.canvas.height = face.size + SHADOW;
      }

      this.key = full;
      paint(this.ctx, face);
    }
  }

  ring(size: number, tone: Rgb, fill: number, key: string) {
    const full = `${size}:${key}`;

    if (full !== this.key && this.ctx) {
      this.canvas.width = size;
      this.canvas.height = size;
      this.key = full;
      ringOf(this.ctx, size, tone, fill);
    }
  }

  /** Centre the dial on a point of the page; `unit` is one art pixel in page pixels. */
  place(x: number, y: number, unit: number, show: boolean) {
    const { canvas } = this;
    const left = Math.round(x - (canvas.width * unit) / 2);
    const top = Math.round(y - (canvas.width * unit) / 2);
    const placed = show ? `${left}:${top}:${unit}:${canvas.width}:${canvas.height}` : "";

    if (placed !== this.placed) {
      this.placed = placed;
      canvas.hidden = !show;
      canvas.style.width = `${canvas.width * unit}px`;
      canvas.style.height = `${canvas.height * unit}px`;
      canvas.style.transform = `translate(${left}px, ${top}px)`;
    }
  }

  pop() {
    this.canvas.dataset.pop = "0";
    requestAnimationFrame(() => {
      this.canvas.dataset.pop = "1";
    });
  }
}

import type Phaser from "phaser";
import { mix } from "../data/biomes.ts";

import type { BiomePalette } from "../data/biomes.ts";
import { canvasTexture, hash } from "./terrain.ts";

export const MARK_W = 136;
export const MARK_H = 170;
export const MARK_KINDS = 3;
const MONUMENT = MARK_KINDS;

const NONE = 0;
const INK = 1;
const BODY = 2;
const LIT = 3;
const EDGE = 4;
const GLOW = 5;

type Ramp = readonly [ink: number, body: number, lit: number, edge: number, glow: number];

class Sketch {
  readonly px = new Uint8Array(MARK_W * MARK_H);

  dot(x: number, up: number, tone: number) {
    const cx = Math.round(x);
    const cy = MARK_H - 1 - Math.round(up);

    if (cx >= 0 && cx < MARK_W && cy >= 0 && cy < MARK_H) {
      this.px[cy * MARK_W + cx] = tone;
    }
  }

  row(from: number, to: number, up: number, tone: number) {
    for (let x = Math.round(from); x <= Math.round(to); x += 1) {
      this.dot(x, up, tone);
    }
  }

  slab(x: number, up: number, w: number, h: number) {
    for (let y = 0; y < h; y += 1) {
      this.row(x, x + w - 1, up + y, y === h - 1 ? EDGE : BODY);

      if (y < h - 1) {
        this.row(x, x + w * 0.28, up + y, LIT);
        this.row(x + w * 0.78, x + w - 1, up + y, INK);
      }
    }
  }

  disc(x: number, up: number, r: number, tone: number) {
    for (let y = -r; y <= r; y += 1) {
      const half = Math.sqrt(Math.max(0, r * r - y * y));
      this.row(x - half, x + half, up + y, tone);
    }
  }
}

type Painter = (s: Sketch, kind: number) => void;

const MID = MARK_W / 2;

const stack = (s: Sketch, x: number, w: number, h: number, from = 0) => {
  for (let y = 0; y < h; y += 1) {
    const half = (w / 2) * (1 - (0.24 * y) / h);
    const band = y % 24 > 21;
    const cap = y > h - 7;
    const wide = half + (cap ? 3 : 0) + (band ? 1 : 0);
    s.row(x - wide, x + wide, from + y, band ? INK : BODY);
    s.row(x - wide, x - wide * 0.45, from + y, band ? BODY : LIT);
    s.row(x + wide * 0.5, x + wide, from + y, INK);
    s.dot(x - wide, from + y, band ? LIT : EDGE);
  }

  s.row(x - w * 0.38, x + w * 0.38, from + h, GLOW);
};

const pane = (s: Sketch, x: number, up: number) => {
  for (let y = -1; y < 8; y += 1) {
    s.row(x - 1, x + 4, up + y, INK);
  }

  for (let y = 0; y < 7; y += 1) {
    s.row(x, x + (y > 4 ? 2 : 3), up + y, GLOW);
  }
};

const oven = (s: Sketch, x: number, r: number, mouth: number) => {
  for (let y = 0; y < r; y += 1) {
    const half = Math.sqrt(r * r - y * y);
    s.row(x - half, x + half, y, y % 11 === 10 ? INK : BODY);
    s.row(x - half, x - half * 0.55, y, LIT);
    s.row(x + half * 0.6, x + half, y, INK);
    s.dot(x - half, y, EDGE);
  }

  for (let y = 0; y < mouth * 1.35; y += 1) {
    const arch = Math.sqrt(Math.max(0, mouth ** 2 - Math.max(0, y - mouth * 0.35) ** 2));
    s.row(x - arch - 3, x + arch + 3, y, INK);
  }

  for (let y = 0; y < mouth * 1.25; y += 1) {
    const arch = Math.sqrt(Math.max(0, mouth ** 2 - Math.max(0, y - mouth * 0.25) ** 2));
    s.row(x - arch, x + arch, y, GLOW);

    if (y % 5 === 4) {
      s.row(x - arch, x + arch, y, BODY);
    }
  }
};

const furnaces: Painter = (s, kind) => {
  if (kind === 0) {
    stack(s, MID + 24, 15, 98);
    stack(s, MID - 10, 24, 152);
    s.slab(MID - 40, 0, 84, 44);
    pane(s, MID - 26, 18);
    pane(s, MID - 6, 18);
    pane(s, MID + 14, 18);
  } else if (kind === 1) {
    stack(s, MID - 26, 18, 134);
    stack(s, MID + 26, 18, 112);
    s.slab(MID - 26, 74, 52, 8);
    s.slab(MID - 26, 52, 52, 5);
    s.slab(MID - 46, 0, 92, 28);
    pane(s, MID - 2, 9);
  } else if (kind === 2) {
    stack(s, MID, 16, 78, 40);
    oven(s, MID, 46, 14);
  } else {
    stack(s, MID - 46, 18, 146);
    stack(s, MID + 46, 18, 146);
    stack(s, MID, 20, 80, 52);
    oven(s, MID, 58, 24);
  }
};

const spire = (s: Sketch, x: number, w: number, h: number, lean: number) => {
  for (let y = 0; y < h; y += 1) {
    const k = y / h;
    const mid = x + lean * k;
    const half = (w / 2) * (k < 0.2 ? 0.72 + k * 1.4 : (1 - k) / 0.8);
    const crease = mid + half * 0.24;
    s.row(mid - half, mid + half, y, BODY);
    s.row(mid - half, crease, y, LIT);
    s.dot(mid - half, y, EDGE);
    s.dot(crease, y, EDGE);
    s.dot(mid + half, y, INK);
  }
};

const ice: Painter = (s, kind) => {
  if (kind === 0) {
    spire(s, MID - 42, 16, 50, -12);
    spire(s, MID + 34, 20, 84, 14);
    spire(s, MID - 20, 22, 104, -12);
    spire(s, MID + 6, 32, 158, 6);
  } else if (kind === 1) {
    spire(s, MID + 26, 26, 128, 10);
    spire(s, MID - 26, 30, 96, -16);
    spire(s, MID + 2, 18, 58, 0);
  } else if (kind === 2) {
    spire(s, MID - 40, 18, 62, -8);
    spire(s, MID + 38, 16, 48, 10);
    spire(s, MID - 14, 26, 88, -4);
    spire(s, MID + 16, 22, 70, 8);
  } else {
    spire(s, MID - 52, 18, 74, -12);
    spire(s, MID + 52, 18, 74, 12);
    spire(s, MID - 30, 24, 116, -10);
    spire(s, MID + 30, 24, 116, 10);
    spire(s, MID, 34, 164, 0);

    for (let y = 26; y < 112; y += 1) {
      const half = 2.4 * Math.sin(((y - 26) / 86) * Math.PI);
      s.row(MID - half, MID + half, y, GLOW);
    }
  }
};

const cap = (s: Sketch, x: number, h: number, r: number, lean: number) => {
  const thick = 3 + r * 0.13;

  for (let y = 0; y < h; y += 1) {
    const k = y / h;
    const mid = x + lean * Math.sin(k * 1.57);
    const half = thick * (1 + Math.max(0, 0.22 - k) * 3 + Math.max(0, k - 0.8) * 1.6);
    s.row(mid - half, mid + half, y, BODY);
    s.row(mid - half, mid - half * 0.4, y, LIT);
    s.row(mid + half * 0.4, mid + half, y, INK);
  }

  const top = x + lean;
  const tall = r * 0.68;

  for (let y = 0; y < 5; y += 1) {
    const half = r * (0.62 + y * 0.07);
    s.row(top - half, top + half, h - 6 + y, INK);
  }

  for (let y = 0; y < tall; y += 1) {
    const half = r * Math.sqrt(1 - (y / tall) ** 2);
    s.row(top - half, top + half, h - 1 + y, BODY);
    s.row(top - half, top - half * 0.2, h - 1 + y, LIT);
    s.row(top + half * 0.62, top + half, h - 1 + y, INK);
    s.row(top - half, top - half + 1, h - 1 + y, EDGE);
  }

  s.row(top - r * 0.3, top + r * 0.12, h - 1 + tall, EDGE);

  for (const [dx, dy, size] of [
    [-0.52, 0.2, 0.1],
    [-0.1, 0.42, 0.13],
    [0.38, 0.16, 0.09],
    [0.2, 0.36, 0.06],
  ] as const) {
    s.disc(top + r * dx, h + r * dy, Math.max(1, r * size), GLOW);
  }

  for (let i = -2; i <= 2; i += 1) {
    const at = top + i * r * 0.27;
    const drop = 5 + hash(at) * r * 0.35;

    for (let y = 0; y < drop; y += 2) {
      s.dot(at, h - 7 - y, y + 2 >= drop ? GLOW : BODY);
    }
  }
};

const fungus: Painter = (s, kind) => {
  if (kind === 0) {
    cap(s, MID + 36, 54, 20, 4);
    cap(s, MID - 6, 118, 48, -8);
  } else if (kind === 1) {
    cap(s, MID - 26, 126, 30, -6);
    cap(s, MID + 26, 84, 36, 6);
  } else if (kind === 2) {
    cap(s, MID - 36, 44, 20, -5);
    cap(s, MID + 32, 60, 24, 6);
    cap(s, MID, 82, 26, 0);
  } else {
    cap(s, MID - 48, 52, 18, -4);
    cap(s, MID + 48, 62, 18, 4);
    cap(s, MID, 118, 62, 0);
  }
};

const gate = (s: Sketch, r: number, thick: number) => {
  const up = r + 6;

  for (let y = -r; y <= r; y += 1) {
    for (let x = -r; x <= r; x += 1) {
      const d = Math.hypot(x, y);
      const turn = Math.atan2(y, x);

      if (d > r || d < r - thick || (turn > 0.42 && turn < 0.98)) {
        continue;
      }

      const lit = (-x + y) / r;
      let tone = lit > 0.55 ? LIT : BODY;

      if (d > r - 1.2) {
        tone = lit > 0 ? EDGE : BODY;
      } else if (d < r - thick + 1.6 || lit < -0.75) {
        tone = INK;
      } else if (Math.abs(d - (r - thick / 2)) < 1.4 && Math.floor((turn + 4) * 5) % 3 === 0) {
        tone = GLOW;
      }

      s.dot(MID + x, up + y, tone);
    }
  }

  s.slab(MID - r * 0.72, 0, r * 1.44, 7);
  s.slab(MID - r * 0.5, 7, r, 5);

  for (const [dx, dy, w] of [
    [0.98, 0.78, 9],
    [0.78, 1.04, 7],
    [1.12, 1.02, 5],
  ] as const) {
    s.slab(MID + r * dx - w, up + r * dy - w, w, w * 0.8);
  }
};

const shard = (s: Sketch, x: number, up: number, w: number, h: number) => {
  for (let y = 0; y < h; y += 1) {
    const k = y / h;
    const half = (w / 2) * Math.min(1, k * 3.4, (1 - k) * 5);
    s.row(x - half, x + half, up + y, BODY);
    s.row(x - half, x - half * 0.3, up + y, LIT);
    s.row(x + half * 0.5, x + half, up + y, INK);
    s.dot(x - half, up + y, EDGE);
  }

  for (let y = h * 0.34; y < h * 0.78; y += 6) {
    s.row(x - 1, x + 1, up + y, GLOW);
    s.row(x - 1, x + 1, up + y + 1, GLOW);
  }
};

const ruins: Painter = (s, kind) => {
  if (kind === 0) {
    gate(s, 46, 12);
  } else if (kind === 1) {
    shard(s, MID, 34, 26, 112);
    shard(s, MID - 34, 22, 12, 46);
    shard(s, MID + 34, 58, 12, 40);
    s.slab(MID - 26, 0, 52, 8);
    s.slab(MID - 16, 8, 32, 5);
  } else if (kind === 2) {
    s.slab(MID - 38, 0, 20, 62);
    s.slab(MID - 40, 74, 22, 30);
    s.slab(MID - 44, 114, 30, 8);
    s.slab(MID + 14, 0, 20, 40);
    s.slab(MID + 18, 54, 18, 16);
    s.slab(MID + 10, 88, 26, 7);
  } else {
    gate(s, 64, 15);
  }
};

interface Scene {
  paint: Painter;
  ramp: Ramp;
  hill: (a: number, x: number) => number;
}

const SCENES = new Map<string, Scene>([
  [
    "EMBERDEEP",
    {
      hill: (a) => 14 + Math.max(0, 1 - Math.abs(Math.sin(a * 1.5)) * 2.1) * 92,
      paint: furnaces,
      ramp: [0x17_0c_10, 0x3e_1f_20, 0x70_38_2c, 0xb4_62_40, 0xff_a2_3c],
    },
  ],
  [
    "FROSTVAULT",
    {
      hill: (a) => 16 + Math.abs((((a * 3.5) / Math.PI) % 2) - 1) * 74 + ((a * 11) % 1) * 12,
      paint: ice,
      ramp: [0x1c_2c_42, 0x47_68_88, 0x86_ae_cc, 0xd8_f0_ff, 0xb4_f4_ff],
    },
  ],
  [
    "VENOMHOLLOW",
    {
      hill: (a) => 22 + Math.sqrt(Math.abs(Math.sin(a * 4))) * 34,
      paint: fungus,
      ramp: [0x10_1a_12, 0x2c_44_28, 0x56_7c_3a, 0x9a_c0_4e, 0xd4_ff_6a],
    },
  ],
  [
    "VOIDSANCTUM",
    {
      hill: (a, x) => 12 + (Math.floor(x / 74) % 3) * 9 + Math.sin(a * 3) * 3,
      paint: ruins,
      ramp: [0x11_0b_20, 0x34_26_52, 0x5e_48_8c, 0xa0_82_d8, 0xe4_9c_ff],
    },
  ],
]);

const sketches = new Map<string, Sketch>();

const sketch = (name: string, kind: number) => {
  const key = `${name}:${kind}`;
  const made = sketches.get(key);

  if (made) {
    return made;
  }

  const s = new Sketch();
  SCENES.get(name)?.paint(s, kind);
  sketches.set(key, s);

  return s;
};

/** Whether a biome has built things of its own on the skyline, or only the forest. */
export const hasLandmarks = (pal: BiomePalette) => SCENES.has(pal.name);

const channels = (color: number) =>
  [Math.floor(color / 0x1_00_00), Math.floor(color / 0x1_00) % 256, color % 256] as const;

const ink = (scene: Phaser.Scene, key: string, s: Sketch, colorOf: (tone: number) => number) => {
  const texture = canvasTexture(scene, key, MARK_W, MARK_H);
  const image = texture.context.createImageData(MARK_W, MARK_H);

  for (const [i, tone] of s.px.entries()) {
    if (tone !== NONE) {
      const [r, g, b] = channels(colorOf(tone));
      image.data.set([r, g, b, 255], i * 4);
    }
  }

  texture.context.putImageData(image, 0, 0);
  texture.refresh();
};

export const markKey = (layer: number, kind: number, side: string) =>
  `lf-mark-${layer}-${kind}-${side}`;

export const monumentKey = (side: string) => `lf-monument-${side}`;

/** One landmark in the colours of its distance. */
export const paintMark = (
  scene: Phaser.Scene,
  pal: BiomePalette,
  at: { layer: number; kind: number; haze: number; depth: number },
  side: string,
) => {
  const made = SCENES.get(pal.name);

  if (made) {
    ink(scene, markKey(at.layer, at.kind, side), sketch(pal.name, at.kind), (tone) => {
      const plain = made.ramp[tone - 1] ?? 0;

      return mix(plain, at.haze, tone === GLOW ? at.depth * 0.55 : at.depth);
    });
  }
};

/** What stands over the shrine. */
export const paintMonument = (scene: Phaser.Scene, pal: BiomePalette, side: string) => {
  const made = SCENES.get(pal.name);

  if (made) {
    ink(scene, monumentKey(side), sketch(pal.name, MONUMENT), (tone) => made.ramp[tone - 1] ?? 0);
  }
};

/** A biome's far skyline in one flat tone: its own hills, and what was built on them. */
export const paintSkyline = (
  ctx: CanvasRenderingContext2D,
  name: string,
  layer: number,
  width: number,
  height: number,
) => {
  const made = SCENES.get(name);

  if (!made) {
    return false;
  }

  const lift = layer === 0 ? 1.35 : 0.72;

  const heightAt = (x: number) => {
    const a = ((x + layer * 211) / width) * Math.PI * 2;

    return Math.round((made.hill(a, x + layer * 37) * lift + 12) / 2) * 2;
  };

  for (let x = 0; x < width; x += 2) {
    const h = heightAt(x);
    ctx.fillRect(x, height - h, 2, h);
  }

  const every = layer === 0 ? 146 : 204;
  const shrink = layer === 0 ? 2 : 1.34;

  for (let i = 0; i * every + every / 2 < width; i += 1) {
    const at = Math.round(i * every + every * (0.2 + hash(i * 3.1 + layer * 9) * 0.5));
    const s = sketch(name, (i + layer) % MARK_KINDS);
    const foot = height - Math.max(8, heightAt(at) - 6);

    for (let y = 0; y < MARK_H / shrink; y += 1) {
      for (let x = 0; x < MARK_W / shrink; x += 1) {
        const from = Math.floor(y * shrink) * MARK_W + Math.floor(x * shrink);
        const tone = s.px[from] ?? NONE;

        if (tone !== NONE && tone !== GLOW) {
          ctx.fillRect(at + x - MARK_W / shrink / 2, foot - MARK_H / shrink + y, 1, 1);
        }
      }
    }
  }

  return true;
};

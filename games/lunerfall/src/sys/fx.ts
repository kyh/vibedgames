import type Phaser from "phaser";
import { Scenes } from "phaser";

import { COLORS, PIXEL_FONT } from "../config.ts";
import { SpritePool } from "./sprite-pool.ts";

const calmly = () => reducedMotion?.matches === true;

const mixLight = (color: number) =>
  [0x1_00_00, 0x1_00, 1].reduce(
    (sum, unit) => sum + Math.round((Math.floor(color / unit) % 256) / 2 + 127) * unit,
    0,
  );

const pools = new WeakMap<Phaser.Scene, SceneFx>();
const PARTICLES = 420;
const ECHOES = 40;
const SCORCHES = 36;
const LABELS = 20;

const reducedMotion =
  typeof window === "undefined" ? null : window.matchMedia("(prefers-reduced-motion: reduce)");

export const ensureGlow = (scene: Phaser.Scene) => {
  if (scene.textures.exists("fx-glow")) {
    return;
  }

  const R = 24;
  const g = scene.make.graphics({ x: 0, y: 0 });

  for (let i = R; i > 0; i -= 1) {
    g.fillStyle(0xff_ff_ff, 0.05 * Math.min(1, (R - i) / (R * 0.34)));
    g.fillCircle(R, R, i);
  }

  g.generateTexture("fx-glow", R * 2, R * 2);
  g.destroy();
};

const SLASH_R = 30;

const paintSlash = (scene: Phaser.Scene) => {
  const size = SLASH_R * 2 + 2;

  for (const [key, bite, fade] of [
    ["fx-slash", 11, 0.55],
    ["fx-slash-core", 5, 1],
  ] as const) {
    const texture = scene.textures.createCanvas(key, size, size);

    if (!texture) {
      continue;
    }

    const ctx = texture.context;

    for (let y = -SLASH_R; y <= SLASH_R; y += 1) {
      for (let x = -4; x <= SLASH_R; x += 1) {
        const outer = Math.hypot(x, y * 1.08);
        const inner = Math.hypot(x + bite, y);

        if (outer <= SLASH_R && inner > SLASH_R - 1) {
          const tip = Math.abs(y) / SLASH_R;
          ctx.fillStyle = `rgba(255,255,255,${(fade * (1 - tip ** 3)).toFixed(3)})`;
          ctx.fillRect(x + SLASH_R + 1, y + SLASH_R + 1, 1, 1);
        }
      }
    }

    texture.refresh();
  }
};

const STAR_R = 20;

const paintStar = (scene: Phaser.Scene) => {
  const size = STAR_R * 2 + 1;
  const texture = scene.textures.createCanvas("fx-star", size, size);

  if (!texture) {
    return;
  }

  texture.context.fillStyle = "#fff";

  for (let y = -STAR_R; y <= STAR_R; y += 1) {
    for (let x = -STAR_R; x <= STAR_R; x += 1) {
      const d = Math.hypot(x, y) / STAR_R;
      const point = Math.abs(Math.cos(Math.atan2(y, x) * 3.5 + 0.4)) ** 3;

      if (d < 0.24 + 0.76 * point) {
        texture.context.fillRect(x + STAR_R, y + STAR_R, 1, 1);
      }
    }
  }

  texture.refresh();
};

const paintScorch = (scene: Phaser.Scene) => {
  const texture = scene.textures.createCanvas("fx-scorch", 48, 5);

  if (!texture) {
    return;
  }

  const ctx = texture.context;

  for (let x = 0; x < 48; x += 1) {
    const edge = 1 - Math.abs(x - 23.5) / 24;
    const n = Math.sin(x * 7.31) * 0.5 + 0.5;
    ctx.fillStyle = `rgba(255,255,255,${(edge * (0.45 + n * 0.55)).toFixed(3)})`;
    ctx.fillRect(x, 0, 1, 1 + Math.floor(edge * n * 4));
  }

  texture.refresh();
};

export const ensureParticleTextures = (scene: Phaser.Scene) => {
  if (scene.textures.exists("fx-dot")) {
    return;
  }

  const g = scene.make.graphics({ x: 0, y: 0 });
  g.fillStyle(0xff_ff_ff).fillCircle(4, 4, 4).generateTexture("fx-dot", 8, 8);
  g.clear().fillStyle(0xff_ff_ff).fillRect(0, 0, 4, 2).generateTexture("fx-shard", 4, 2);
  g.clear().lineStyle(2, 0xff_ff_ff).strokeCircle(32, 32, 30).generateTexture("fx-ring", 64, 64);
  g.clear().fillStyle(0xff_ff_ff).fillRect(0, 0, 2, 2).generateTexture("fx-px", 2, 2);
  g.destroy();
  paintSlash(scene);
  paintScorch(scene);
  paintStar(scene);
};

interface LabelFx {
  text: Phaser.GameObjects.Text;
  age: number;
  x: number;
  y: number;
}

class SceneFx {
  readonly particles: SpritePool;
  readonly echoes: SpritePool;
  readonly scorches: SpritePool;
  private readonly labels: LabelFx[] = [];
  private nextLabel = 0;
  wordless = false;
  private readonly clock: Phaser.Time.Clock;

  constructor(scene: Phaser.Scene) {
    this.clock = scene.time;
    ensureGlow(scene);
    ensureParticleTextures(scene);
    this.particles = new SpritePool(scene, PARTICLES);
    this.echoes = new SpritePool(scene, ECHOES);
    this.scorches = new SpritePool(scene, SCORCHES);

    for (let i = 0; i < LABELS; i += 1) {
      this.labels.push({
        age: 600,
        text: scene.add
          .text(0, 0, "", {
            fontFamily: PIXEL_FONT,
            fontSize: "8px",
            stroke: "#0a0c11",
            strokeThickness: 2,
          })
          .setOrigin(0.5, 1)
          .setDepth(70)
          .setVisible(false)
          .setActive(false),
        x: 0,
        y: 0,
      });
    }

    scene.events.on(Scenes.Events.UPDATE, this.update, this);
    scene.events.once(Scenes.Events.SHUTDOWN, () => {
      scene.events.off(Scenes.Events.UPDATE, this.update, this);
      pools.delete(scene);
    });
  }

  private readonly update = (_time: number, delta: number) => {
    const ms = Math.max(0, delta) * this.clock.timeScale;
    this.particles.update(ms);
    this.scorches.update(ms);

    if (reducedMotion?.matches === true) {
      this.echoes.clear();
    } else {
      this.echoes.update(ms);
    }

    for (const s of this.labels) {
      if (s.age >= 600) {
        continue;
      }

      s.age += ms;

      if (s.age >= 600) {
        s.text.setVisible(false).setActive(false);
        continue;
      }

      const eased = 1 - (1 - s.age / 600) ** 2;
      s.text.setPosition(s.x, s.y - eased * 12).setAlpha(1 - eased);
    }
  };

  label(x: number, at: number, text: string, color: string) {
    if (this.wordless) {
      return;
    }

    let y = at;

    while (
      this.labels.some((s) => s.age < 350 && Math.abs(s.x - x) < 26 && Math.abs(s.y - y) < 9)
    ) {
      y -= 9;
    }

    const slot = this.labels.find((s) => s.age >= 600) ?? this.labels[this.nextLabel];

    if (!slot) {
      return;
    }

    this.nextLabel = (this.nextLabel + 1) % LABELS;
    slot.age = 0;
    slot.x = x;
    slot.y = y;
    slot.text
      .setText(text)
      .setColor(color)
      .setPosition(x, y)
      .setAlpha(1)
      .setVisible(true)
      .setActive(true);
  }

  clear() {
    this.particles.clear();
    this.echoes.clear();
    this.scorches.clear();

    for (const s of this.labels) {
      s.age = 600;
      s.text.setVisible(false).setActive(false);
    }
  }
}

const fx = (scene: Phaser.Scene) => {
  let pool = pools.get(scene);

  if (!pool) {
    pool = new SceneFx(scene);
    pools.set(scene, pool);
  }

  return pool;
};

/** For a film: nothing is written over the fight from here on. */
export const goWordless = (scene: Phaser.Scene) => {
  fx(scene).wordless = true;
};

/** Map change: hide every in-flight effect so nothing lingers over the new map. */
export const clearFx = (scene: Phaser.Scene) => {
  pools.get(scene)?.clear();
};

export const glow = (
  scene: Phaser.Scene,
  x: number,
  y: number,
  color: number,
  scale: number,
  ms: number,
  depth = 60,
) => {
  if (reducedMotion?.matches === true) {
    return;
  }

  fx(scene).particles.spawn(x, y, ms, { add: true, color, depth, end: 1.6, sx: scale });
};

export const hitSpark = (
  scene: Phaser.Scene,
  x: number,
  y: number,
  color: number = COLORS.teal,
  n = 6,
) => {
  glow(scene, x, y, color, 0.5, 150, 61);

  for (let i = 0; i < Math.min(n, 24); i += 1) {
    const a = Math.random() * Math.PI * 2;
    const sp = 12 + Math.random() * 26;
    fx(scene).particles.spawn(x, y, 160 + Math.random() * 150, {
      add: true,
      color,
      dx: Math.cos(a) * sp,
      dy: Math.sin(a) * sp,
      key: "fx-shard",
      rotation: a,
      sx: (2 + Math.random() * 3) / 4,
      sy: 1,
    });
  }

  fx(scene).particles.spawn(x, y, 100, {
    alpha: 0.85,
    depth: 62,
    end: 1.5,
    key: "fx-dot",
    sx: 0.65,
  });
};

export const impactRing = (
  scene: Phaser.Scene,
  x: number,
  y: number,
  color: number = COLORS.teal,
  r = 20,
) => {
  glow(scene, x, y, color, 0.7, 200, 62);
  fx(scene).particles.spawn(x, y, 300, {
    add: true,
    alpha: 0.9,
    color,
    depth: 62,
    ease: 3,
    end: 2.6,
    key: "fx-ring",
    sx: (r * 0.4) / 30,
  });
};

export const afterImage = (
  scene: Phaser.Scene,
  spr: Phaser.GameObjects.Sprite,
  color: number = COLORS.teal,
) => {
  if (reducedMotion?.matches === true) {
    return;
  }

  fx(scene)
    .echoes.spawn(spr.x, spr.y, 240, {
      add: true,
      alpha: 0.32,
      color,
      depth: spr.depth - 1,
      frame: spr.frame.name,
      key: spr.texture.key,
      sx: spr.scaleX,
      sy: spr.scaleY,
    })
    .setOrigin(spr.originX, spr.originY)
    .setFlipX(spr.flipX);
};

export const smoke = (
  scene: Phaser.Scene,
  x: number,
  y: number,
  vx: number,
  vy: number,
  size = 10,
  color = 0x7c_8a_a0,
) => {
  fx(scene).particles.spawn(x, y, 340 + Math.random() * 160, {
    alpha: 0.42,
    color,
    depth: 18,
    dx: vx,
    dy: vy,
    end: 2.1,
    sx: size / 48,
  });
};

export const wallSmoke = (scene: Phaser.Scene, x: number, y: number, side: number) => {
  for (let i = 0; i < 4; i += 1) {
    smoke(
      scene,
      x,
      y - i * 4,
      -side * (14 + Math.random() * 14),
      -8 + Math.random() * 14 - i * 2,
      8 + Math.random() * 6,
    );
  }
};

export const dust = (scene: Phaser.Scene, x: number, y: number) => {
  for (let i = -1; i <= 1; i += 2) {
    fx(scene).particles.spawn(x, y, 220, {
      alpha: 0.5,
      color: 0x9a_a6_b2,
      depth: 20,
      dx: i * (6 + Math.random() * 6),
      dy: -2,
      end: 0.4,
      key: "fx-dot",
      sx: 0.5,
    });
  }
};

/** One mote of a boss's own light, lifting off its body. */
export const smoulder = (scene: Phaser.Scene, x: number, y: number, color: number) => {
  if (reducedMotion?.matches === true) {
    return;
  }

  fx(scene).particles.spawn(x, y, 520 + Math.random() * 420, {
    add: true,
    alpha: 0.9,
    color,
    depth: 8,
    dx: (Math.random() - 0.5) * 14,
    dy: -18 - Math.random() * 22,
    end: 0.4,
    key: "fx-px",
    sx: 1 + Math.random(),
  });
};

export const landPuff = (scene: Phaser.Scene, x: number, y: number) => {
  for (let i = -1; i <= 1; i += 2) {
    for (let k = 0; k < 3; k += 1) {
      fx(scene).particles.spawn(x, y, 240 + Math.random() * 120, {
        alpha: 0.55,
        color: 0xae_b8_c4,
        depth: 20,
        dx: i * (8 + Math.random() * 12),
        dy: -Math.random() * 4,
        end: 0.3,
        key: "fx-dot",
        sx: (1 + Math.random() * 2) / 4,
      });
    }
  }
};

/** What an air jump kicks off from: a flat ripple of the hero's own light, and feathers shaken loose. */
export const featherPuff = (scene: Phaser.Scene, x: number, y: number, tint: number) => {
  for (const [wide, color, life] of [
    [24, tint, 320],
    [13, 0xf4_f7_fb, 200],
  ] as const) {
    fx(scene).particles.spawn(x, y + 2, life, {
      add: true,
      alpha: 1,
      color,
      depth: 62,
      ease: 2.4,
      end: 4,
      key: "fx-ring",
      sx: wide / 30 / 4,
      sy: (wide / 30 / 4) * 0.34,
    });
  }

  for (let i = -1; i <= 1; i += 2) {
    smoke(scene, x + i * 4, y + 2, i * (22 + Math.random() * 10), 12, 9);
  }

  for (let i = 0; i < 9; i += 1) {
    fx(scene).particles.spawn(x + (Math.random() - 0.5) * 16, y, 460 + Math.random() * 260, {
      alpha: 1,
      color: i % 2 === 0 ? 0xf4_f7_fb : tint,
      depth: 9,
      dx: (Math.random() - 0.5) * 46,
      dy: 14 + Math.random() * 26,
      key: "fx-px",
      spin: (Math.random() - 0.5) * 9,
      sx: 2,
      sy: 0.75,
    });
  }
};

/** A ring that opens to a true radius: the edge of the ring is the edge of the harm. */
export const shockRing = (scene: Phaser.Scene, x: number, y: number, r: number, color: number) => {
  fx(scene).particles.spawn(x, y, 340, {
    add: true,
    alpha: 0.95,
    color,
    depth: 62,
    ease: 2.4,
    end: 5,
    key: "fx-ring",
    sx: r / 30 / 5,
  });
};

const BEHIND_HERO = 9.5;

/** A small hot core, angular fragments, then slower normal-blend dust. */
export const explosion = (
  scene: Phaser.Scene,
  x: number,
  y: number,
  r: number,
  color: number = COLORS.magenta,
) => {
  glow(scene, x, y, color, r / 26, 240, BEHIND_HERO);
  fx(scene).particles.spawn(x, y, 130, {
    add: true,
    color: mixLight(color),
    depth: BEHIND_HERO,
    end: 0.35,
    key: "fx-star",
    rotation: Math.random() * Math.PI,
    spin: calmly() ? 0 : 5,
    sx: Math.min(1.5, r / 26),
  });
  impactRing(scene, x, y, color, r);
  hitSpark(scene, x, y, color, 14);

  for (let i = 0; i < 6; i += 1) {
    const a = (Math.PI * 2 * i) / 6;
    smoke(scene, x, y, Math.cos(a) * r * 0.65, Math.sin(a) * r * 0.35 - 8, r * 0.45, color);
  }
};

/** The blade's path as light: a crescent in the hero's colour with a white edge. */
export const slashArc = (
  scene: Phaser.Scene,
  x: number,
  y: number,
  facing: number,
  step: number,
  color: number,
  reach: number,
) => {
  const size = reach / SLASH_R;
  const up = step % 2 === 1;
  const lean = (up ? -0.45 : 0.4) * facing;
  const sweep = (up ? 7 : -7) * facing;

  for (const [key, tint, alpha, ms] of [
    ["fx-slash", color, 0.95, 190],
    ["fx-slash-core", 0xff_ff_ff, 0.9, 120],
  ] as const) {
    fx(scene)
      .particles.spawn(x + facing * reach * 0.1, y, ms, {
        add: true,
        alpha,
        color: tint,
        depth: 44,
        dx: facing * 7,
        ease: 1.6,
        end: 1.16,
        key,
        rotation: lean,
        spin: calmly() ? 0 : sweep,
        sx: size * (step === 3 ? 1.25 : 1.05),
        sy: size * (step === 3 ? 1.1 : 0.85),
      })
      .setFlipX(facing < 0);
  }
};

/** Sparks that leave along the blow, not in a neat circle. */
export const hitBurst = (
  scene: Phaser.Scene,
  x: number,
  y: number,
  dir: number,
  color: number,
  heavy: boolean,
) => {
  const n = heavy ? 13 : 7;
  glow(scene, x, y, color, heavy ? 1.1 : 0.7, 160, 61);

  for (let i = 0; i < n; i += 1) {
    const a = (Math.random() - 0.5) * 1.7 + (dir < 0 ? Math.PI : 0);
    const sp = (heavy ? 34 : 22) + Math.random() * (heavy ? 58 : 36);
    fx(scene).particles.spawn(x, y, 170 + Math.random() * 200, {
      add: true,
      color: i % 3 === 0 ? 0xff_ff_ff : color,
      depth: 61,
      dx: Math.cos(a) * sp,
      dy: Math.sin(a) * sp,
      end: 0.4,
      key: "fx-shard",
      rotation: a,
      sx: (4 + Math.random() * 6) / 4,
      sy: heavy ? 1 : 0.8,
    });
  }

  fx(scene).particles.spawn(x, y, 90, {
    alpha: 0.95,
    depth: 62,
    end: 0.2,
    key: "fx-shard",
    rotation: dir < 0 ? 0.5 : -0.5,
    sx: heavy ? 12 : 7,
    sy: heavy ? 1.6 : 1.1,
  });
};

/** Bits that fly, fall and spin: bone, bark, stone. */
export const debris = (
  scene: Phaser.Scene,
  x: number,
  y: number,
  color: number,
  n: number,
  dir = 0,
) => {
  for (let i = 0; i < n; i += 1) {
    const life = 420 + Math.random() * 320;
    fx(scene).particles.spawn(x + (Math.random() - 0.5) * 8, y, life, {
      color,
      depth: 21,
      dx: (dir * 60 + (Math.random() - 0.5) * 130) * (life / 1000),
      dy: -(70 + Math.random() * 130) * (life / 1000),
      gravity: 620,
      key: "fx-px",
      spin: (Math.random() - 0.5) * 22,
      sx: 0.75 + Math.random() * 1.25,
    });
  }
};

/** What leaves a body when it falls: embers that climb away in its colour. */
export const soulBurst = (scene: Phaser.Scene, x: number, y: number, color: number, dir = 0) => {
  impactRing(scene, x, y, color, 24);
  debris(scene, x, y, 0x14_19_22, 8, dir);

  for (let i = 0; i < 10; i += 1) {
    fx(scene).particles.spawn(
      x + (Math.random() - 0.5) * 16,
      y + (Math.random() - 0.3) * 14,
      480 + Math.random() * 520,
      {
        add: true,
        alpha: 0.9,
        color,
        depth: 60,
        dx: (Math.random() - 0.5) * 22 + dir * 10,
        dy: -22 - Math.random() * 38,
        ease: 1.4,
        end: 0.2,
        key: "fx-px",
        sx: 1 + Math.random(),
      },
    );
  }
};

/** A hero's last light: two rings, a thin shaft to the sky, and shards of their colour thrown wide. */
export const lastLight = (scene: Phaser.Scene, x: number, y: number, color: number) => {
  impactRing(scene, x, y - 12, 0xff_ff_ff, 34);
  shockRing(scene, x, y - 12, 74, color);

  for (let i = 0; i < 20; i += 1) {
    const turn = (i / 20) * Math.PI * 2;
    const reach = 34 + Math.random() * 46;
    fx(scene).particles.spawn(x, y - 12, 620 + Math.random() * 380, {
      add: true,
      alpha: 1,
      color: i % 3 === 0 ? 0xff_ff_ff : color,
      depth: 61,
      dx: Math.cos(turn) * reach,
      dy: Math.sin(turn) * reach - 10,
      ease: 3,
      end: 0.3,
      key: "fx-px",
      sx: 1.6 + Math.random() * 1.4,
    });
  }

  const shaft = scene.add
    .rectangle(x, y, 5, 300, color)
    .setOrigin(0.5, 1)
    .setDepth(59)
    .setBlendMode("ADD");

  scene.tweens.add({
    alpha: 0,
    duration: 1000,
    ease: "Quad.easeIn",
    onComplete: () => {
      shaft.destroy();
    },
    scaleX: 0.2,
    targets: shaft,
  });

  scene.time.delayedCall(260, () => {
    shockRing(scene, x, y - 12, 110, color);
    soulBurst(scene, x, y - 10, color);
  });
};

/** A burn the fight leaves on the floor for a while. */
export const scorch = (scene: Phaser.Scene, x: number, y: number, width: number, color: number) => {
  fx(scene)
    .scorches.spawn(x, y, 9000, {
      alpha: 0.75,
      color: 0x05_07_0b,
      depth: 1,
      ease: 0.6,
      key: "fx-scorch",
      sx: width / 48,
      sy: 1,
    })
    .setOrigin(0.5, 0);
  fx(scene)
    .scorches.spawn(x, y, 1500, {
      add: true,
      alpha: 0.8,
      color,
      depth: 2,
      ease: 1,
      key: "fx-scorch",
      sx: (width * 0.8) / 48,
      sy: 0.6,
    })
    .setOrigin(0.5, 0);
};

/** A jagged arc between two points. */
export const lightning = (
  scene: Phaser.Scene,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: number,
) => {
  const length = Math.hypot(x1 - x0, y1 - y0);
  const n = Math.max(3, Math.min(12, Math.round(length / 12)));
  let px = x0;
  let py = y0;

  for (let i = 1; i <= n; i += 1) {
    const k = i / n;
    const off = i === n ? 0 : (Math.random() - 0.5) * 16;
    const nx = x0 + (x1 - x0) * k - ((y1 - y0) / length) * off;
    const ny = y0 + (y1 - y0) * k + ((x1 - x0) / length) * off;
    const seg = Math.hypot(nx - px, ny - py);

    for (const [tint, thick, ms] of [
      [color, 1.5, 230],
      [0xff_ff_ff, 0.6, 130],
    ] as const) {
      fx(scene).particles.spawn((px + nx) / 2, (py + ny) / 2, ms, {
        add: true,
        color: tint,
        depth: 63,
        ease: 1,
        key: "fx-shard",
        rotation: Math.atan2(ny - py, nx - px),
        sx: seg / 4,
        sy: thick,
      });
    }

    px = nx;
    py = ny;
  }

  glow(scene, x1, y1, color, 0.8, 200, 62);
};

/** A dive hits the ground: the floor answers outward both ways. */
export const groundShock = (
  scene: Phaser.Scene,
  x: number,
  y: number,
  reach: number,
  color: number,
) => {
  glow(scene, x, y - 4, color, reach / 22, 260, 61);
  scorch(scene, x, y, reach * 1.2, color);
  debris(scene, x, y - 2, 0x2a_33_40, 10);

  for (let i = -5; i <= 5; i += 1) {
    if (i === 0) {
      continue;
    }

    const at = i / 5;
    fx(scene)
      .particles.spawn(x + at * reach, y, 200 + Math.random() * 90, {
        add: true,
        alpha: 0.9,
        color: Math.abs(i) === 5 ? 0xff_ff_ff : color,
        depth: 43,
        dy: -6,
        ease: 1.6,
        end: 0.4,
        key: "fx-px",
        sx: 1.5,
        sy: 4 + (1 - Math.abs(at)) * 9,
        wait: Math.abs(at) * 80,
      })
      .setOrigin(0.5, 1);
    smoke(scene, x + at * reach * 0.5, y - 3, Math.sign(i) * (16 + reach * 0.4), -6, 10);
  }
};

/** Speed lines above a falling blade. */
export const diveTrail = (scene: Phaser.Scene, x: number, y: number, color: number) => {
  for (let i = 0; i < 2; i += 1) {
    fx(scene).particles.spawn(x + (Math.random() - 0.5) * 14, y - 22, 170, {
      add: true,
      alpha: 0.8,
      color: i === 0 ? color : 0xff_ff_ff,
      depth: 9,
      dy: -12,
      end: 0.4,
      key: "fx-px",
      sx: 0.6,
      sy: 9 + Math.random() * 8,
    });
  }
};

/** One link of the light a dash drags behind it. */
export const ribbon = (
  scene: Phaser.Scene,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: number,
) => {
  const seg = Math.hypot(x1 - x0, y1 - y0);

  if (seg < 1 || seg > 60) {
    return;
  }

  for (const [thick, alpha, tint] of [
    [5, 0.4, color],
    [1.5, 0.8, 0xff_ff_ff],
  ] as const) {
    fx(scene).particles.spawn((x0 + x1) / 2, (y0 + y1) / 2, 230, {
      add: true,
      alpha,
      color: tint,
      depth: 8,
      end: 1,
      key: "fx-shard",
      rotation: Math.atan2(y1 - y0, x1 - x0),
      sx: (seg + 2) / 4,
      sy: thick / 2,
    });
  }
};

/** The glint before a blow: two crossed rays over the one about to strike. */
export const tell = (scene: Phaser.Scene, x: number, y: number, color: number) => {
  glow(scene, x, y, color, 0.6, 260, 60);

  for (const [turn, length] of [
    [0, 5],
    [Math.PI / 2, 3],
  ] as const) {
    fx(scene).particles.spawn(x, y, 220, {
      add: true,
      color: 0xff_ff_ff,
      depth: 61,
      ease: 1,
      end: 0.1,
      key: "fx-shard",
      rotation: turn,
      sx: length,
      sy: 0.7,
    });
  }
};

/** Motes drawn into a point: something is about to come through. */
export const gather = (scene: Phaser.Scene, x: number, y: number, color: number, r: number) => {
  const a = Math.random() * Math.PI * 2;
  fx(scene).particles.spawn(x + Math.cos(a) * r, y + Math.sin(a) * r, 320, {
    add: true,
    alpha: 0.9,
    color,
    depth: 45,
    dx: -Math.cos(a) * r,
    dy: -Math.sin(a) * r,
    ease: 0.7,
    end: 0.4,
    key: "fx-px",
    sx: 1 + Math.random(),
  });
};

export const sparkle = (scene: Phaser.Scene, x: number, y: number, color: number, n = 4) => {
  for (let i = 0; i < n; i += 1) {
    fx(scene).particles.spawn(x, y, 260 + Math.random() * 180, {
      add: true,
      color,
      depth: 61,
      dx: (Math.random() - 0.5) * 26,
      dy: -8 - Math.random() * 18,
      end: 0.2,
      key: "fx-px",
      sx: 1 + Math.random() * 0.8,
    });
  }
};

/** Fire off the back of a falling piece of moon. */
export const cometTail = (scene: Phaser.Scene, x: number, y: number, color: number) => {
  for (let i = 0; i < 2; i += 1) {
    fx(scene).particles.spawn(x + (Math.random() - 0.5) * 8, y - 6, 380 + Math.random() * 240, {
      add: true,
      alpha: 0.75,
      color: Math.random() < 0.35 ? 0xff_ff_ff : color,
      depth: 46,
      dx: 12 + Math.random() * 12,
      dy: -34 - Math.random() * 30,
      end: 0.15,
      sx: 0.28 + Math.random() * 0.22,
    });
  }
};

/** The red line an arrow leaves in the air behind it. */
export const arrowStreak = (scene: Phaser.Scene, x: number, y: number, turn: number) => {
  fx(scene).particles.spawn(x, y, 170, {
    add: true,
    alpha: 0.6,
    color: 0xff_4d_6d,
    depth: 39,
    end: 0.2,
    key: "fx-shard",
    rotation: turn,
    sx: 3,
    sy: 0.7,
  });
};

/** One dot of a line in the air: where a blow is about to go. */
export const aimDot = (scene: Phaser.Scene, x: number, y: number, color: number) => {
  fx(scene).particles.spawn(x, y, 90, {
    add: true,
    alpha: 0.85,
    color,
    depth: 45,
    end: 1,
    key: "fx-px",
    sx: 1,
  });
};

export const popText = (
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  color = "#f4f7fb",
) => {
  fx(scene).label(x, y, text, color);
};

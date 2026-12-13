import type Phaser from "phaser";
import { DEPTH, TILE } from "../config";
import type { Season } from "../data/calendar";
import type { Weather } from "../systems/weather";
import type { World } from "../world/world";
import { SeasonalTrees } from "./seasonal-trees";
import { CELL } from "../world/worldmap";
import { AMBIENT_ATLAS, prepareAmbientPixels } from "./ambient-pixels";
import { ValleyWildlife } from "./valley-wildlife";

type Mood = "rain" | "storm" | "snow" | "petals" | "leaves" | "fireflies" | "clear";
type ActiveMood = Exclude<Mood, "clear">;
type View = Phaser.Geom.Rectangle;
type FarmScene = Phaser.Scene & {
  player: Phaser.GameObjects.Sprite;
  world: World;
  objSprites: ReadonlyMap<number, Phaser.GameObjects.Sprite>;
};

interface Mote {
  image: Phaser.GameObjects.Image;
  age: number;
  life: number;
  vx: number;
  vy: number;
  phase: number;
}

interface MoodStyle {
  rate: number;
  life: number;
  vy: number;
  vx: number;
  frame: string;
  colors: number[];
  alpha: number;
}

const MOOD_STYLE: Record<ActiveMood, MoodStyle> = {
  fireflies: {
    alpha: 0.87,
    colors: [0xff_f1_71, 0xeb_ff_8e],
    frame: "glow",
    life: 6,
    rate: 2.2,
    vx: -2,
    vy: -2,
  },
  leaves: {
    alpha: 0.85,
    colors: [0xf1_88_35, 0xfb_cb_62, 0xdf_66_30],
    frame: "leaf",
    life: 6,
    rate: 2.7,
    vx: -9,
    vy: 8,
  },
  petals: {
    alpha: 0.78,
    colors: [0xff_b5_cc, 0xff_f6_d6, 0xff_dc_e6],
    frame: "petal",
    life: 6,
    rate: 2.5,
    vx: -6,
    vy: 5,
  },
  rain: { alpha: 0.42, colors: [0xc6_e7_ff], frame: "streak", life: 0, rate: 66, vx: -45, vy: 190 },
  snow: { alpha: 0.82, colors: [0xf3_f9_ff], frame: "flake", life: 8, rate: 7, vx: -7, vy: 16 },
  storm: {
    alpha: 0.5,
    colors: [0xd9_ef_ff],
    frame: "streak",
    life: 0,
    rate: 98,
    vx: -100,
    vy: 238,
  },
};

const moodFor = (weather: Weather, season: Season, timeMin: number): Mood => {
  if (weather !== "sunny") {
    return weather;
  }
  if (season === "fall") {
    return "leaves";
  }
  if (timeMin >= 18 * 60 && (season === "spring" || season === "summer")) {
    return "fireflies";
  }
  return season === "spring" ? "petals" : "clear";
};

const pool = (scene: Phaser.Scene, count: number, depth: number): Mote[] =>
  Array.from({ length: count }, () => ({
    age: 0,
    image: scene.add.image(0, 0, AMBIENT_ATLAS, "speck").setDepth(depth).setVisible(false),
    life: 1,
    phase: 0,
    vx: 0,
    vy: 0,
  }));

/** World-space weather and water effects. Both pools are fixed; the scene owns
 * their display objects and destroys them on restart, including mine trips. */
export class FarmAmbience {
  private readonly scene: FarmScene;
  private readonly motes: Mote[];
  private readonly surface: Mote[];
  private readonly wildlife: ValleyWildlife;
  private readonly trees = new SeasonalTrees();
  private readonly motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  private mood: Mood = "clear";
  private reduced = false;
  private cursor = 0;
  private waterCursor = 0;
  private acc = 0;
  private glints = 0;
  private rng = 0x71_64_ac_9d;

  constructor(scene: FarmScene) {
    this.scene = scene;
    prepareAmbientPixels(scene);
    this.motes = pool(scene, 96, DEPTH.particles - 1);
    this.surface = pool(scene, 16, DEPTH.highlight - 0.1);
    this.wildlife = new ValleyWildlife(scene);
  }

  private random(): number {
    // Decoration cannot consume Math.random calls used by yields and fishing.
    // oxlint-disable-next-line no-bitwise -- uint32 wrap for the LCG
    this.rng = (Math.imul(this.rng, 1_664_525) + 1_013_904_223) >>> 0;
    return this.rng / 4_294_967_296;
  }

  update(dt: number, weather: Weather, season: Season, timeMin: number): void {
    const view = this.scene.cameras.main.worldView;
    if (view.width <= 0 || view.height <= 0) {
      return;
    }
    this.trees.update(this.scene, this.scene.objSprites, season);
    const reduced = this.motion.matches;
    this.wildlife.update(dt, view, season, weather, timeMin, reduced);
    const mood = reduced ? "clear" : moodFor(weather, season, timeMin);
    if (mood !== this.mood || reduced !== this.reduced) {
      this.mood = mood;
      this.reduced = reduced;
      this.acc = 0;
      for (const mote of this.motes) {
        mote.image.setVisible(false);
      }
      for (const mote of this.surface) {
        mote.image.setVisible(false);
      }
    }
    if (reduced) {
      return;
    }
    // Scale precipitation with visible area, capping the load for ultrawide
    // views. A phone should never get a desktop screen's worth of rain.
    const area = Math.min(1.45, (view.width * view.height) / 85_000);
    if (mood !== "clear") {
      this.spawn(dt * area, mood, view);
      this.advance(dt, mood, view);
    }
    if (weather === "sunny" && timeMin < 18 * 60) {
      this.glints += dt * area * 15;
      while (this.glints >= 1) {
        this.glints -= 1;
        this.touchWater(
          view.x + view.width * this.random(),
          view.y + view.height * this.random(),
          true,
        );
      }
    }
    for (const mote of this.surface) {
      if (!mote.image.visible) {
        continue;
      }
      mote.age += dt;
      const t = Math.min(1, mote.age / mote.life);
      const pulse = Math.sin(t * Math.PI);
      const glint = mote.image.frame.name === "gleam";
      mote.image.setScale(glint ? 0.5 + pulse * 0.5 : 0.25 + t * 0.9).setAlpha(pulse * 0.68);
      if (t === 1) {
        mote.image.setVisible(false);
      }
    }
  }

  private touchWater(x: number, y: number, sunny: boolean): void {
    const k = this.scene.world.cellKind(Math.floor(x / TILE), Math.floor(y / TILE));
    if (k !== CELL.water && k !== CELL.void) {
      return;
    }
    // The largest ring is 13×6 pixels. Test its perimeter so rings cannot
    // cross a riverbank, jetty or plank even if their centre lands in water.
    if (
      this.scene.world.cellKind(Math.floor((x - 7) / TILE), Math.floor((y - 3) / TILE)) !== k ||
      this.scene.world.cellKind(Math.floor((x + 7) / TILE), Math.floor((y - 3) / TILE)) !== k ||
      this.scene.world.cellKind(Math.floor((x - 7) / TILE), Math.floor((y + 3) / TILE)) !== k ||
      this.scene.world.cellKind(Math.floor((x + 7) / TILE), Math.floor((y + 3) / TILE)) !== k
    ) {
      return;
    }
    const mote = this.surface[this.waterCursor];
    this.waterCursor = (this.waterCursor + 1) % this.surface.length;
    if (!mote) {
      return;
    }
    const glint = sunny && this.random() < 0.65;
    const frame = k === CELL.void ? "wake" : "ring";
    mote.age = 0;
    mote.life = sunny ? 1.25 : 0.45;
    mote.image
      .setPosition(Math.round(x), Math.round(y))
      .setFrame(glint ? "gleam" : frame)
      .setVisible(true)
      .setTint(glint ? 0xff_fa_c9 : 0xca_f2_ff);
  }

  private spawn(dt: number, mood: ActiveMood, view: View): void {
    const style = MOOD_STYLE[mood];
    const rain = style.frame === "streak";
    this.acc += dt * style.rate;
    while (this.acc >= 1) {
      this.acc -= 1;
      const mote = this.motes[this.cursor];
      this.cursor = (this.cursor + 1) % this.motes.length;
      if (!mote) {
        continue;
      }
      mote.age = 0;
      mote.life = rain ? (view.height * this.random() + 5) / style.vy : style.life;
      mote.vx = style.vx * (0.8 + this.random() * 0.4);
      mote.vy = style.vy;
      mote.phase = this.random() * Math.PI * 2;
      const color = style.colors[Math.floor(this.random() * style.colors.length)];
      const target = view.x + this.random() * view.width;
      const size = mood === "snow" ? 0.45 + this.random() * 0.5 : 1;
      mote.image
        .setFrame(style.frame)
        .setScale(size)
        .setTint(color)
        .setPosition(
          rain ? target - mote.vx * mote.life : target,
          rain ? view.y - 5 : view.y + view.height * this.random(),
        )
        .setRotation(rain ? Math.atan2(-mote.vx, mote.vy) : 0)
        .setAlpha(0)
        .setVisible(true);
    }
  }

  private advance(dt: number, mood: ActiveMood, view: View): void {
    const style = MOOD_STYLE[mood];
    const rain = style.frame === "streak";
    const { player } = this.scene;
    for (const mote of this.motes) {
      const { image } = mote;
      if (!image.visible) {
        continue;
      }
      mote.age += dt;
      const flutter = Math.sin(mote.age * 3 + mote.phase);
      image.x += (mote.vx + (rain ? 0 : flutter * 6)) * dt;
      image.y += mote.vy * dt;
      if (mote.age >= mote.life) {
        if (rain) {
          this.touchWater(image.x, image.y, false);
        }
        image.setVisible(false);
        continue;
      }
      if (image.x < view.x - 20 || image.y > view.bottom + 12) {
        image.setVisible(false);
        continue;
      }
      if (mood === "leaves" || mood === "petals") {
        image.rotation = mote.phase + 0.9 * mote.age;
        image.scaleX = 0.4 + Math.abs(flutter) * 0.6;
      }
      const nearFace = Math.abs(player.x - image.x) < 10 && Math.abs(player.y - 11 - image.y) < 16;
      const glow = mood === "fireflies" ? 0.58 + flutter * 0.38 : 1;
      const fade = rain ? 1 : Math.min(1, mote.age * 3, (mote.life - mote.age) * 2);
      image.setAlpha(nearFace ? 0 : fade * style.alpha * glow);
    }
  }
}

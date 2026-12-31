import { isCoarsePointer } from "@repo/embed";
import type Phaser from "phaser";
import type { Scene } from "phaser";

import { BASE_H, BASE_W, PIXEL_FONT } from "../config.ts";
import { canvasTexture, css } from "../render/terrain.ts";
import type { RunState } from "../state/run-state.ts";
import { gameInset, REDUCED_MOTION } from "../sys/screen.ts";
import type { SceneHooks } from "./scene-hooks.ts";

export type BannerKind = "status" | "objective" | "arrival" | "payoff" | "critical" | "connecting";

const BANNER_PRIORITY = {
  arrival: 2,
  connecting: 4,
  critical: 4,
  objective: 1,
  payoff: 3,
  status: 0,
} satisfies Record<BannerKind, number>;

const BANNER_COLORS = {
  arrival: "#ffd15c",
  connecting: "#34e5c8",
  critical: "#f4f7fb",
  objective: "#34e5c8",
  payoff: "#ffd15c",
  status: "#34e5c8",
} satisfies Record<BannerKind, string>;

const ROW = 44;
const LOW_ROW = BASE_H - (BASE_H < 240 ? 40 : 46);
const BY_THUMBS = 400;
const THUMBS = 104;
const FOOT = 5;
const CRITICAL_ROW = 64;
const THIN = 0.2;
const SLOWED = 0.4;
const LEGIBLE = 0.6;
const THIN_IN = 18;
const THIN_OUT = 5;
const LOW = new Set<BannerKind>(["arrival", "objective", "status"]);

const PLATE = "lf-plate";

const plateTexture = (scene: Scene) => {
  if (!scene.textures.exists(PLATE)) {
    const texture = canvasTexture(scene, PLATE, 64, 1);

    for (let x = 0; x < 64; x += 1) {
      const edge = Math.min(1, Math.min(x, 63 - x) / 14);
      texture.context.fillStyle = css(0x05_07_0b, 0.62 * edge);
      texture.context.fillRect(x, 0, 1, 1);
    }

    texture.refresh();
  }

  return PLATE;
};

interface BannerEntry {
  kind: BannerKind;
  text: string;
  hold: number;
  age: number;
  read: number;
}

interface PendingObjective {
  text: string;
  hold: number;
  remaining: number;
}

export interface BannerHudDeps {
  scene: Scene;
  run: RunState;
  hooks: SceneHooks;
}

export class BannerHud {
  private readonly scene: Scene;
  private readonly run: RunState;
  private readonly hooks: SceneHooks;
  /** The line itself, with a smaller one under it; one block, never two. */
  text!: Phaser.GameObjects.Text;
  sub!: Phaser.GameObjects.Text;
  plate!: Phaser.GameObjects.Image;
  private shown = true;
  /** Says nothing at all, not even what a player must know: for a filmed shot. */
  quiet = false;
  private span = { bottom: 0, left: 0, right: 0, top: 0 };
  private ink = 1;
  active: BannerEntry | null = null;
  pending: PendingObjective | null = null;

  constructor(deps: BannerHudDeps) {
    this.scene = deps.scene;
    this.run = deps.run;
    this.hooks = deps.hooks;
  }

  mount() {
    this.plate = this.scene.add
      .image(BASE_W / 2, ROW, plateTexture(this.scene))
      .setOrigin(0.5, 0)
      .setScrollFactor(0)
      .setDepth(100)
      .setAlpha(0);
    this.text = this.line(16, "#34e5c8");
    this.sub = this.line(8, "#d8dee6");
  }

  private line(size: 8 | 16, color: string) {
    return this.scene.add
      .text(BASE_W / 2, ROW, "", {
        color,
        fontFamily: PIXEL_FONT,
        fontSize: `${size}px`,
        lineSpacing: 4,
        stroke: "#05070b",
        strokeThickness: size === 16 ? 3 : 2,
      })
      .setOrigin(0.5, 0)
      .setScrollFactor(0)
      .setDepth(101)
      .setAlpha(0);
  }

  /** Room for something else in the same place: a relic's card, an open build. */
  setShown(shown: boolean) {
    this.shown = shown;
    this.text.setVisible(shown);
    this.sub.setVisible(shown);
    this.plate.setVisible(shown);
  }

  show(text: string, ms: number, kind: BannerKind) {
    if (this.quiet) {
      return;
    }

    if (
      kind !== "critical" &&
      kind !== "connecting" &&
      (this.run.state === "dead" || this.run.downed || this.run.downedNet)
    ) {
      return;
    }

    const { active } = this;

    if (active?.kind === kind && active.text === text) {
      return;
    }

    if (active && BANNER_PRIORITY[kind] < BANNER_PRIORITY[active.kind]) {
      if (kind === "objective" && (active.kind === "arrival" || active.kind === "payoff")) {
        this.pending = { hold: ms, remaining: 3600, text };
      }

      return;
    }

    if (kind === "critical" || kind === "connecting" || kind === "objective") {
      this.pending = null;
    }

    this.begin({ age: 0, read: 0, hold: ms, kind, text });
  }

  private begin(entry: BannerEntry) {
    this.active = entry;
    const [head = "", ...rest] = entry.text.split("\n");
    const pin = this.hooks.pinScale();
    const top = entry.kind === "critical" ? CRITICAL_ROW : ROW;
    const wantsLow = LOW.has(entry.kind);
    const free = isCoarsePointer() && BASE_W < BY_THUMBS && wantsLow ? BASE_W - THUMBS : BASE_W;
    const x = free / 2;
    this.text
      .setText(head)
      .setFontSize(entry.kind === "status" ? 8 : 16)
      .setWordWrapWidth(free - (free < BASE_W ? 16 : 36), true)
      .setAlign("center")
      .setColor(BANNER_COLORS[entry.kind])
      .setAlpha(1)
      .setX((x - BASE_W / 2) * pin + BASE_W / 2)
      .setScale(pin);
    this.sub
      .setText(rest.join("\n"))
      .setWordWrapWidth(free - (free < BASE_W ? 16 : 60), true)
      .setAlign("center")
      .setAlpha(rest.length > 0 ? 1 : 0)
      .setX(this.text.x)
      .setScale(pin);

    const tall = this.text.height + (rest.length > 0 ? this.sub.height + 3 : 0);
    const foot = BASE_H - gameInset(this.scene).bottom;
    const lowRow = Math.min(foot - (BASE_H - LOW_ROW), foot - FOOT - tall);
    const half = Math.max(this.text.width, this.sub.width) / 2;
    const blocked = (at: number) => this.hooks.occupied(x - half, at, x + half, at + tall + 7);
    const [first, other] = wantsLow ? [lowRow, top] : [top, lowRow];
    const swap = entry.kind !== "critical" && blocked(first) && !blocked(other);
    const row = swap ? other : first;
    this.span = { bottom: row + tall, left: x - half, right: x + half, top: row };
    this.ink = 1;
    const y = (row - BASE_H / 2) * pin + BASE_H / 2;
    this.text.setY(y);
    this.sub.setY(y + (this.text.height + 3) * pin);
    this.back(this.text.alpha);
    this.setShown(this.shown || entry.kind === "critical");
  }

  private back(alpha: number) {
    const { plate, sub, text } = this;
    const under = sub.text === "" ? 0 : sub.height + 3;
    const wide = Math.max(text.width, sub.text === "" ? 0 : sub.width);
    const pin = this.hooks.pinScale();
    plate
      .setDisplaySize((wide + 56) * pin, (text.height + under + 8) * pin)
      .setPosition(text.x, text.y - (text.y > BASE_H / 2 ? 1 : 5) * pin)
      .setAlpha(alpha);
  }

  private covers() {
    const { bottom, left, right, top } = this.span;

    return this.hooks.inTheWay(left - 8, top - 5, right + 8, bottom + 7);
  }

  private shade(hiding: boolean, ms: number) {
    const want = hiding ? THIN : 1;
    const rate = hiding ? THIN_IN : THIN_OUT;
    this.ink += (want - this.ink) * (1 - Math.exp((-rate * ms) / 1000));
  }

  private hide() {
    this.active = null;
    this.text.setAlpha(0).setScale(this.hooks.pinScale());
    this.sub.setAlpha(0);
    this.plate.setAlpha(0);
  }

  update(ms: number) {
    if (this.pending) {
      this.pending.remaining -= ms;

      if (this.pending.remaining <= 0) {
        this.pending = null;
      }
    }

    const { active } = this;

    if (!active) {
      return;
    }

    const hiding = active.kind !== "critical" && this.covers();
    this.shade(hiding, ms);
    active.age += hiding ? ms * SLOWED : ms;
    active.read += this.ink > LEGIBLE ? ms : 0;

    if (active.age >= active.hold + 350) {
      this.hide();
      const { pending } = this;
      this.pending = null;

      if (pending && this.run.state === "active" && !this.run.downed && !this.run.downedNet) {
        this.begin({ age: 0, read: 0, hold: pending.hold, kind: "objective", text: pending.text });
      }

      return;
    }

    const fading = active.age <= active.hold ? 1 : 1 - (active.age - active.hold) / 350;
    const alpha = fading * this.ink;

    const settle =
      active.kind === "arrival" && !REDUCED_MOTION.matches
        ? 1 + 0.04 * Math.max(0, 1 - active.age / 180)
        : 1;

    this.text.setAlpha(alpha).setScale(this.hooks.pinScale() * settle);
    this.sub.setAlpha(this.sub.text === "" ? 0 : alpha);
    this.back(alpha);
  }

  clear() {
    this.hide();
    this.pending = null;
  }

  dismiss(text: string) {
    if (this.active?.text === text) {
      this.hide();
    }
  }
}

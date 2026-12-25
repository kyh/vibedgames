import type Phaser from "phaser";
import type { Scene } from "phaser";

import { BASE_H, BASE_W, PIXEL_FONT } from "../config.ts";
import type { RunState } from "../state/run-state.ts";
import { REDUCED_MOTION } from "../sys/screen.ts";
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

interface BannerEntry {
  kind: BannerKind;
  text: string;
  hold: number;
  age: number;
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
  text!: Phaser.GameObjects.Text;
  active: BannerEntry | null = null;
  pending: PendingObjective | null = null;

  constructor(deps: BannerHudDeps) {
    this.scene = deps.scene;
    this.run = deps.run;
    this.hooks = deps.hooks;
  }

  mount() {
    this.text = this.scene.add
      .text(BASE_W / 2, BASE_H * 0.36, "", {
        color: "#34e5c8",
        fontFamily: PIXEL_FONT,
        fontSize: "16px",
        lineSpacing: 4,
        stroke: "#05070b",
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(80)
      .setAlpha(0);
  }

  show(text: string, ms: number, kind: BannerKind) {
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

    this.begin({ age: 0, hold: ms, kind, text });
  }

  private begin(entry: BannerEntry) {
    this.active = entry;
    this.text
      .setText(entry.kind === "arrival" ? `THE MOON WILL NOT FALL\n${entry.text}` : entry.text)
      .setWordWrapWidth(BASE_W - 36, true)
      .setAlign("center")
      .setColor(BANNER_COLORS[entry.kind])
      .setAlpha(1)
      .setScale(this.hooks.pinScale());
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

    active.age += ms;

    if (active.age >= active.hold + 350) {
      this.active = null;
      this.text.setAlpha(0).setScale(this.hooks.pinScale());
      const { pending } = this;
      this.pending = null;

      if (pending && this.run.state === "active" && !this.run.downed && !this.run.downedNet) {
        this.begin({ age: 0, hold: pending.hold, kind: "objective", text: pending.text });
      }

      return;
    }

    const alpha = active.age <= active.hold ? 1 : 1 - (active.age - active.hold) / 350;

    const settle =
      active.kind === "arrival" && !REDUCED_MOTION.matches
        ? 1 + 0.04 * Math.max(0, 1 - active.age / 180)
        : 1;

    this.text.setAlpha(alpha).setScale(this.hooks.pinScale() * settle);
  }

  clear() {
    this.active = null;
    this.pending = null;
    this.text.setAlpha(0).setScale(this.hooks.pinScale());
  }

  dismiss(text: string) {
    if (this.active?.text === text) {
      this.active = null;
      this.text.setAlpha(0).setScale(this.hooks.pinScale());
    }
  }
}

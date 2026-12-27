import { NOISE_LOUD } from "../shared/noise.ts";
import type { Noise } from "../shared/noise.ts";
import { setAttribute } from "./hud-dom.ts";

const BARS = 9;

/** How loud my digging is, as a row of rising bars (index.html owns the node). */
export class NoiseHud {
  private readonly root = document.querySelector<HTMLElement>("#noise");

  private readonly bars: HTMLElement[] = [];

  private lit = -1;

  update({ heardUntil, level }: Noise, active: boolean) {
    const { root } = this;

    if (!root) {
      return;
    }

    const lit = level >= 1 ? BARS : Math.ceil(level * (BARS - 1));
    const hidden = !active || lit === 0;

    if (root.hidden !== hidden) {
      root.hidden = hidden;
    }

    if (hidden) {
      return;
    }

    if (this.bars.length === 0) {
      this.build();
    }

    root.classList.toggle("loud", level >= NOISE_LOUD);
    root.classList.toggle("heard", heardUntil > 0);

    if (lit !== this.lit) {
      this.lit = lit;
      setAttribute(root, "aria-valuenow", String(Math.round((lit / BARS) * 100)));

      for (const [i, bar] of this.bars.entries()) {
        bar.classList.toggle("on", i < lit);
      }
    }
  }

  private build() {
    for (let i = 0; i < BARS; i += 1) {
      const bar = document.createElement("i");
      bar.style.height = `${3 + i}px`;
      this.bars.push(bar);
    }

    this.root?.append(...this.bars);
  }
}

import * as THREE from "three";
import { surfaceHeight } from "../data/terrain.ts";

const POOL = 4;
const POOL_COARSE = 2;
const RISE = 0.05;
const REACH = 13;
const TOGETHER = 170;

interface Glow {
  light: THREE.PointLight;
  power: number;
  t: number;
  life: number;
  height: number;
  keeper: string;
}

export interface FlashOpts {
  /** Seconds until it is dark again. */
  life?: number;
  /** How far above the ground it hangs. */
  height?: number;
}

const brightness = ({ t, life, power }: Glow) => {
  const open = Math.min(1, t / RISE);
  const left = Math.max(0, 1 - t / life);

  return power * open * left * left;
};

const relight = (
  g: Glow,
  keeper: string,
  o: FlashOpts & { x: number; y: number; color: number; power: number },
) => {
  g.keeper = keeper;
  g.power = o.power;
  g.life = o.life ?? 0.45;
  g.height = o.height ?? 2.2;
  g.t = 0;
  g.light.color.setHex(o.color);
  g.light.position.set(o.x, surfaceHeight(o.x, o.y) + g.height, o.y);
};

/** A few real lamps shared by every effect, so fire, holy light and frost colour
 *  the ground, the trees and the heroes round them. */
export class GlowPool {
  private readonly glows: Glow[] = [];

  constructor(scene: THREE.Scene, coarse: boolean) {
    for (let i = 0; i < (coarse ? POOL_COARSE : POOL); i += 1) {
      const light = new THREE.PointLight(0xff_ff_ff, 0, REACH, 1.6);
      scene.add(light);
      this.glows.push({ height: 2, keeper: "", life: 1, light, power: 0, t: 1 });
    }
  }

  /** Light the ground round sim (x, y) for a moment. */
  flash(x: number, y: number, color: number, power: number, opts: FlashOpts = {}) {
    let [dimmest] = this.glows;

    for (const g of this.glows) {
      if (dimmest && brightness(g) < brightness(dimmest)) {
        dimmest = g;
      }
    }

    if (!dimmest || brightness(dimmest) > power) {
      return;
    }

    relight(dimmest, "", { color, power, x, y, ...opts });
  }

  /** Keep a lasting fire lit; call every frame it burns. `power` may flicker. */
  keep(id: string, x: number, y: number, color: number, power: number, height = 1.6) {
    const own = this.glows.find((g) => g.keeper === id);
    const lamp = own ?? this.glows.find((g) => g.t >= g.life);

    if (!lamp) {
      return;
    }

    const since = own ? Math.min(own.t, RISE) : 0;
    relight(lamp, id, { color, height, life: 0.4, power, x, y });
    lamp.t = since;
  }

  update(dt: number, real = dt) {
    let all = 0;

    for (const g of this.glows) {
      all += g.t < g.life ? brightness(g) : 0;
    }

    const share = Math.min(1, TOGETHER / Math.max(1, all));

    for (const g of this.glows) {
      if (g.t >= g.life) {
        g.keeper = "";
        g.light.intensity = 0;
        continue;
      }

      g.light.intensity = brightness(g) * share;
      g.t += g.t < RISE ? real : dt;
    }
  }

  clear() {
    for (const g of this.glows) {
      g.t = g.life;
      g.keeper = "";
      g.light.intensity = 0;
    }
  }

  dispose() {
    for (const g of this.glows) {
      g.light.removeFromParent();
      g.light.dispose();
    }

    this.glows.length = 0;
  }
}

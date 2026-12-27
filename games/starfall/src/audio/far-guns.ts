import type { Vec } from "../shared/constants.ts";
import type { FireSpec } from "../sys/volley.ts";
import { sfx } from "./sfx.ts";
import { weaponSound } from "./weapon-sound.ts";

const EARSHOT = 900;
const LOUDEST = 0.42;
const GAP_MS = 55;

/** Other ships' guns, fainter the further off they are, so a fight is heard
 *  before it is seen. */
export class FarGuns {
  private heardAt = -Infinity;

  hear(spec: FireSpec, me: Vec, now: number) {
    const near = 1 - Math.hypot(spec.x - me.x, spec.y - me.y) / EARSHOT;

    if (near <= 0 || now - this.heardAt < GAP_MS) {
      return;
    }

    this.heardAt = now;
    const { gain, name, rate = 1 } = weaponSound(spec.weapon.sfx);
    sfx.play(name, { gain: gain * LOUDEST * near ** 1.5, rate: rate * 0.92 });
  }
}

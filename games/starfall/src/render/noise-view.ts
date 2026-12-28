import type Phaser from "phaser";
import { BlendModes } from "phaser";
import type { PlayerNetState, Vec } from "../shared/constants.ts";
import { NOISE_LOUD, NOISE_MAP_R } from "../shared/noise.ts";
import type { Link } from "../state/link.ts";
import type { Pilot } from "../state/pilot.ts";
import { isVeiled } from "../sys/perks.ts";
import { REDUCED_MOTION } from "./battle-fx.ts";
import type { MinimapFrame } from "./minimap.ts";
import { LOUD_TINT } from "./tint.ts";

const SHOWN_FROM = 0.2;
const WAVES = 3;
const ARCS = 4;
const ARC_HALF = 0.42;
const NEAR_R = 34;
const REACH_MIN = 40;
const REACH_MORE = 170;
const DEPTH = 8;

const OTHERS_WAVES = 2;
const OTHERS_FADE = 0.5;

const tintOf = (level: number) => (level >= NOISE_LOUD ? LOUD_TINT : 0x9c_bb_d5);

/** Sound going out from ships that dig: the louder, the further and faster. */
export class NoiseView {
  private readonly gfx: Phaser.GameObjects.Graphics;

  private readonly link: Link;

  private readonly pilot: Pilot;

  constructor(scene: Phaser.Scene, link: Link, pilot: Pilot) {
    this.link = link;
    this.pilot = pilot;
    this.gfx = scene.add.graphics().setDepth(DEPTH).setBlendMode(BlendModes.ADD);
  }

  update(now: number) {
    this.gfx.clear();

    if (this.link.trailer) {
      return;
    }

    const { alive, noise, shipX, shipY, spawned } = this.pilot;

    if (alive && spawned) {
      this.draw({ x: shipX, y: shipY }, noise.level, now, WAVES, 1);
    }

    for (const [id, st] of this.link.peerStates) {
      if (id !== this.link.myId && st && loudShip(st)) {
        this.draw(st, st.noise, now, OTHERS_WAVES, OTHERS_FADE);
      }
    }
  }

  private draw(at: Vec, level: number, now: number, waves: number, strength: number) {
    if (level < SHOWN_FROM) {
      return;
    }

    const calm = REDUCED_MOTION.matches;
    const period = 2400 - 1300 * level;
    const reach = REACH_MIN + REACH_MORE * level;

    for (let i = 0; i < waves; i += 1) {
      const t = calm ? (i + 1) / (waves + 1) : (now / period + i / waves) % 1;
      const fade = (1 - t) ** 1.4 * Math.min(1, t * 8);
      this.gfx.lineStyle(1.5 + level, tintOf(level), strength * fade * (0.16 + 0.5 * level));

      for (let k = 0; k < ARCS; k += 1) {
        const mid = ((k + 0.5) / ARCS) * Math.PI * 2;
        this.gfx.beginPath();
        this.gfx.arc(at.x, at.y, NEAR_R + reach * t, mid - ARC_HALF, mid + ARC_HALF);
        this.gfx.strokePath();
      }
    }
  }
}

const loudShip = (st: PlayerNetState) => st.alive && st.present && !st.veiled;

/** Rings on the map round every loud digger in earshot: `far` are the ones too
 *  far off for their ships to be known here. */
export const drawMinimapLoud = (
  g: Phaser.GameObjects.Graphics,
  link: Link,
  pilot: Pilot,
  far: ReadonlyMap<string, Vec>,
  m: MinimapFrame,
  now: number,
) => {
  const me = { x: pilot.shipX, y: pilot.shipY };
  const mine = pilot.alive && pilot.spawned && !isVeiled(pilot, now);

  const ring = (at: Vec, level: number) => {
    const t = REDUCED_MOTION.matches ? 0.5 : (now / 1100) % 1;
    const x = m.x0 + at.x * m.sx;
    const y = m.y0 + at.y * m.sy;
    g.lineStyle(1.5, tintOf(level), 1 - t * 0.8).strokeCircle(x, y, 3 + t * (1 + 5 * level));
  };

  if (mine && pilot.noise.level >= NOISE_LOUD) {
    ring(me, pilot.noise.level);
  }

  for (const [id, st] of link.peerStates) {
    const near = st !== null && Math.hypot(st.x - me.x, st.y - me.y) <= NOISE_MAP_R;

    if (id !== link.myId && near && loudShip(st) && st.noise >= NOISE_LOUD) {
      ring(st, st.noise);
    }
  }

  for (const [id, at] of far) {
    const unknown = id !== link.myId && !link.peerStates.get(id);

    if (unknown && Math.hypot(at.x - me.x, at.y - me.y) <= NOISE_MAP_R) {
      ring(at, NOISE_LOUD);
      g.fillStyle(LOUD_TINT, 1).fillCircle(m.x0 + at.x * m.sx, m.y0 + at.y * m.sy, 1.5);
    }
  }
};

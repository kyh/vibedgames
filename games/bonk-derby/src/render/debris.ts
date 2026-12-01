import { MeshBuilder } from "../pixel/mesh-builder.ts";
import { BASE, RAMP, TEAM_RAMP, tone } from "../pixel/palette.ts";
import type { PixelStage } from "../pixel/stage.ts";
import { GRAVITY } from "../sim/vehicle.ts";

interface Chip {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  roll: number;
  pitch: number;
  spinYaw: number;
  spinRoll: number;
  spinPitch: number;
  model: number;
  ramp: number;
  scale: number;
  age: number;
  life: number;
  resting: boolean;
}

/** One shower of bits off a car. */
export interface Shed {
  x: number;
  y: number;
  z: number;
  /** Unit vector the blow threw the car along. */
  dx: number;
  dz: number;
  /** The car's own velocity as it was hit. */
  vx: number;
  vz: number;
  ramp: number;
  count: number;
  /** 0–1: how hard the blow was. */
  power: number;
}

const bake = (build: (b: MeshBuilder) => void) => {
  const b = new MeshBuilder();
  build(b);

  return b.build();
};

const team = (step: number) => tone(TEAM_RAMP, step);

const PANEL = bake((b) => {
  b.box(0, 0.08, 0, 0.95, 0.16, 0.62, { tone: team(BASE + 1) });
});

const SHARD = bake((b) => {
  b.box(0, 0.08, 0, 0.6, 0.16, 0.42, { tone: team(BASE) });
});

const STRIP = bake((b) => {
  b.box(0, 0.11, 0, 1.05, 0.22, 0.22, { tone: tone(RAMP.steel, BASE + 1) });
});

const NUT = bake((b) => {
  b.box(0, 0.18, 0, 0.36, 0.36, 0.36, { tone: tone(RAMP.iron, BASE + 1) });
});

const GLASS = bake((b) => {
  b.box(0, 0.07, 0, 0.5, 0.14, 0.5, { tone: tone(RAMP.glass, BASE + 2) });
});

const MODELS = [PANEL, SHARD, SHARD, NUT, STRIP, PANEL, GLASS, NUT] as const;
const MOST = 56;
const BOUNCE = 0.42;
const SCRUB = 0.55;
const SETTLE = 2.2;
const BLINK = 0.45;
const BLINK_HZ = 14;
const DEEP = -5;

const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo);

/**
 * Bits knocked off a car: each flies on its own arc, tumbles, bounces on the
 * board and lies there a moment before it goes. Looks only: nothing reads them.
 */
export class Debris {
  private readonly pool: Chip[] = [];
  private next = 0;

  constructor() {
    for (let i = 0; i < MOST; i += 1) {
      this.pool.push({
        age: 1,
        life: 0,
        model: 0,
        pitch: 0,
        ramp: 0,
        resting: false,
        roll: 0,
        scale: 1,
        spinPitch: 0,
        spinRoll: 0,
        spinYaw: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        x: 0,
        y: 0,
        yaw: 0,
        z: 0,
      });
    }
  }

  shed(shed: Shed) {
    const along = Math.atan2(shed.dz, shed.dx);

    for (let i = 0; i < shed.count; i += 1) {
      const chip = this.pool[this.next];
      this.next = (this.next + 1) % this.pool.length;

      if (chip) {
        const back = i % 4 === 3;
        const a = along + (back ? Math.PI : 0) + rand(-0.9, 0.9);
        const speed = rand(3, 8) * (0.6 + shed.power) * (back ? 0.6 : 1);
        chip.x = shed.x + rand(-0.6, 0.6);
        chip.y = shed.y + rand(0.5, 1.3);
        chip.z = shed.z + rand(-0.6, 0.6);
        chip.vx = shed.vx * 0.35 + Math.cos(a) * speed;
        chip.vz = shed.vz * 0.35 + Math.sin(a) * speed;
        chip.vy = rand(5, 10) * (0.7 + shed.power * 0.6);
        chip.yaw = rand(0, Math.PI * 2);
        chip.roll = rand(0, Math.PI * 2);
        chip.pitch = rand(0, Math.PI * 2);
        chip.spinYaw = rand(-6, 6);
        chip.spinRoll = rand(-16, 16);
        chip.spinPitch = rand(-16, 16);
        chip.model = Math.floor(Math.random() * MODELS.length);
        chip.ramp = shed.ramp;
        chip.scale = rand(0.85, 1.25);
        chip.age = 0;
        chip.life = rand(1.5, 2.3);
        chip.resting = false;
      }
    }
  }

  /** Sweep the board. */
  clear() {
    for (const chip of this.pool) {
      chip.age = chip.life;
    }
  }

  /** `floor` says whether there is board under a point. */
  update(dt: number, floor: (x: number, z: number) => boolean) {
    for (const chip of this.pool) {
      if (chip.age < chip.life) {
        chip.age += dt;

        if (!chip.resting) {
          chip.vy -= GRAVITY * dt;
          chip.x += chip.vx * dt;
          chip.y += chip.vy * dt;
          chip.z += chip.vz * dt;
          chip.yaw += chip.spinYaw * dt;
          chip.roll += chip.spinRoll * dt;
          chip.pitch += chip.spinPitch * dt;

          if (chip.y <= 0 && chip.vy < 0 && chip.y > -0.6 && floor(chip.x, chip.z)) {
            chip.y = 0;

            if (chip.vy > -SETTLE) {
              chip.resting = true;
              chip.roll = 0;
              chip.pitch = 0;
            } else {
              chip.vy *= -BOUNCE;
              chip.vx *= SCRUB;
              chip.vz *= SCRUB;
              chip.spinRoll *= SCRUB;
              chip.spinPitch *= SCRUB;
            }
          } else if (chip.y < DEEP) {
            chip.age = chip.life;
          }
        }
      }
    }
  }

  draw(stage: PixelStage) {
    for (const chip of this.pool) {
      const left = chip.life - chip.age;
      const model = MODELS[chip.model];

      if (left > 0 && model && (left > BLINK || Math.floor(left * BLINK_HZ) % 2 === 0)) {
        stage.draw(model, {
          aloft: chip.y > 1.5,
          pitch: chip.pitch,
          ramp: chip.ramp,
          roll: chip.roll,
          scale: chip.scale,
          x: chip.x,
          y: chip.y,
          yaw: chip.yaw,
          z: chip.z,
        });
      }
    }
  }
}

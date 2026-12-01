import type * as THREE from "three";

import { FLAG, MeshBuilder } from "../pixel/mesh-builder.ts";
import type { Coat, Ring } from "../pixel/mesh-builder.ts";
import { BASE, RAMP, TEAM_RAMP, tone } from "../pixel/palette.ts";
import type { Basis, PixelStage, Placement } from "../pixel/stage.ts";
import { KINDS, SCOOP_REACH } from "../sim/kinds.ts";
import type { CarKind } from "../sim/kinds.ts";
import { RIDE } from "../sim/vehicle.ts";

/** What a car looks like this frame. */
export interface CarLook {
  x: number;
  y: number;
  z: number;
  heading: number;
  /** The chassis rotation as the physics has it: x, y, z, w. */
  q: readonly [number, number, number, number];
  /** How fast it is going over the board, along x and along z. */
  vx: number;
  vz: number;
  /** On its wheels: it leans into what it is doing. */
  planted: boolean;
  /** Where its attack is, as `swingAt` gives it. */
  swing: number;
  /** The attack is armed and will go off on the next press. */
  ready: boolean;
  /** Drawn this many times its usual size. */
  size: number;
  /** Seconds left of flashing pale after a hit. */
  flash: number;
  /** Just dropped in: drawn see-through. */
  ghost: boolean;
  /** Inside a shield. */
  shield: boolean;
  boosting: boolean;
  /** Over the board: its shadow has somewhere to land. */
  grounded: boolean;
}

const wrap = (v: number, period: number) => ((v % period) + period) % period;
const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));
const team = (step: number) => tone(TEAM_RAMP, step);

const GLASS = tone(RAMP.glass, BASE);
const GLINT = tone(RAMP.glass, 7);
const CREAM = tone(RAMP.cream, BASE + 1);
const ARCH = tone(RAMP.black, BASE - 2);
const PAINT: Coat = { tone: team(BASE) };
const ROOF: Coat = { tone: CREAM };
const TRIM: Coat = { tone: team(BASE + 1) };
const TYRE: Coat = { tone: tone(RAMP.black, BASE - 1) };
const HUB: Coat = { flags: FLAG.unlit, tone: tone(RAMP.cream, BASE + 1) };
const SKIRT = tone(RAMP.slate, BASE);
const BAR: Coat = { tone: SKIRT };
const LAMP: Coat = { flags: FLAG.unlit, tone: tone(RAMP.white, 7) };
const BLINKER: Coat = { flags: FLAG.unlit, tone: tone(RAMP.hazard, BASE + 1) };
const TAIL: Coat = { flags: FLAG.unlit, tone: tone(RAMP.red, BASE + 1) };
const IRON: Coat = { tone: tone(RAMP.iron, BASE) };
const STEEL: Coat = { tone: tone(RAMP.steel, BASE + 1) };
const DARK: Coat = { flags: FLAG.noShadow, tone: ARCH };

interface Body {
  long: number;
  wide: number;
  tyre: number;
  axle: number;
  sill: number;
  belt: number;
  nose: number;
  tail: number;
  cabBack: number;
  cabFront: number;
  cabTall: number;
  rakeBack: number;
  rakeFront: number;
  tuck: number;
  beacon?: readonly [number, number];
}

interface Slab {
  back: number;
  front: number;
  low: number;
  high: number;
  half: number;
  backIn?: number;
  frontIn?: number;
  sideIn?: number;
  backDrop?: number;
  frontDrop?: number;
}

interface SlabCoats {
  top?: Coat;
  back?: Coat;
  front?: Coat;
  side?: Coat;
}

const slab = (b: MeshBuilder, s: Slab, coats: SlabCoats) => {
  const from = s.back + (s.backIn ?? 0);
  const to = s.front - (s.frontIn ?? 0);
  const rear = s.high - (s.backDrop ?? 0);
  const lead = s.high - (s.frontDrop ?? 0);
  const lean = (s.sideIn ?? 0) / (s.high - s.low);
  const rearHalf = s.half - lean * (rear - s.low);
  const leadHalf = s.half - lean * (lead - s.low);

  const low: Ring = [
    [s.back, s.low, -s.half],
    [s.back, s.low, s.half],
    [s.front, s.low, s.half],
    [s.front, s.low, -s.half],
  ];

  const high: Ring = [
    [from, rear, -rearHalf],
    [from, rear, rearHalf],
    [to, lead, leadHalf],
    [to, lead, -leadHalf],
  ];

  b.hexa(low, high, { sides: [coats.back, coats.side, coats.front, coats.side], top: coats.top });
};

const SILL_BAND = 0.14;
const HULL_TUCK = 0.05;
const NOSE_IN = 0.08;
const TALL = 1.2;
const ARCH_GAP = 0.06;
const SLAB_LAP = 0.04;

const sideOf = (body: Body) =>
  ({
    at: (x, y) => {
      const up = y * TALL - body.tyre;
      const arch = Math.min(Math.hypot(x - body.axle, up), Math.hypot(x + body.axle, up));

      if (arch < body.tyre + ARCH_GAP) {
        return ARCH;
      }

      if (y < body.sill + SILL_BAND) {
        return SKIRT;
      }

      const handle = Math.abs(x - (body.cabBack + body.cabFront) / 2 + 0.18) < 0.1;

      return handle && Math.abs(y - (body.belt - 0.16)) < 0.045 ? CREAM : -1;
    },
    tone: team(BASE),
  }) satisfies Coat;

const fasciaOf = (body: Body) => {
  const top = body.belt - body.nose;

  return {
    at: (_x, y, z) => {
      const grille = Math.abs(z) < body.wide * 0.2 && y > body.sill + 0.24 && y < top - 0.1;

      return grille ? tone(RAMP.black, wrap(y, 0.18) < 0.09 ? BASE - 1 : BASE - 2) : -1;
    },
    tone: team(BASE),
  } satisfies Coat;
};

const GLINT_WIDE = 0.1;
const POST_AT = 0.44;

const glassOf = (body: Body, screen: boolean) => {
  const { belt, cabBack, cabFront, cabTall, rakeBack, rakeFront, tuck } = body;
  const half = body.wide / 2 - HULL_TUCK;
  const post = (cabBack + cabFront) / 2 - 0.1;

  return {
    at: (x, y, z) => {
      const t = (y - belt) / cabTall;

      if (t < 0.08 || t > 0.95) {
        return -1;
      }

      if (screen) {
        if (Math.abs(z) > half - tuck * t - 0.11) {
          return -1;
        }

        return x > post && Math.abs(z - half * 0.4) < GLINT_WIDE / 2 ? GLINT : GLASS;
      }

      const from = cabBack + rakeBack * t + 0.1;
      const to = cabFront - rakeFront * t - 0.12;

      const pillar =
        cabBack + rakeBack * t + POST_AT * (cabFront - cabBack - (rakeBack + rakeFront) * t);

      return x < from || x > to || Math.abs(x - pillar) < 0.05 ? -1 : GLASS;
    },
    tone: team(BASE),
  } satisfies Coat;
};

const hull = (b: MeshBuilder, body: Body) => {
  const half = body.wide / 2;
  const side = sideOf(body);
  const base = { half, high: body.belt, low: body.sill, sideIn: HULL_TUCK };
  slab(
    b,
    { ...base, back: -body.long / 2, backDrop: body.tail, backIn: NOSE_IN, front: body.cabBack },
    { back: PAINT, side, top: PAINT },
  );
  slab(
    b,
    { ...base, back: body.cabBack - SLAB_LAP, front: body.cabFront + SLAB_LAP },
    { side, top: PAINT },
  );
  slab(
    b,
    { ...base, back: body.cabFront, front: body.long / 2, frontDrop: body.nose, frontIn: NOSE_IN },
    { front: fasciaOf(body), side, top: PAINT },
  );
};

const lamps = (b: MeshBuilder, body: Body) => {
  const half = body.wide / 2;
  const nose = body.long / 2 - NOSE_IN / 2;
  const front = body.belt - body.nose - 0.2;
  const rear = body.belt - body.tail - 0.2;

  for (const side of [-1, 1]) {
    b.box(nose, front, side * half * 0.56, 0.1, 0.2, half * 0.42, LAMP);
    b.box(nose - 0.02, front, side * (half - 0.1), 0.16, 0.2, 0.2, BLINKER);
    b.box(-nose, rear, side * half * 0.62, 0.1, 0.18, half * 0.5, TAIL);
  }

  b.box(body.long / 2 + 0.02, body.sill + 0.09, 0, 0.18, 0.2, body.wide + 0.04, BAR);
  b.box(-body.long / 2 - 0.02, body.sill + 0.09, 0, 0.18, 0.2, body.wide + 0.04, BAR);
};

const roofOf = (body: Body) => ({
  back: body.cabBack + body.rakeBack,
  front: body.cabFront - body.rakeFront,
  half: body.wide / 2 - HULL_TUCK - body.tuck,
  top: body.belt + body.cabTall,
});

const glasshouse = (b: MeshBuilder, body: Body, top: Coat = ROOF) => {
  const roof = roofOf(body);
  const screen = glassOf(body, true);
  slab(
    b,
    {
      back: body.cabBack,
      backIn: body.rakeBack,
      front: body.cabFront,
      frontIn: body.rakeFront,
      half: body.wide / 2 - HULL_TUCK,
      high: roof.top,
      low: body.belt,
      sideIn: body.tuck,
    },
    { back: screen, front: screen, side: glassOf(body, false) },
  );
  slab(
    b,
    {
      back: roof.back - 0.06,
      backIn: 0.04,
      front: roof.front + 0.06,
      frontIn: 0.04,
      half: roof.half + 0.04,
      high: roof.top + 0.1,
      low: roof.top,
      sideIn: 0.04,
    },
    { back: top, front: top, side: top, top },
  );

  for (const side of [-1, 1]) {
    b.box(
      body.cabFront - body.rakeFront * 0.25,
      body.belt + 0.13,
      side * (body.wide / 2 + 0.05),
      0.16,
      0.14,
      0.18,
      PAINT,
    );
  }
};

const chassis = (b: MeshBuilder, body: Body, top: Coat = ROOF) => {
  b.box(0, body.sill - 0.08, 0, body.long - 0.3, 0.3, body.wide - 0.4, DARK);
  hull(b, body);
  lamps(b, body);
  glasshouse(b, body, top);
};

const BUMPER: Body = {
  axle: 0.76,
  belt: 0.88,
  cabBack: -1.04,
  cabFront: 0.5,
  cabTall: 0.68,
  long: 2.4,
  nose: 0.1,
  rakeBack: 0.16,
  rakeFront: 0.42,
  sill: 0.3,
  tail: 0.03,
  tuck: 0.14,
  tyre: 0.31,
  wide: 1.66,
};

const DART: Body = {
  axle: 0.88,
  beacon: [-0.3, 0],
  belt: 0.72,
  cabBack: -0.94,
  cabFront: 0.4,
  cabTall: 0.52,
  long: 2.7,
  nose: 0.2,
  rakeBack: 0.34,
  rakeFront: 0.6,
  sill: 0.26,
  tail: 0,
  tuck: 0.16,
  tyre: 0.28,
  wide: 1.5,
};

const BRICK: Body = {
  axle: 0.8,
  beacon: [-0.36, 0.08],
  belt: 1.16,
  cabBack: -1.2,
  cabFront: 0.56,
  cabTall: 0.72,
  long: 2.5,
  nose: 0.06,
  rakeBack: 0.06,
  rakeFront: 0.22,
  sill: 0.44,
  tail: 0,
  tuck: 0.1,
  tyre: 0.42,
  wide: 1.92,
};

const POPPER: Body = {
  axle: 0.74,
  beacon: [-0.62, 0],
  belt: 0.9,
  cabBack: -1.1,
  cabFront: -0.06,
  cabTall: 0.64,
  long: 2.3,
  nose: 0.06,
  rakeBack: 0.1,
  rakeFront: 0.28,
  sill: 0.3,
  tail: 0,
  tuck: 0.12,
  tyre: 0.31,
  wide: 1.62,
};

const SCOOP: Body = {
  axle: 0.74,
  belt: 1,
  cabBack: -1.04,
  cabFront: 0.36,
  cabTall: 0.68,
  long: 2.3,
  nose: 0.08,
  rakeBack: 0.1,
  rakeFront: 0.26,
  sill: 0.34,
  tail: 0,
  tuck: 0.12,
  tyre: 0.35,
  wide: 1.78,
};

const TWISTER: Body = {
  axle: 0.68,
  beacon: [0, 0.34],
  belt: 0.84,
  cabBack: -0.66,
  cabFront: 0.66,
  cabTall: 0.62,
  long: 2.2,
  nose: 0.14,
  rakeBack: 0.3,
  rakeFront: 0.3,
  sill: 0.3,
  tail: 0.14,
  tuck: 0.16,
  tyre: 0.3,
  wide: 1.6,
};

const BUILDS: Record<CarKind, Body> = {
  brick: BRICK,
  bumper: BUMPER,
  dart: DART,
  popper: POPPER,
  scoop: SCOOP,
  twister: TWISTER,
};

const lidOf = (body: Body) => body.belt + body.cabTall + 0.1;

const MODELS: Record<CarKind, (b: MeshBuilder) => void> = {
  brick: (b) => {
    const lid = lidOf(BRICK);
    chassis(b, BRICK, TRIM);
    b.box(1.36, 0.84, 0, 0.14, 0.66, 1.76, IRON);
    b.box(1.37, 0.84, 0, 0.16, 0.14, 1.9, STEEL);

    for (const side of [-0.6, 0.6]) {
      b.box(-0.34, lid + 0.04, side, 1.2, 0.08, 0.1, STEEL);
    }

    for (const along of [-0.84, 0.16]) {
      b.box(along, lid + 0.04, 0, 0.1, 0.1, 1.3, STEEL);
    }
  },
  bumper: (b) => {
    chassis(b, BUMPER);
  },
  dart: (b) => {
    const { belt } = DART;
    chassis(b, DART);
    b.box(-1.16, belt + 0.14, 0.5, 0.1, 0.3, 0.1, IRON);
    b.box(-1.16, belt + 0.14, -0.5, 0.1, 0.3, 0.1, IRON);
    slab(
      b,
      {
        back: -1.42,
        backIn: 0.04,
        front: -1,
        frontIn: 0.1,
        half: 0.8,
        high: belt + 0.37,
        low: belt + 0.28,
      },
      { back: PAINT, front: PAINT, side: ROOF, top: PAINT },
    );
    slab(
      b,
      { back: 1.2, front: 1.56, frontIn: 0.2, half: 0.6, high: 0.4, low: 0.26, sideIn: 0.08 },
      { front: ROOF, side: ROOF, top: ROOF },
    );
  },
  popper: (b) => {
    const { belt } = POPPER;
    chassis(b, POPPER);
    b.cylinder(0.46, belt + 0.16, 0, 0.44, 0.32, IRON);
    b.cylinder(1.04, belt + 0.22, 0, 0.19, 1.2, STEEL, "x");
    b.cylinder(1.62, belt + 0.22, 0, 0.26, 0.16, ROOF, "x");
  },
  scoop: (b) => {
    chassis(b, SCOOP);
    b.box(1.02, 0.56, 0.84, 0.9, 0.16, 0.14, IRON);
    b.box(1.02, 0.56, -0.84, 0.9, 0.16, 0.14, IRON);
  },
  twister: (b) => {
    chassis(b, TWISTER);
    b.cone(0, lidOf(TWISTER) + 0.17, 0, 0.3, 0.06, 0.34, ROOF);
  },
};

const plate = (armed: boolean) => (b: MeshBuilder) => {
  b.box(-0.15, 0.62, 0, 0.2, 0.44, 1.06, { tone: tone(RAMP.iron, BASE) });
  b.box(0.1, 0.62, 0, 0.3, 0.6, 1.28, {
    at: (_x, y, z) => {
      if (Math.abs(z) > 0.5) {
        return tone(RAMP.iron, BASE - 1);
      }

      return armed && y > 0.74 ? tone(RAMP.cream, 7) : -1;
    },
    tone: tone(RAMP.cream, armed ? BASE + 1 : BASE - 1),
  });
};

const blade = (armed: boolean) => (b: MeshBuilder) => {
  b.taper(0.1, 0.44, 0, 0.7, 0.64, 2.1, 0.26, 0.04, {
    at: (_x, y, z) => {
      if (y < 0.24) {
        return tone(RAMP.iron, BASE - 1);
      }

      return armed && Math.abs(z) < 0.8 && y > 0.52 ? tone(RAMP.cream, 7) : -1;
    },
    tone: tone(RAMP.steel, armed ? BASE + 1 : BASE - 1),
  });
};

const coil = (b: MeshBuilder) => {
  b.box(0, 0.62, 0, 0.5, 0.3, 0.46, {
    at: (x) => (wrap(x, 0.25) < 0.125 ? tone(RAMP.steel, BASE - 2) : -1),
    tone: tone(RAMP.steel, BASE + 2),
  });
};

const bake = (build: (b: MeshBuilder) => void) => {
  const builder = new MeshBuilder(0.09);
  build(builder);

  return builder.build();
};

const BODIES: Record<CarKind, THREE.BufferGeometry> = {
  brick: bake(MODELS.brick),
  bumper: bake(MODELS.bumper),
  dart: bake(MODELS.dart),
  popper: bake(MODELS.popper),
  scoop: bake(MODELS.scoop),
  twister: bake(MODELS.twister),
};

const TREAD = 0.3;
const WHEEL_IN = 0.1;

const wheelOf = (body: Body) =>
  bake((b) => {
    b.cylinder(0, body.tyre, 0, body.tyre, TREAD, TYRE, "z");
    b.cylinder(0, body.tyre, 0, body.tyre * 0.45, TREAD + 0.02, HUB, "z");
  });

const WHEELS: Record<CarKind, THREE.BufferGeometry> = {
  brick: wheelOf(BRICK),
  bumper: wheelOf(BUMPER),
  dart: wheelOf(DART),
  popper: wheelOf(POPPER),
  scoop: wheelOf(SCOOP),
  twister: wheelOf(TWISTER),
};

const COIL_LINK = bake(coil);
const PLATE = { armed: bake(plate(true)), spent: bake(plate(false)) };
const BLADE = { armed: bake(blade(true)), spent: bake(blade(false)) };

const BEACON = bake((b) => {
  b.box(0, 0.09, 0, 0.3, 0.18, 0.3, {
    flags: FLAG.unlit + FLAG.noShadow,
    tone: tone(RAMP.hazard, BASE + 2),
  });
});

const BUBBLE = bake((b) => {
  b.sphere(0, 1, 0, 2.1, {
    flags: FLAG.unlit + FLAG.noShadow,
    tone: tone(RAMP.glass, BASE + 3),
  });
});

const RING_REACH = 1.36;
const RING_HIGH = 0.6;

const RING = bake((b) => {
  b.cylinder(0, RING_HIGH, 0, RING_REACH, 0.22, {
    at: (x, _y, z) => (wrap(Math.atan2(z, x), Math.PI / 4) < Math.PI / 8 ? CREAM : -1),
    tone: SKIRT,
  });
});

const BLOB = tone(RAMP.desk, 0);
const WHIP = tone(RAMP.black, BASE - 2);
const WHIP_TIP = tone(RAMP.orange, BASE + 1);
const YAW_STEPS = 64;
const DRAWN = 1.22;
const SHADOW_SLIP = 0.35;
const UPRIGHT: Basis = [1, 0, 0, 0, 1, 0, 0, 0, 1];

const STEP_MOST = 0.05;
const ROLL_PER = 0.006;
const ROLL_MOST = 0.24;
const PITCH_PER = 0.007;
const SQUAT_MOST = 0.16;
const DIVE_MOST = 0.14;
const SWING_OVER = 1.2;
const LOCK_MOST = 0.55;
const SPIN_MOST = 5;
const PUSH_MOST = 45;
const SHOVE_MOST = 60;
const SPIKE = 4;
const SPRING_STEP = 1 / 120;
const WHIP_LONG = 1;
const WHIP_RATE = 15;
const WHIP_DAMPING = 0.2;
const WHIP_BEADS = 20;

const DASH_GHOSTS = [1.3, 2.6] as const;
const BLOBS = [-0.7, 0, 0.7] as const;

const CORNERS = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
] as const;

const snapYaw = (yaw: number) =>
  (Math.round((yaw / (Math.PI * 2)) * YAW_STEPS) / YAW_STEPS) * Math.PI * 2;

const basisOf: (q: CarLook["q"]) => Basis = ([x, y, z, w]) => {
  const fx = 2 * (x * z + w * y);
  const fy = 2 * (y * z - w * x);
  const fz = 1 - 2 * (x * x + y * y);
  const ux = 2 * (x * y - w * z);
  const uy = 1 - 2 * (x * x + z * z);
  const uz = 2 * (y * z + w * x);
  const rx = -(1 - 2 * (y * y + z * z));
  const ry = -2 * (x * y + w * z);
  const rz = -2 * (x * z - w * y);
  const flat = Math.hypot(fx, fz);
  const yaw = Math.atan2(fz, fx);
  const turn = flat > 0.5 ? snapYaw(yaw) - yaw : 0;
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  const spin = (ax: number, az: number) => [ax * c - az * s, ax * s + az * c] as const;
  const [fx2, fz2] = spin(fx, fz);
  const [ux2, uz2] = spin(ux, uz);
  const [rx2, rz2] = spin(rx, rz);

  return [fx2, fy, fz2, ux2, uy, uz2, rx2, ry, rz2];
};

const leaned: (basis: Basis, roll: number, pitch: number) => Basis = (basis, roll, pitch) => {
  const [fx, fy, fz, ux, uy, uz, rx, ry, rz] = basis;
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const cr = Math.cos(roll);
  const sr = Math.sin(roll);

  return [
    fx * cp + ux * sp,
    fy * cp + uy * sp,
    fz * cp + uz * sp,
    -fx * sp * cr + ux * cp * cr + rx * sr,
    -fy * sp * cr + uy * cp * cr + ry * sr,
    -fz * sp * cr + uz * cp * cr + rz * sr,
    fx * sp * sr - ux * cp * sr + rx * cr,
    fy * sp * sr - uy * cp * sr + ry * cr,
    fz * sp * sr - uz * cp * sr + rz * cr,
  ];
};

const steered: (basis: Basis, lock: number) => Basis = (basis, lock) => {
  const [fx, fy, fz, ux, uy, uz, rx, ry, rz] = basis;
  const c = Math.cos(lock);
  const s = Math.sin(lock);

  return [
    fx * c + rx * s,
    fy * c + ry * s,
    fz * c + rz * s,
    ux,
    uy,
    uz,
    rx * c - fx * s,
    ry * c - fy * s,
    rz * c - fz * s,
  ];
};

interface Sprung {
  at: number;
  speed: number;
}

const settle = (spring: Sprung, target: number, dt: number, rate: number, damping: number) => {
  for (let left = dt; left > 1e-6; left -= SPRING_STEP) {
    const h = Math.min(left, SPRING_STEP);
    spring.speed += (-(rate * rate) * (spring.at - target) - 2 * damping * rate * spring.speed) * h;
    spring.at += spring.speed * h;
  }
};

const ease = (dt: number, rate: number) => 1 - Math.exp(-rate * dt);

export class CarMesh {
  readonly kind: CarKind;
  private look: CarLook | null = null;
  private squash = 0;
  private size = 1;
  private age = 0;
  private step = 0;
  private pace = 0;
  private slide = 0;
  private push = 0;
  private shove = 0;
  private spin = 0;
  private thrown = 0;
  private lock = 0;
  private readonly roll: Sprung = { at: 0, speed: 0 };
  private readonly pitch: Sprung = { at: 0, speed: 0 };
  private readonly heave: Sprung = { at: 0, speed: 0 };
  private readonly tip = { live: false, vx: 0, vy: 0, vz: 0, x: 0, y: 0, z: 0 };

  constructor(kind: CarKind) {
    this.kind = kind;
  }

  /** How hard it is pulling away (or, below zero, slowing), in units a second squared. */
  get surge() {
    return this.push;
  }

  /** How hard a turn or a slide throws it sideways: above zero, towards its left. */
  get load() {
    return this.thrown;
  }

  /** A hit or a landing: squash down and spring back, harder the nearer `power` is to 1. */
  thump(power = 1) {
    this.squash = 1;
    this.heave.speed = -1.4 - power * 1.6;
  }

  update(look: CarLook, dt: number) {
    const was = this.look;
    this.look = look;
    this.age += dt;
    this.step = Math.min(dt, STEP_MOST);
    this.squash = Math.max(0, this.squash - dt * 5);
    this.size += (look.size - this.size) * Math.min(1, dt * 9);

    if (dt > 0) {
      this.sway(was, look, dt);
    }
  }

  /** Put the car on stage in the colour `ramp`. */
  draw(stage: PixelStage, ramp: number) {
    const { kind, look } = this;

    if (!look) {
      return;
    }

    const { attack } = KINDS[kind];
    const swing = Math.max(0, look.swing);
    const basis = basisOf(look.q);
    const cos = Math.cos(look.heading);
    const sin = Math.sin(look.heading);
    const lifted = Math.max(0, look.y);
    const size = this.size * DRAWN * (1 + Math.min(lifted, 4.5) * 0.07);
    this.shade(stage, look, cos, sin, lifted);
    const lit = look.flash > 0 && Math.floor(look.flash * 30) % 2 === 0;
    const flat = attack === "slam" ? swing * 0.3 : 0;
    const ride = RIDE * this.size;

    const axles: Placement = {
      aloft: look.y > 1.8 || look.ghost,
      basis,
      ramp: lit ? RAMP.cream : ramp,
      scale: size,
      sheer: look.ghost && Math.floor(this.age * 10) % 2 === 0,
      x: look.x - basis[3] * ride,
      y: look.y + ride - basis[4] * ride + 0.05,
      yaw: 0,
      z: look.z - basis[5] * ride,
    };

    const roll = clamp(this.roll.at, -ROLL_MOST * SWING_OVER, ROLL_MOST * SWING_OVER);
    const pitch = clamp(this.pitch.at, -DIVE_MOST * SWING_OVER, SQUAT_MOST * SWING_OVER);
    const tilt = leaned(basis, roll, pitch + (attack === "shot" ? swing * 0.12 : 0));
    const hinge = BUILDS[kind].sill * TALL * size;
    const lift = clamp(this.heave.at, -0.16, 0.22) * size - hinge;

    const place: Placement = {
      ...axles,
      basis: tilt,
      squash: TALL * (1 - Math.sin(this.squash * Math.PI) * 0.22 - flat),
      x: axles.x + basis[3] * hinge + tilt[3] * lift,
      y: axles.y + basis[4] * hinge + tilt[4] * lift,
      z: axles.z + basis[5] * hinge + tilt[5] * lift,
    };

    this.wheels(stage, axles, size);

    if (attack === "spin") {
      stage.draw(RING, axles);
    }

    stage.draw(BODIES[kind], place);

    if (attack === "dash" && swing > 0) {
      for (const back of DASH_GHOSTS) {
        stage.draw(BODIES[kind], {
          ...place,
          sheer: true,
          x: place.x - cos * back * swing,
          z: place.z - sin * back * swing,
        });
      }
    }

    this.gear(
      stage,
      look,
      attack === "scoop" ? { ...place, basis, x: axles.x, y: axles.y, z: axles.z } : place,
      size,
    );
    this.whip(stage, place, size);

    if (look.shield) {
      stage.draw(BUBBLE, {
        ramp,
        scale: size / DRAWN,
        sheer: true,
        x: look.x,
        y: look.y,
        yaw: 0,
        z: look.z,
      });
    }
  }

  private sway(was: CarLook | null, look: CarLook, dt: number) {
    const step = Math.min(dt, STEP_MOST);
    const cos = Math.cos(look.heading);
    const sin = Math.sin(look.heading);
    const pace = look.vx * cos + look.vz * sin;
    const slide = -look.vx * sin + look.vz * cos;
    const turned = was ? wrap(look.heading - was.heading + Math.PI, Math.PI * 2) - Math.PI : 0;
    const live = was !== null && look.planted && Math.abs(turned) < 1;

    const rate = (change: number, most: number) =>
      live ? clamp(change / dt, -most * SPIKE, most * SPIKE) : 0;

    const spin = rate(turned, SPIN_MOST);
    const surge = rate(pace - this.pace, PUSH_MOST);
    const shove = rate(slide - this.slide, SHOVE_MOST);
    this.pace = pace;
    this.slide = slide;
    this.spin = clamp(this.spin + (spin - this.spin) * ease(step, 12), -SPIN_MOST, SPIN_MOST);
    this.push = clamp(this.push + (surge - this.push) * ease(step, 8), -PUSH_MOST, PUSH_MOST);
    this.shove = clamp(this.shove + (shove - this.shove) * ease(step, 10), -SHOVE_MOST, SHOVE_MOST);
    this.thrown = live ? this.spin * pace + this.shove : 0;
    const roll = clamp(-this.thrown * ROLL_PER, -ROLL_MOST, ROLL_MOST);
    const pitch = live ? clamp(this.push * PITCH_PER, -DIVE_MOST, SQUAT_MOST) : 0;
    settle(this.roll, roll, step, 12, live ? 0.5 : 1);
    settle(this.pitch, pitch, step, 11, live ? 0.45 : 1);
    settle(this.heave, 0, step, 17, 0.28);
    const way = pace < -0.5 ? -1 : 1;
    const arc = Math.atan2(this.spin * 1.5, Math.max(3, Math.abs(pace))) * way;
    const lock = live ? clamp(arc * 2.2, -LOCK_MOST, LOCK_MOST) : 0;
    this.lock += (lock - this.lock) * ease(step, 14);
  }

  private wheels(stage: PixelStage, axles: Placement, size: number) {
    const body = BUILDS[this.kind];
    const basis = axles.basis ?? UPRIGHT;
    const front = steered(basis, this.lock);
    const out = body.wide / 2 - WHEEL_IN;

    for (const [end, side] of CORNERS) {
      const along = end * body.axle * size;
      const across = side * out * size;
      stage.draw(WHEELS[this.kind], {
        ...axles,
        basis: end > 0 ? front : basis,
        x: axles.x + basis[0] * along + basis[6] * across,
        y: axles.y + basis[1] * along + basis[7] * across,
        z: axles.z + basis[2] * along + basis[8] * across,
      });
    }
  }

  private whip(stage: PixelStage, place: Placement, size: number) {
    const body = BUILDS[this.kind];
    const roof = roofOf(body);
    const [fx, fy, fz, ux, uy, uz, rx, ry, rz] = place.basis ?? UPRIGHT;
    const along = (roof.front - 0.14) * size;
    const across = (roof.half - 0.12) * size;
    const high = (roof.top + 0.1) * size * (place.squash ?? 1);
    const long = WHIP_LONG * size;
    const bx = place.x + fx * along + rx * across + ux * high;
    const by = place.y + fy * along + ry * across + uy * high;
    const bz = place.z + fz * along + rz * across + uz * high;
    const { tip } = this;
    const restX = bx + ux * long;
    const restY = by + uy * long;
    const restZ = bz + uz * long;

    if (!tip.live || Math.hypot(tip.x - restX, tip.y - restY, tip.z - restZ) > long * 4) {
      Object.assign(tip, { live: true, vx: 0, vy: 0, vz: 0, x: restX, y: restY, z: restZ });
    }

    for (let left = this.step; left > 1e-6; left -= SPRING_STEP) {
      const h = Math.min(left, SPRING_STEP);
      const pull = WHIP_RATE * WHIP_RATE;
      const drag = 2 * WHIP_DAMPING * WHIP_RATE;
      tip.vx += (-pull * (tip.x - restX) - drag * tip.vx) * h;
      tip.vy += (-pull * (tip.y - restY) - drag * tip.vy) * h;
      tip.vz += (-pull * (tip.z - restZ) - drag * tip.vz) * h;
      tip.x += tip.vx * h;
      tip.y += tip.vy * h;
      tip.z += tip.vz * h;
    }

    this.step = 0;
    const bent = Math.hypot(tip.x - restX, tip.y - restY, tip.z - restZ);
    const most = long * 0.7;
    const keep = bent > most ? most / bent : 1;
    const tx = restX + (tip.x - restX) * keep;
    const ty = restY + (tip.y - restY) * keep;
    const tz = restZ + (tip.z - restZ) * keep;
    const cx = bx + ux * long * 0.55;
    const cy = by + uy * long * 0.55;
    const cz = bz + uz * long * 0.55;

    const beads = Math.ceil(WHIP_BEADS * size);

    for (let i = 0; i <= beads; i += 1) {
      const t = i / beads;
      const a = (1 - t) * (1 - t);
      const b = 2 * t * (1 - t);
      const c = t * t;
      const last = i === beads;
      stage.dabs.push(
        bx * a + cx * b + tx * c,
        by * a + cy * b + ty * c,
        bz * a + cz * b + tz * c,
        last ? 0.09 : 0.03,
        last ? WHIP_TIP : WHIP,
      );
    }
  }

  private shade(stage: PixelStage, look: CarLook, cos: number, sin: number, lifted: number) {
    if (stage.shadows || !look.grounded || look.y < -0.5) {
      return;
    }

    const spread = Math.max(0.35, 1 - lifted * 0.3) * this.size;

    for (const along of BLOBS) {
      stage.dabs.push(
        look.x + cos * along * spread - SHADOW_SLIP,
        0.06,
        look.z + sin * along * spread + SHADOW_SLIP,
        0.95 * spread,
        BLOB,
        true,
      );
    }
  }

  private gear(stage: PixelStage, look: CarLook, place: Placement, size: number) {
    const { kind } = this;
    const { attack } = KINDS[kind];
    const [fx, fy, fz, ux, uy, uz] = place.basis ?? UPRIGHT;

    const at = (along: number, up = 0) => ({
      x: place.x + fx * along + ux * up,
      y: place.y + fy * along + uy * up,
      z: place.z + fz * along + uz * up,
    });

    if (attack === "punch") {
      for (let k = 0.4; k < look.swing; k += 0.5) {
        stage.draw(COIL_LINK, { ...place, ...at((1.3 + k) * size) });
      }

      stage.draw(look.ready ? PLATE.armed : PLATE.spent, {
        ...place,
        ...at((1.36 + look.swing) * size),
      });
    } else if (attack === "scoop") {
      const up = Math.min(1, Math.max(0, look.swing) / SCOOP_REACH);
      stage.draw(look.ready ? BLADE.armed : BLADE.spent, {
        ...place,
        ...at((1.36 + up * 0.5) * size, up * 0.7 * size),
        pitch: up * 0.9,
      });
    }

    const body = BUILDS[kind];

    if (body.beacon && look.ready) {
      const high = lidOf(body) + body.beacon[1];
      stage.draw(BEACON, {
        ...place,
        ...at(body.beacon[0] * size, high * size * (place.squash ?? 1)),
      });
    }
  }
}

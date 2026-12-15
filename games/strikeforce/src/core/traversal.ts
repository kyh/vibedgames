import type { Vector3 } from "three";

type Footprint = Pick<Vector3, "x" | "z">;

interface Collider {
  min: Vector3;
  max: Vector3;
  bulletOnly?: boolean;
  playerOnly?: boolean;
}

export type Traversal = NonNullable<ReturnType<typeof planTraversal>>;

interface MovingPlayer {
  traversal: Traversal | null;
  pos: Vector3;
  vel: Vector3;
  onGround: boolean;
  sprinting: boolean;
  speed: number;
}

const ease = (t: number) => {
  const u = Math.min(1, Math.max(0, t));

  return u * u * (3 - 2 * u);
};

const reachable = (box: Collider | undefined, rise: number): box is Collider =>
  box !== undefined && rise >= 0.46 && rise <= 1.85;

const canVault = (rise: number, y: number) => rise <= 1.15 && y < 0.15;

const inset = (value: number, min: number, max: number) => {
  const margin = Math.min(0.065, (max - min) / 2);

  return Math.max(min + margin, Math.min(value, max - margin));
};

const grips = [
  { width: 0.32, delay: 0.045, stagger: 0.055 },
  { width: 0.37, delay: 0.075, stagger: 0.12 },
  { width: 0.29, delay: 0.025, stagger: 0.015 },
] as const;

const planGrip = (
  pos: Vector3,
  yaw: number,
  edge: number,
  obstacle: Collider,
  sequence: number,
) => {
  const variant = sequence % grips.length;
  const lead = sequence % 2 === 0 ? -1 : 1;
  const { width, delay, stagger } = grips[variant] ?? grips[0];
  const dx = -Math.sin(yaw);
  const dz = -Math.cos(yaw);
  const { min, max } = obstacle;

  const contact = (side: number) => {
    const distance = edge + 0.055 + (side === lead ? stagger : 0);

    return pos
      .clone()
      .set(
        inset(pos.x + dx * distance - dz * side * width, min.x, max.x),
        max.y,
        inset(pos.z + dz * distance + dx * side * width, min.z, max.z),
      );
  };

  return {
    bounds: { x: min.x, y: min.z, z: max.x, w: max.z },
    palms: [contact(-1), contact(1)] as const,
    yaw,
    lead,
    variant,
    delay,
  };
};

export const planTraversal = (
  pos: Vector3,
  yaw: number,
  boxes: readonly Collider[],
  radius: number,
  height: number,
  sequence = 0,
) => {
  const dx = -Math.sin(yaw);
  const dz = -Math.cos(yaw);

  const along = (d: number) => ({ x: pos.x + dx * d, z: pos.z + dz * d });

  const solids = boxes.filter(
    (b) =>
      b.bulletOnly !== true &&
      b.max.x > pos.x - 3.5 &&
      b.min.x < pos.x + 3.5 &&
      b.max.z > pos.z - 3.5 &&
      b.min.z < pos.z + 3.5,
  );

  const overlaps = (p: Footprint, b: Collider, r: number) => {
    const x = Math.max(b.min.x - p.x, 0, p.x - b.max.x);
    const z = Math.max(b.min.z - p.z, 0, p.z - b.max.z);

    return x * x + z * z < r * r;
  };

  let top = pos.y;
  let edge = 0;
  let obstacle: Collider | undefined;

  for (let i = 1; i <= 13; i += 1) {
    const p = along(i * 0.1);

    for (const b of solids) {
      if (b.max.y > top + 0.001 && b.min.y < pos.y + height && overlaps(p, b, 0.01)) {
        if (b.playerOnly === true) {
          return null;
        }

        obstacle = b;
        top = b.max.y;
        edge = i * 0.1;
      }
    }

    if (top > pos.y + 0.45) {
      break;
    }
  }

  const rise = top - pos.y;

  if (!reachable(obstacle, rise)) {
    return null;
  }

  const peak = top + 0.08;

  const clear = (p: Footprint, y: number, r: number) =>
    !solids.some((b) => b.min.y < peak + height && b.max.y > y + 0.001 && overlaps(p, b, r));

  if (!clear(pos, pos.y, radius - 0.001)) {
    return null;
  }

  let distance = edge + radius + 0.06;
  let landing = top;
  const streetBarrier = canVault(rise, pos.y);

  if (streetBarrier && clear(along(edge + 1.2), pos.y, radius + 0.02)) {
    distance = edge + 1.2;
    landing = pos.y;
  } else {
    const deep = along(distance + 0.32);

    if (
      clear(deep, top, radius + 0.01) &&
      solids.some((b) => b.max.y === top && overlaps(deep, b, 0.01))
    ) {
      distance += 0.32;
    }

    const end = along(distance);

    if (
      !clear(end, top, radius + 0.01) ||
      !solids.some((b) => b.max.y === top && overlaps(end, b, 0.01))
    ) {
      return null;
    }
  }

  for (let i = 0; i <= 24; i += 1) {
    if (!clear(along((distance * i) / 24), peak, radius + 0.06)) {
      return null;
    }
  }

  return {
    ...planGrip(pos, yaw, edge, obstacle, sequence),
    start: pos.clone(),
    end: along(distance),
    peak,
    landing,
    time: 0,
    duration: landing === top ? 0.82 : 0.66,
    weight: 0,
  };
};

export const advanceTraversal = (player: MovingPlayer, dt: number) => {
  const move = player.traversal;

  if (!move) {
    return;
  }

  move.time += dt;
  const t = Math.min(1, move.time / move.duration);
  const lift = move.landing === move.start.y ? 0.3 : 0.47;
  const cross = ease((t - lift) / (0.78 - lift));
  const { pos } = player;
  pos.x = move.start.x + (move.end.x - move.start.x) * cross;
  pos.z = move.start.z + (move.end.z - move.start.z) * cross;
  pos.y =
    move.start.y +
    (move.peak - move.start.y) * ease(t / lift) -
    (move.peak - move.landing) * ease((t - 0.78) / 0.22);
  move.weight = ease(t / 0.24) * ease((1 - t) / 0.27);
  player.onGround = t >= 1;
  player.sprinting = false;
  player.speed = 0;
  player.vel.set(0, 0, 0);

  if (t >= 1) {
    player.traversal = null;
  }
};

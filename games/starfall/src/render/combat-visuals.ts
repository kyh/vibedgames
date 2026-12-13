import type { Vec, Weapon } from "../shared/constants.ts";

export type WeaponLook =
  | "bolt"
  | "rapid"
  | "heavy"
  | "laser"
  | "rail"
  | "scatter"
  | "missile"
  | "plasma"
  | "drill"
  | "glaive"
  | "arc"
  | "orb"
  | "nova"
  | "mine";

/** Local weapon identity only. Remote snapshots use their actual shape flags,
 * never the owner's current loadout to guess an old projectile's weapon. */
export const weaponLook = (weapon: Weapon) => {
  if (weapon.singularity) {
    return "orb";
  }

  if (weapon.homing) {
    return "missile";
  }

  switch (weapon.sfx) {
    case "rapid": {
      return "rapid";
    }

    case "heavy":
    case "boom": {
      return "heavy";
    }

    case "zap": {
      return "laser";
    }

    case "rail": {
      return "rail";
    }

    case "scatter": {
      return "scatter";
    }

    case "plasma": {
      return "plasma";
    }

    case "drill": {
      return "drill";
    }

    case "glaive": {
      return "glaive";
    }

    case "arc":
    case "tesla": {
      return "arc";
    }

    case "singularity": {
      return "orb";
    }

    case "nova": {
      return "nova";
    }

    case "mine": {
      return "mine";
    }

    case "pulse":
    case "seek":
    case "sentry": {
      return "bolt";
    }

    default: {
      const unhandled: never = weapon.sfx;
      throw new Error("unhandled case", { cause: unhandled });
    }
  }
};

/** Presentation contact at the near surface of a hit circle. Call BEFORE any
 * bounce/reaction changes the beam. Collision testing remains the caller's job. */
export const contactPoint = (
  tail: Vec,
  head: Vec,
  target: Vec,
  radius: number,
  radial: boolean,
) => {
  if (radial) {
    const dx = head.x - target.x;
    const dy = head.y - target.y;
    const distance = Math.hypot(dx, dy);
    const offset = Math.min(radius, distance);

    return distance > 0
      ? { x: target.x + (dx / distance) * offset, y: target.y + (dy / distance) * offset }
      : { x: target.x, y: target.y };
  }

  const dx = head.x - tail.x;
  const dy = head.y - tail.y;
  const length2 = dx * dx + dy * dy;

  if (length2 === 0) {
    return { x: head.x, y: head.y };
  }

  const ox = tail.x - target.x;
  const oy = tail.y - target.y;
  const b = ox * dx + oy * dy;
  const discriminant = b * b - length2 * (ox * ox + oy * oy - radius * radius);
  const along = discriminant >= 0 ? (-b - Math.sqrt(discriminant)) / length2 : -b / length2;
  const t = Math.max(0, Math.min(1, along));

  return { x: tail.x + dx * t, y: tail.y + dy * t };
};

export type BurstKind = "muzzle" | "impact" | "fracture" | "death" | "boss" | "detonation";

const BURST_LIFETIME_MS: Record<BurstKind, number> = {
  boss: 1550,
  death: 900,
  detonation: 650,
  fracture: 650,
  impact: 300,
  muzzle: 115,
};

export const burstLifetime = (kind: BurstKind) => BURST_LIFETIME_MS[kind];

/** A stage's envelope is exactly zero before launch and after expiry. */
export const burstStage = (age: number, delay: number, life: number) => {
  if (age < delay || age >= delay + life) {
    return 0;
  }

  return 1 - (age - delay) / life;
};

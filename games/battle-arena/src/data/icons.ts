import type { AbilityKey } from "../sim/types.ts";
import { hasIcon, iconUrl } from "./icon-art.ts";

const orMelee = (name: string) => iconUrl(hasIcon(name) ? name : "attack-melee");

/** Ability tile icon. Dash and jump share one picture each across every hero. */
export const abilityIcon = (champId: string, key: AbilityKey) =>
  orMelee(
    key === "DASH" || key === "JUMP"
      ? `ability-${key.toLowerCase()}`
      : `${champId}-${key.toLowerCase()}`,
  );

export const attackIcon = (attackKind: string) => orMelee(`attack-${attackKind}`);

/** A hero's face: select cards, scoreboard, kill feed, results. */
export const portrait = (champId: string) => `./portraits/${champId}.webp`;

/** Buff-row chip icon; null for the statuses that get no chip (silence, taunt). */
export const statusIcon = (kind: string) => {
  const name = `status-${kind.replaceAll(/[A-Z]/gu, (c) => `-${c.toLowerCase()}`)}`;

  return hasIcon(name) ? iconUrl(name) : null;
};

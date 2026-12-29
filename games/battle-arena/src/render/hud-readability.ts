import { CHAMP_BY_ID } from "../data/champions.ts";
import { isRooted } from "../sim/stats.ts";
import type { AbilityKey, Unit } from "../sim/types.ts";

export interface PlateAnchor {
  x: number;
  y: number;
  z: number;
}

export interface ScreenBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface PlateCandidate {
  id: string;
  x: number;
  y: number;
  distance: number;
  priority: number;
  compact: boolean;
  /** On screen last frame: it keeps its place until it is properly covered. */
  shown?: boolean;
}

const GRIP = 9;

/** The screen a name plate takes up. */
export const plateBox = ({ x, y, compact }: PlateCandidate) => {
  const half = compact ? 17 : 56;

  return {
    bottom: y + (compact ? 6 : 30),
    left: x - half,
    right: x + half,
    top: y - 4,
  } satisfies ScreenBox;
};

const HEAD = { high: 118, wide: 36 };

/** The body under a full name plate, at the size the camera shows your own hero. */
export const headBox = (candidate: PlateCandidate) => {
  const { bottom } = plateBox(candidate);
  const scale = window.innerHeight / 1080;

  return {
    bottom: bottom + HEAD.high * scale,
    left: candidate.x - HEAD.wide * scale,
    right: candidate.x + HEAD.wide * scale,
    top: bottom,
  } satisfies ScreenBox;
};

const covers = (box: ScreenBox, other: ScreenBox, grip: number) =>
  box.left + grip < other.right &&
  box.right - grip > other.left &&
  box.top + grip < other.bottom &&
  box.bottom - grip > other.top;

/** Is this plate properly under something that will not give way? */
export const buried = (candidate: PlateCandidate, fixed: readonly ScreenBox[]) =>
  fixed.some((other) => covers(plateBox(candidate), other, GRIP));

/** Greedy priority is stable across snapshot iteration order. Labels never
 * move away from their actor to find space; lower-priority clutter yields. */
export const readablePlates = (candidates: PlateCandidate[], keepOut: readonly ScreenBox[]) => {
  const accepted: PlateCandidate[] = [];
  const occupied: ScreenBox[] = [...keepOut];

  for (const candidate of candidates.toSorted(
    (a, b) =>
      a.priority - b.priority ||
      Number(b.shown ?? false) - Number(a.shown ?? false) ||
      a.distance - b.distance ||
      a.id.localeCompare(b.id),
  )) {
    const box = plateBox(candidate);
    const grip = candidate.shown === true ? GRIP : 0;

    if (occupied.some((other) => covers(box, other, grip))) {
      continue;
    }

    accepted.push(candidate);
    occupied.push(box);
  }

  return accepted;
};

type Block = "DEAD" | "LOCKED" | "STUN" | "SILENCE" | "HEX" | "ROOT";

export type AbilityReadiness =
  | { kind: "blocked"; label: Block; queued: boolean }
  | { kind: "cooldown"; queued: boolean }
  | { kind: "available"; queued: boolean };

/** The cast admission gates, not target prediction. Ready does not promise
 * that a directional spell will find a target. Mana is not a cast gate here. */
export const abilityReadiness: (unit: Unit, key: AbilityKey, now: number) => AbilityReadiness = (
  unit,
  key,
  now,
) => {
  const queued = unit.alive && unit.queuedCast?.key === key && unit.queuedCast.until >= now;

  if (!unit.alive) {
    return { kind: "blocked", label: "DEAD", queued: false };
  }

  if (!CHAMP_BY_ID[unit.champId] || unit.kind !== "hero" || unit.abilities[key].rank < 1) {
    return { kind: "blocked", label: "LOCKED", queued: false };
  }

  for (const [kind, label] of [
    ["stun", "STUN"],
    ["silence", "SILENCE"],
    ["hex", "HEX"],
  ] satisfies ["stun" | "silence" | "hex", Block][]) {
    if (unit.statuses.some((status) => status.kind === kind)) {
      return { kind: "blocked", label, queued };
    }
  }

  if ((key === "DASH" || key === "JUMP") && isRooted(unit)) {
    return { kind: "blocked", label: "ROOT", queued };
  }

  return { kind: unit.abilities[key].readyAt > now ? "cooldown" : "available", queued };
};

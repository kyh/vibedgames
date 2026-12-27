import { PATHS, ROUTES, needsOf, placeOf, routeOf } from "../shared/upgrades.ts";
import type { Path, Skill } from "../shared/upgrades.ts";

/** Room for one tree, CSS px. */
export interface TreeBox {
  width: number;
  height: number;
  /** Laid on its side, root to the left, where there is no height to grow. */
  flat: boolean;
}

interface Spot {
  x: number;
  y: number;
}

/** One stretch of wood, from a skill (or the ground) up to the next. */
export interface Stretch {
  to: Skill;
  /** The wood's outline. */
  wood: string;
  /** The line the light runs up. */
  sap: string;
  /** Leaves that open once it is bought. */
  leaves: string;
}

const LANES = {
  1: [0.5],
  2: [0.5],
  3: [0.345, 0.655],
  4: [0.365, 0.635],
  5: [0.335, 0.665],
  6: [0.125, 0.385, 0.615, 0.875],
} as const;

const ROWS = 6;
const GIRTH = [30, 25, 20, 16, 13, 10, 5] as const;
const FLAT_GIRTH = 0.62;
const STEPS = 14;

const FLAT_SPREAD = 1.25;

const laneOf = (skill: Skill) => {
  const { route, tier } = placeOf(skill);
  const row = Object.entries(LANES).find(([key]) => Number(key) === tier)?.[1] ?? LANES[1];
  const lane = row.length === ROUTES.length ? route : Math.floor(route / 2);

  return row[row.length === 1 ? 0 : lane] ?? 0.5;
};

const place = ({ flat, height, width }: TreeBox, up: number, lane: number) => {
  const along = flat ? 0.05 + ((up - 0.5) / ROWS) * 0.87 : (up - 0.5) / ROWS;

  return (
    flat
      ? {
          x: along * width,
          y: (0.5 + (lane - 0.5) * (lane === 0.5 || up > 5 ? 1 : FLAT_SPREAD)) * height,
        }
      : { x: lane * width, y: (1 - along) * height }
  ) satisfies Spot;
};

/** Where a skill sits in its tree's box. */
export const spotOf = (skill: Skill, box: TreeBox) =>
  place(box, placeOf(skill).tier, laneOf(skill));

const at = (n: number) => Math.round(n * 10) / 10;

const ease = (k: number) => k * k * (3 - 2 * k);

const bend = (from: Spot, to: Spot, k: number, flat: boolean) => {
  const dx = to.x - from.x;
  const dy = to.y - from.y;

  return flat
    ? { x: from.x + dx * k, y: from.y + dy * ease(k) }
    : { x: from.x + dx * ease(k), y: from.y + dy * k };
};

const lineThrough = (points: readonly Spot[]) =>
  points.map((p, i) => `${i === 0 ? "M" : "L"}${at(p.x)} ${at(p.y)}`).join("");

const ribbon = (course: readonly Spot[], wide: (k: number) => number) => {
  const left: Spot[] = [];
  const right: Spot[] = [];

  for (const [i, p] of course.entries()) {
    const before = course[i - 1] ?? p;
    const after = course[i + 1] ?? p;
    const turn = Math.atan2(after.y - before.y, after.x - before.x);
    const half = wide(i / (course.length - 1)) / 2;
    left.push({ x: p.x + Math.sin(turn) * half, y: p.y - Math.cos(turn) * half });
    right.push({ x: p.x - Math.sin(turn) * half, y: p.y + Math.cos(turn) * half });
  }

  return `${lineThrough([...left, ...right.toReversed()])}Z`;
};

const LEAVES = {
  gunner: { at: 0.45, long: 1.2, one: 0.24, other: -0.24 },
  miner: { at: 0.62, long: 0.95, one: 0.62, other: -0.62 },
  raider: { at: 0.72, long: 1.15, one: 0.85, other: 0.1 },
} satisfies Record<Path, { at: number; long: number; one: number; other: number }>;

const leaf = (path: Path, from: Spot, turn: number, span: number) => {
  const { at: belly, long, one, other } = LEAVES[path];
  const size = span * long;
  const tip = { x: from.x + Math.cos(turn) * size, y: from.y + Math.sin(turn) * size };

  const side = (by: number) => ({
    x: from.x + Math.cos(turn + by) * size * belly,
    y: from.y + Math.sin(turn + by) * size * belly,
  });

  const [a, b] = [side(one), side(other)];

  if (path === "miner") {
    return `${lineThrough([from, a, tip, b])}Z`;
  }

  return `M${at(from.x)} ${at(from.y)}Q${at(a.x)} ${at(a.y)} ${at(tip.x)} ${at(tip.y)}Q${at(b.x)} ${at(b.y)} ${at(from.x)} ${at(from.y)}Z`;
};

const sprig = (path: Path, from: Spot, turn: number, long: number) => {
  const end = { x: from.x + Math.cos(turn) * long, y: from.y + Math.sin(turn) * long };
  const mid = { x: (from.x + end.x) / 2, y: (from.y + end.y) / 2 };

  return [
    lineThrough([from, end]),
    leaf(path, end, turn, long * 0.62),
    leaf(path, mid, turn + 0.95, long * 0.5),
    leaf(path, mid, turn - 0.95, long * 0.5),
  ].join("");
};

const CANOPY = [-0.12, -0.5, -0.9, -2.24, -2.64, -3.02, 0.3, 2.84] as const;

const canopy = (path: Path, end: Spot, box: TreeBox) => {
  const room = box.flat ? 10 : Math.min(15, box.width * 0.04);
  const out = box.flat ? 13 : 21;

  return CANOPY.map((turn) =>
    leaf(path, { x: end.x + Math.cos(turn) * out, y: end.y + Math.sin(turn) * out }, turn, room),
  ).join("");
};

const SPRIGS = [0.36, 0.64] as const;

const leavesOn = (skill: Skill, course: readonly Spot[], box: TreeBox) => {
  const { path, route, tier } = placeOf(skill);
  const end = course.at(-1);

  if (!end || tier === 1) {
    return "";
  }

  if (tier === ROWS) {
    return canopy(path, end, box);
  }

  const long = box.flat ? 9 : 17;
  const inward = route < 2 ? 1 : -1;

  return SPRIGS.map((k, i) => {
    const from = course[Math.round((course.length - 1) * k)] ?? end;
    const side = tier === 2 && i === 0 ? -inward : inward;

    if (box.flat) {
      return sprig(path, from, side * 0.8, long);
    }

    return sprig(path, from, side > 0 ? -0.55 : Math.PI + 0.55, long);
  }).join("");
};

/** Every stretch of a tree's wood, the ones nearest the ground first. */
export const growTree = (path: Path, box: TreeBox) => {
  const skills = [...new Set(ROUTES.flatMap((route) => [...routeOf(path, route)]))];
  const thin = box.flat ? FLAT_GIRTH : 1;

  return skills
    .toSorted((a, b) => placeOf(a).tier - placeOf(b).tier)
    .map((to) => {
      const { tier } = placeOf(to);
      const needs = needsOf(to);
      const from = needs ? spotOf(needs, box) : place(box, 0.5, 0.5);
      const end = spotOf(to, box);

      const course = Array.from({ length: STEPS + 1 }, (_, i) =>
        bend(from, end, i / STEPS, box.flat),
      );

      const thick = (GIRTH[tier - 1] ?? 0) * thin;
      const fine = (GIRTH[tier] ?? 0) * thin;
      const flare = (k: number) => (tier === 1 ? thick * 0.8 * (1 - k) ** 4 : 0);

      return {
        leaves: leavesOn(to, course, box),
        sap: lineThrough(course),
        to,
        wood: ribbon(course, (k) => thick + (fine - thick) * k + flare(k)),
      } satisfies Stretch;
    });
};

/** The roots, spreading along the ground. */
export const growRoots = (box: TreeBox) => {
  const foot = place(box, 0.5, 0.5);
  const reach = box.flat ? 34 : 62;

  return [-1, -0.55, 0.55, 1]
    .map((out) => {
      const deep = (1 - Math.abs(out)) * (box.flat ? 6 : 14) + 3;

      const course = Array.from({ length: 9 }, (_, i) => {
        const k = i / 8;
        const across = out * reach * k;
        const down = -10 * (1 - k) + deep * k;

        return box.flat
          ? { x: foot.x - down, y: foot.y + across }
          : { x: foot.x + across, y: foot.y + down };
      });

      return ribbon(course, (k) => (box.flat ? 7 : 12) * (1 - k) + 1);
    })
    .join("");
};

/** The skill one step over on screen: up the tree, down it, or across to the
 *  next at the same height, on to the next tree. The same one at an edge. */
export const stepSkill = (from: Skill, dx: number, dy: number) => {
  const { tier } = placeOf(from);

  if (dy > 0) {
    return needsOf(from) ?? from;
  }

  const all = PATHS.flatMap((path) => [
    ...new Set(ROUTES.flatMap((route) => [...routeOf(path, route)])),
  ]);

  if (dy < 0) {
    return all.find((skill) => needsOf(skill) === from) ?? from;
  }

  const row = all.filter((skill) => placeOf(skill).tier === tier);

  return row[row.indexOf(from) + dx] ?? from;
};

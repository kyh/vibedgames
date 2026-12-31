import type { Field } from "./map.ts";

const FIRST = [
  "Bramble",
  "Clover",
  "Foxglove",
  "Honey",
  "Lark",
  "Mossy",
  "Nettle",
  "Old",
  "Pepper",
  "Quiet",
  "Thistle",
  "Tumble",
  "Windy",
  "Woolly",
] as const;

const LAST = {
  hedges: ["Hedges", "Fields", "Paddocks"],
  hills: ["Hills", "Downs", "Tops"],
  lakes: ["Lakes", "Meres", "Ponds"],
  meadow: ["Meadow", "Green", "Common"],
  river: ["Ford", "Brook", "River"],
  rocks: ["Crags", "Stones", "Tor"],
  woods: ["Wood", "Thicket", "Copse"],
} as const;

const pick = <T>(list: readonly T[], roll: number) => list[Math.floor(roll * list.length)];

/** Name a map after what there is most of. */
export const nameOf = (
  { hills, ponds, props }: Field,
  { hedges, running }: { hedges: number; running: boolean },
  rng: () => number,
) => {
  const raised = hills.reduce((sum, h) => sum + (h.level === 1 ? h.size : h.size / 2), 0);
  const trees = props.filter((p) => p.kind === "tree").length;

  const weights = [
    ["hedges", hedges / 3],
    ["hills", raised / 520],
    ["lakes", running ? 0 : ponds.length / 11],
    ["meadow", 0.75],
    ["river", running ? 1.15 : 0],
    ["rocks", (props.length - trees) / 38],
    ["woods", trees / 230],
  ] as const;

  const [most] = weights.toSorted((a, b) => b[1] - a[1]);

  return `${pick(FIRST, rng())} ${pick(LAST[most?.[0] ?? "meadow"], rng())}`;
};

export const HALF_X = 19;
export const HALF_Z = 29;
export const BASE_Z = 24;

export interface Box {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
}

const pair = (minX: number, maxX: number, minZ: number, maxZ: number, height: number) => [
  { height, maxX, maxZ, minX, minZ },
  { height, maxX: -minX, maxZ: -minZ, minX: -maxX, minZ: -maxZ },
];

const boxes: Box[] = [
  ...pair(-14, -7.4, 14, 18, 5.6),
  ...pair(7.4, 14, 14, 18, 5.6),
  ...pair(-5.4, -1.9, 12, 13.5, 1.18),
  ...pair(5.4, 10.5, 5.3, 10, 4.6),
  ...pair(-5.4, -2.7, 3.3, 7.4, 4.45),
  ...pair(-13.75, -9.25, 5.3, 6.75, 1.18),
  ...pair(13.7, 16.25, -2.4, 2.4, 4.8),
  { height: 1.22, maxX: 1.7, maxZ: 0.64, minX: -1.7, minZ: -0.64 },
];

const packs = [
  { x: 16.5, z: 10 },
  { x: -16.5, z: -10 },
  { x: -8, z: 0 },
  { x: 8, z: 0 },
];

export interface Court {
  id: "district" | "lotus" | "skyport";
  name: string;
  stamp: string;
  tip: string;
  boxes: Box[];
  packs: typeof packs;
  flank: number;
}

export const district: Court = {
  boxes,
  flank: 9,
  id: "district",
  name: "Fold District",
  packs,
  stamp: "ROOFTOP  /  03",
  tip: "Vault the center wall for a fast flag run.",
};

const lotus: Court = {
  boxes: [
    ...pair(5.6, 12.8, 14, 17, 6.4),
    ...pair(-13.8, -5.6, 14, 17, 6.4),
    ...pair(-4.2, 1.65, 8, 10.6, 6.35),
    ...pair(7, 11.3, 5, 9.3, 6.9),
    ...pair(13.2, 16.3, -2.5, 2.5, 6.3),
    ...pair(-16, -13, 6, 7.6, 1.15),
    ...pair(4.4, 6.3, -2.1, 1.8, 1.15),
    { height: 7.4, maxX: 3.4, maxZ: 3.4, minX: -3.4, minZ: -3.4 },
  ],
  flank: 10,
  id: "lotus",
  name: "Lotus Gate",
  packs: [
    { x: -10.5, z: 9.3 },
    { x: 10.5, z: -9.3 },
    { x: -10, z: 0 },
    { x: 10, z: 0 },
  ],
  stamp: "TEMPLE  /  02",
  tip: "Flank through the gardens to bypass the shrine.",
};

const skyport: Court = {
  boxes: [
    ...pair(2.1, 8.6, 13.4, 16.8, 6.3),
    ...pair(-12, -5, 10.08, 13, 1.2),
    ...pair(-12, -5, 7, 10, 2.4),
    ...pair(3, 7.5, 4, 8, 6.6),
    ...pair(-17, -13.6, -2.5, 2.5, 6.8),
    ...pair(13, 16.6, 10.7, 15.7, 3.7),
    ...pair(-8, -4.6, -1, 1, 1.2),
    { height: 2.4, maxX: 1.8, maxZ: 1.4, minX: -1.8, minZ: -1.4 },
  ],
  flank: 11,
  id: "skyport",
  name: "Skyport 09",
  packs: [
    { x: 14.8, z: 17.9 },
    { x: -14.8, z: -17.9 },
    { x: 11, z: 0 },
    { x: -11, z: 0 },
  ],
  stamp: "RUNWAY  /  09",
  tip: "Jump up the cargo stacks to cover the runway.",
};

export const courts = [district, lotus, skyport];

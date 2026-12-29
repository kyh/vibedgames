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

export const boxes: Box[] = [
  ...pair(-14, -7.4, 14, 18, 5.6),
  ...pair(7.4, 14, 14, 18, 5.6),
  ...pair(-5.4, -1.9, 12, 13.5, 1.18),
  ...pair(5.4, 10.5, 5.3, 10, 4.6),
  ...pair(-5.4, -2.7, 3.3, 7.4, 4.45),
  ...pair(-13.75, -9.25, 5.3, 6.75, 1.18),
  ...pair(13.7, 16.25, -2.4, 2.4, 4.8),
  { height: 1.22, maxX: 1.7, maxZ: 0.64, minX: -1.7, minZ: -0.64 },
];

export const packs = [
  { x: 16.5, z: 10 },
  { x: -16.5, z: -10 },
  { x: -8, z: 0 },
  { x: 8, z: 0 },
];

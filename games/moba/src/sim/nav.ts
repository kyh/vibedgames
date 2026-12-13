import { WORLD, buildBlockers, cellElev, isRampCell } from "../data/map.ts";
import { NavGrid } from "./grid.ts";
import type { Vec2 } from "./math.ts";

let _nav: NavGrid | null = null;

export const nav = () => {
  _nav ??= new NavGrid(WORLD.width, WORLD.height, WORLD.cell, buildBlockers(), {
    elev: (c, r) => cellElev(c, r),
    ramp: (c, r) => isRampCell(c, r),
  });

  return _nav;
};

export const findPath = (from: Vec2, to: Vec2) => {
  const path = nav().findPath(from, to);

  if (!path) {
    return [{ x: to.x, y: to.y }];
  }

  return path.length > 1 ? path.slice(1) : path;
};

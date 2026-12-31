import { GRID } from "../shared/constants.ts";
import { MID, TILE, at, inPen, inside } from "./map.ts";
import type { Field, Point } from "./map.ts";
import { beyond } from "./hills.ts";
import type { Ramp } from "./relief.ts";
import { refuges, sheepReach, wolfFits, wolfReach } from "./roads.ts";

const GRASS_LEAST = 0.6;
const RAISED = { least: 0.03, most: 0.34 };
const BARE = 9;

const strays = ({ relief, tiles }: Field) => {
  const reached = sheepReach(tiles, relief);
  const out: Point[] = [];

  for (let y = 0; y < GRID; y += 1) {
    for (let x = 0; x < GRID; x += 1) {
      if (tiles[at(x, y)] === TILE.grass && reached[at(x, y)] === 0 && !inPen(x, y)) {
        out.push({ x, y });
      }
    }
  }

  return out;
};

const plant = ({ props, tiles }: Field, { x, y }: Point) => {
  tiles[at(x, y)] = TILE.tree;
  props.push({ kind: "tree", size: 1, turn: x + y, x: x + 0.5, y: y + 0.5 });
};

const dig = (field: Field, spot: Point) => {
  let best = -1;
  let least = 2;

  for (const [i, p] of field.props.entries()) {
    const far = Math.hypot(p.x - spot.x - 0.5, p.y - spot.y - 0.5) - p.size / 2;

    if (far < least) {
      best = i;
      least = far;
    }
  }

  const [gone] = best < 0 ? [] : field.props.splice(best, 1);

  if (gone) {
    const [x, y] = [gone.x - gone.size / 2, gone.y - gone.size / 2];

    for (let k = 0; k < gone.size ** 2; k += 1) {
      field.tiles[at(x + (k % gone.size), y + Math.floor(k / gone.size))] = TILE.grass;
    }
  } else {
    plant(field, spot);
  }
};

/**
 * Pull up whatever tree or stone shuts a spot off, until none is. A nook that only a cliff and
 * water make gets a tree of its own.
 */
export const mend = (field: Field, den: Point) => {
  for (let round = 0; round < 24; round += 1) {
    const lost = [...strays(field), ...refuges(field.tiles, field.relief, den)];

    if (lost.length === 0) {
      return;
    }

    const done: Point[] = [];

    for (const spot of lost) {
      if (done.every((p) => Math.hypot(p.x - spot.x, p.y - spot.y) > 4)) {
        done.push(spot);
        dig(field, spot);
      }
    }
  }
};

const widestBare = ({ relief, tiles }: Field) => {
  let widest = 0;

  for (let y = 6; y < GRID - 6; y += 2) {
    for (let x = 6; x < GRID - 6; x += 2) {
      let least = Math.hypot(x - MID, y - MID) - 6;

      for (let j = -BARE; j <= BARE; j += 1) {
        for (let i = -BARE; i <= BARE; i += 1) {
          const [cx, cy] = [x + i, y + j];

          const bump =
            inside(cx, cy) &&
            (tiles[at(cx, cy)] !== TILE.grass ||
              relief.cliff(cx, cy, "east") ||
              relief.cliff(cx, cy, "south"));

          least = bump ? Math.min(least, Math.hypot(i, j)) : least;
        }
      }

      widest = Math.max(widest, least);
    }
  }

  return widest;
};

const ownWay = ({ relief, tiles }: Field, den: Point, ramp: Ramp, ramps: Ramp[]) => {
  const shut = new Uint8Array(tiles);

  for (const { deep, dx, wide, x, y } of ramps) {
    if (x !== ramp.x || y !== ramp.y) {
      const [w, h] = dx === 0 ? [wide, deep] : [deep, wide];

      for (let k = 0; k < w * h; k += 1) {
        shut[at(x + (k % w), y + Math.floor(k / w))] = TILE.rock;
      }
    }
  }

  const foot = beyond(ramp, "foot", 1);

  return wolfReach(shut, relief, den, false)[at(Math.round(foot.x), Math.round(foot.y))] === 1;
};

/**
 * The rules every map keeps, as the ones this map breaks:
 * a wolf walks from its den to the pen and over every hill without biting a tree; a sheep can walk
 * to all the grass there is; no grass is out of every wolf's reach; every hill has two ways up or
 * more, with nothing on them; there is room to run and to build, and cover never far off.
 */
export const faults = (field: Field, den: Point) => {
  const { hills, relief, tiles } = field;
  const out: string[] = [];
  const free = wolfReach(tiles, relief, den, false);

  const walks = (p: Point) => free[at(Math.round(p.x), Math.round(p.y))] === 1;

  const say = (bad: boolean, why: string) => {
    if (bad) {
      out.push(why);
    }
  };

  say(!wolfFits(tiles, relief, den.x, den.y), "the den is blocked");
  say(![7, -7].every((y) => walks({ x: MID, y: MID + y })), "no open way from the den to the pen");
  say(strays(field).length > 0, "grass a sheep cannot walk to");
  say(refuges(tiles, relief, den).length > 0, "grass no wolf can reach");
  say(hills.length === 0, "no hills");

  for (const { ramps } of hills) {
    const ways = ramps.filter((r) => walks(beyond(r, "foot", 1)) && walks(beyond(r, "top", 1)));
    say(ramps.length < 2 || ways.length < ramps.length, "a hill without two open ways up");
    say(!ramps.every((r) => ownWay(field, den, r, ramps)), "a ramp only the hill itself leads to");
  }

  const raised = relief.level.filter((l) => l > 0).length / GRID ** 2;
  say(raised < RAISED.least || raised > RAISED.most, "too little or too much hill");
  say(tiles.filter((t) => t === TILE.grass).length < GRID ** 2 * GRASS_LEAST, "too little grass");
  say(widestBare(field) >= BARE, "a field with no cover");

  return out;
};

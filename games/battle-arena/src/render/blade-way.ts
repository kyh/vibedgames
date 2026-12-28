import { firstCover } from "../sim/cover.ts";

const WALL_DEEP = 0.4;
const LOOKS = 5;

/** How many directions a round blow is measured in. */
export const WAYS = 24;

/** How far a blow gets in each direction, by sim angle. */
export type Ways = (angle: number) => number;

/** How far a shot from here flies along (dx, dy) before something stops it. */
export const openWay = (x: number, y: number, dx: number, dy: number, most: number) =>
  Math.min(most, firstCover(x, y, x + dx * most, y + dy * most)?.far ?? most);

/** The same for a blade or a shaken floor, which needs an open way in both
 *  directions: it stops at the edge of a cliff as well as at the foot of one. */
export const bladeWay = (x: number, y: number, dx: number, dy: number, most: number) => {
  let end = openWay(x, y, dx, dy, most);

  for (let look = 0; look < LOOKS && end > 0; look += 1) {
    const back = firstCover(x + dx * end, y + dy * end, x, y);

    if (!back) {
      break;
    }

    end = Math.max(0, end - back.far - WALL_DEEP);
  }

  return end;
};

/** How far a blow struck here gets all the way round. What it throws up, and the
 *  ring that warns of it, stop at the hedge, stone or cliff that stops it. */
export const waysFrom = (x: number, y: number, most: number) => {
  const far = Array.from({ length: WAYS }, (_, i) => {
    const a = (i / WAYS) * Math.PI * 2;

    return bladeWay(x, y, Math.cos(a), Math.sin(a), most);
  });

  return (angle: number) => {
    const at = Math.round((angle / (Math.PI * 2)) * WAYS) % WAYS;

    return far[(at + WAYS) % WAYS] ?? most;
  };
};

/** Which way a burst is pushed by what stands round it, or null in the open. */
export const leanFrom = (ways: Ways, most: number, room: number) => {
  let x = 0;
  let y = 0;
  let shut = false;

  for (let i = 0; i < WAYS; i += 1) {
    const a = (i / WAYS) * Math.PI * 2;
    const lost = most - ways(a);
    shut ||= lost > most * 0.4;
    x -= Math.cos(a) * lost;
    y -= Math.sin(a) * lost;
  }

  const far = Math.hypot(x, y);

  if (!shut || far < 0.01) {
    return null;
  }

  const angle = Math.atan2(y, x);
  const step = Math.min(room, ways(angle) * 0.6);

  return { x: Math.cos(angle) * step, y: Math.sin(angle) * step };
};

/** Clips a disc drawn over p, -1 to 1, to the ways written by `showWays`. */
export const WAYS_GLSL = `
uniform float uWays[${WAYS}];
float wayAlong(vec2 p) {
  float at = (atan(p.y, p.x) / 6.283185307179586 + 1.0) * ${WAYS}.0;
  int k = int(floor(at));
  return mix(uWays[k % ${WAYS}], uWays[(k + 1) % ${WAYS}], smoothstep(0.0, 1.0, fract(at)));
}`;

/** An open disc: nothing stops it anywhere. */
export const openWays = () => Array.from({ length: WAYS }, () => 2);

/** Write how far each way goes, as a share of the drawn radius. An open way
 *  reads past the rim, so only a stopped one cuts it. */
export const showWays = (into: number[], radius: number, ways: Ways | null) => {
  for (let i = 0; i < WAYS; i += 1) {
    const far = ways ? ways((i / WAYS) * Math.PI * 2) : radius;
    into[i] = far < radius - 0.01 ? far / radius : 2;
  }
};

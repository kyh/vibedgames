import { hash2 } from "./hash.ts";
import { BOSS_HEIGHT, CAMPS, isGolemCamp, SPAWNS } from "./map.ts";
import type { MapProp } from "./map-format.ts";

export interface Decor {
  model: string;
  x: number;
  y: number;
  rot: number;
  scale: number;
  /** Topple the prop 90° on Z (fallen debris). */
  lie?: boolean;
  /** Extra Y lift above the terrain (dais-top props, wall-mounted trophies). */
  h?: number;
}

const faceSim = (dx: number, dy: number) => Math.atan2(dx, dy);

const TAU = Math.PI * 2;

let decorOverride: Decor[] | null = null;

export const setDecorOverride = (props: MapProp[] | null) => {
  decorOverride =
    props === null
      ? null
      : props.map((p) => ({
          h: p.h ?? 0,
          lie: p.lie ?? false,
          model: p.model,
          rot: p.rot,
          scale: p.scale,
          x: p.x,
          y: p.y,
        }));
};

type AddDecor = (
  model: string,
  x: number,
  y: number,
  rot: number,
  scale: number,
  more?: { lie?: boolean; h?: number },
) => void;

const dressLairs = (add: AddDecor) => {
  for (const [i, c] of CAMPS.entries()) {
    const a = Math.atan2(c.y, c.x);
    const ox = Math.cos(a);
    const oy = Math.sin(a);

    if (isGolemCamp(c)) {
      add("rocks_gold", c.x + ox * 3.4, c.y + oy * 3.4, a, 1.2);
      add("bucket_pickaxes", c.x + ox * 3 - oy * 1.8, c.y + oy * 3 + ox * 1.8, a + 1, 1);
      add("sword_shield_broken", c.x + ox * 2.8 + oy * 2.2, c.y + oy * 2.8 - ox * 2.2, a, 0.9);
      continue;
    }

    add(
      "banner_red",
      c.x + ox * 2.2 - oy * 1.9,
      c.y + oy * 2.2 + ox * 1.9,
      faceSim(-ox, -oy),
      0.85,
    );
    add(
      i % 2 === 0 ? "chest" : "chest_mimic",
      c.x + ox * 2.4,
      c.y + oy * 2.4,
      faceSim(-ox, -oy),
      0.8,
    );
  }
};

const dressThrone = (add: AddDecor) => {
  const top = { h: BOSS_HEIGHT };
  add("vampire_throne", 0, -2.7, faceSim(0, 2.9), 2.1, top);
  add("chest_gold", 2.7, 1.2, -2.2, 1, top);
  add("chest_large_gold", -2.4, -1.7, 0.9, 1, top);
  add("chest", -2.9, 1.6, 2.6, 0.9, top);

  for (let i = 0; i < 17; i += 1) {
    const a = 0.6 + i * 2.39996;
    const gap = Math.atan2(Math.sin(a + Math.PI / 2), Math.cos(a + Math.PI / 2));

    if (Math.abs(gap) < 0.5) {
      continue;
    }

    const r = 1.9 + hash2(i, 7) * 1.7;
    const model = i % 3 === 2 ? "coin_stack_medium" : "coin_stack_small";
    add(model, Math.cos(a) * r, Math.sin(a) * r, hash2(i, 11) * TAU, 0.8 + hash2(i, 3) * 0.4, top);
  }
};

const dressBases = (add: AddDecor) => {
  for (const s of SPAWNS) {
    const a = Math.atan2(s.y, s.x);

    for (const side of [-1, 1]) {
      const x = s.x - Math.cos(a) * 4.6 - Math.sin(a) * 2.6 * side;
      const y = s.y - Math.sin(a) * 4.6 + Math.cos(a) * 2.6 * side;
      add("torch_lit", x, y, a, 1);
    }

    add(
      "sword_shield_broken",
      s.x + Math.cos(a) * 3.4,
      s.y + Math.sin(a) * 3.4,
      Math.PI / 2 - a,
      0.8,
    );
  }
};

/** The default loose dressing (also the editor's RESET baseline). Trees, stones
 *  and camps are drawn from the terrain itself. */
export const buildDefaultDecor = () => {
  const out: Decor[] = [];

  const add: AddDecor = (model, x, y, rot, scale, more = {}) => {
    out.push({ h: more.h ?? 0, lie: more.lie ?? false, model, rot, scale, x, y });
  };

  dressLairs(add);
  dressThrone(add);
  dressBases(add);

  return out;
};

/** The renderer's set-dressing list: the custom-map override when one is
 *  loaded, else the default. */
export const buildDecor = () => decorOverride ?? buildDefaultDecor();

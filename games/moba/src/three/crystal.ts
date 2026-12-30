import * as T from "three";
import type { CrystalKind } from "../data/siege.ts";
import type { Stance } from "./actors.ts";
import { createInk, GRAIN } from "./pixels.ts";
import type { Ramp } from "./pixels.ts";
import { Sculpt } from "./sculpt.ts";

const SHARDS = [
  [0, 26, 14, 40, 0],
  [-20, 20, 9, 24, 0.42],
  [20, 20, 9, 24, -0.42],
  [-9, 20, 7, 20, 0.2],
  [10, 18, 7, 18, -0.22],
] as const;

const model = (ramp: Ramp) => {
  const s = new Sculpt();
  s.with(0, 1, GRAIN.brush).ball(0, 7, 0, [34, 12, 26], "rock", 18);

  for (const [i, [x, y, wide, tall, roll]] of SHARDS.entries()) {
    s.with(1, 2 + i)
      .set(x, y, i > 2 ? 11 : 0, 0, 0, roll)
      .lathe(
        0,
        0,
        [
          [wide * 0.7, -10],
          [wide, tall * 0.55],
          [0, tall + 12],
        ],
        ramp,
        6,
      );
  }

  return s.finish();
};

const cache = new Map<CrystalKind, T.BufferGeometry>();
let seeds = 0;

export const createCrystal = (kind: CrystalKind) => {
  const geometry = cache.get(kind) ?? model(kind === "storm" ? "storm" : "amber");
  cache.set(kind, geometry);
  const { material, uniforms } = createInk((seeds += 1));
  const mesh = new T.Mesh(geometry, material);
  mesh.frustumCulled = false;
  const root = new T.Group();
  root.add(mesh);

  if (kind === "storm") {
    root.scale.setScalar(1.3);
  }

  return {
    root,
    pose({ time, bearing }: Stance) {
      uniforms.joints.value[1]?.makeTranslation(0, 2 + Math.sin(time * 2.5) * 2.5, 0);
      uniforms.flash.value.w = Math.min(1, bearing?.flash ?? 0) * 0.85;
    },
    echo: () => null,
    dispose() {
      material.dispose();
    },
  };
};

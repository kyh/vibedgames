import * as T from "three";
import { beam, column } from "./beams.ts";
import { bolt } from "./bolts.ts";
import { crack } from "./cracks.ts";
import { dust } from "./dust.ts";
import { flames } from "./flames.ts";
import { flare, flash } from "./flash.ts";
import { createOmens } from "./omen.ts";
import { orb } from "./orb.ts";
import { rubble, shards } from "./rubble.ts";
import { slab } from "./slabs.ts";
import { slash } from "./slash.ts";
import { sparks } from "./sparks.ts";
import { spike } from "./spikes.ts";
import { streak } from "./streaks.ts";
import { trail } from "./trail.ts";
import type { Stage } from "./types.ts";
import { vortex } from "./vortex.ts";

/**
 * Takes one of every block, far under the floor or already over, so that `warm` of the stage finds and
 * draws it and nothing is compiled during a match. Slabs need floor to stand on: `stage.ground` must
 * have its full size by then.
 */
export const warmBlocks = (stage: Stage) => {
  const at = new T.Vector3(0, -40, 0);
  const to = new T.Vector3(0, -41, 0);
  const color = "#ffffff";
  const one = { at, color, count: 1, life: 0.01, size: 0.01, speed: 0 };
  sparks(stage, one);
  dust(stage, one);
  flames(stage, one);
  rubble(stage, one);
  shards(stage, one);
  crack(stage, { at, life: 0.01, radius: 0.01 });
  streak(stage, { from: at, life: 0.01, to });
  slash(stage, { at, color, life: 0.01, radius: 0.01, way: new T.Vector3(1, 0, 0) });
  bolt(stage, { color, from: at, life: 0.01, to });
  beam(stage, { color, from: at, life: 0.01, to, width: 0.01 });
  column(stage, { at, color, life: 0.01, width: 0.01 });
  flash(stage, { at, color, life: 0.01, size: 0.01 });
  flare(stage, { at, color, intensity: 0, life: 0.01 });
  spike(stage, { at, color, hold: 0.01, tall: 0.01, wide: 0.01 });

  createOmens(stage);

  slab(stage, {
    delay: 0,
    ember: new T.Color(0),
    heat: 0,
    hold: 0.01,
    lean: 0,
    lift: 0,
    sinks: 0.01,
    thick: 0.01,
    tilt: 0,
    width: 0.01,
    x: 0,
    z: 0,
  });

  for (const held of [
    orb(stage, { color, light: 0, size: 0.01 }),
    vortex(stage, { color, radius: 0.01, tall: 0.01 }),
    trail(stage, { seconds: 0 }),
  ]) {
    held.end();
  }
};

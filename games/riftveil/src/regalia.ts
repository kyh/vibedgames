import { skin } from "./atelier.ts";
import { painted } from "./features.ts";
import { helm } from "./helmet.ts";
import { rig } from "./rig.ts";
import type * as T from "three";
import { asset } from "./asset.ts";

export const palette = [
  0x38_ea_ff, 0xff_68_38, 0xbb_84_ff, 0xff_c7_40, 0x56_f4_9f, 0xff_5e_a6, 0x60_8f_ff, 0xeb_ff_76,
];

const response = await fetch(asset("movement.bin"));

if (!response.ok) {
  throw new Error("Missing motion tracks");
}

const packed = new Int16Array(await response.arrayBuffer());

if (packed.length !== 9 * 37 * 5 * 4) {
  throw new Error("Invalid motion tracks");
}

const keys = Float32Array.from(packed, (value) => value / 32_767);

type Glow = (c: number, size: number, parent: T.Object3D) => T.Sprite;

/** The bones and the motion that drives them, with no mesh to draw. */
export const skeleton = (scene: T.Object3D, color: number, glow: Glow, hero: number) =>
  rig(scene, color, glow, hero, keys);

export const fighter = (
  scene: T.Object3D,
  color: number,
  glow: Glow,
  hero = 0,
) => {
  const model = skeleton(scene, color, glow, hero);
  const { root, bones, head } = model;
  const knight = hero === 1;
  const mesh = skin(hero, bones);
  root.add(mesh);
  const mask = knight ? painted(head, "helmet", helm) : null;

  if (mask) {
    mask.visible = false;
    mask.scale.setScalar(0.82);
  }

  const helmet = (visible: boolean) => {
    if (mask && mesh.morphTargetInfluences) {
      mask.visible = visible;
      mesh.morphTargetInfluences[0] = Number(visible);
    }
  };

  return { ...model, helmet };
};

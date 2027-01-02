import type * as T from "three";
import { asset } from "./asset.ts";
import { loadRoster } from "./roster.ts";
import { at } from "./sim.ts";

export const palette = [
  0x38_ea_ff, 0xff_68_38, 0xbb_84_ff, 0xff_c7_40, 0x56_f4_9f, 0xff_5e_a6, 0x60_8f_ff, 0xeb_ff_76,
];

const fetchRig = async (file: string) => {
  const response = await fetch(asset(file));

  if (!response.ok) {
    throw new Error(`Missing fighter data ${file}`);
  }

  return await response.arrayBuffer();
};

const [models, magic] = await Promise.all([fetchRig("roster.bin"), fetchRig("magic.bin")]);
const roster = await loadRoster(models, magic);

export const fighter = (
  scene: T.Scene,
  color: number,
  glow: (c: number, size: number, parent: T.Object3D) => T.Sprite,
  hero = 0,
) => at(roster, hero)(scene, color, glow);

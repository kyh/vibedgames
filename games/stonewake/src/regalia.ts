import type * as T from "three";
import { asset } from "./asset.ts";
import { loadRoster } from "./roster.ts";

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

const [models, motion] = await Promise.all([fetchRig("roster.bin"), fetchRig("motion.bin")]);
const roster = await loadRoster(models, motion);

export const fighter = (scene: T.Scene, color: number, hero = 0) => {
  const spawn = roster[hero];

  if (!spawn) {
    throw new Error(`No fighter ${hero}`);
  }

  return spawn(scene, color);
};

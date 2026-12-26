import type { BannerKind } from "../scenes/banner-hud.ts";

interface Notice {
  text: string;
  hold: number;
  kind: BannerKind;
}

/** Lines the host decides on and either screen may have to say. Order is the wire code. */
export const NOTICES = [
  { hold: 900, kind: "status", text: "REINFORCEMENTS" },
  { hold: 2200, kind: "status", text: "THE SPIKES SPARE YOU, TONIGHT ONLY" },
  { hold: 1500, kind: "objective", text: "BLADE UP\nHIT IT FROM THE SIDE" },
] as const satisfies readonly Notice[];

export const REINFORCED = 0;
export const SPARED = 1;
export const BLADE_UP = 2;

import type { Run } from "../gait.ts";
import type { Key } from "../track.ts";
import { cael } from "./cael.ts";
import { iria } from "./iria.ts";
import { nyx } from "./nyx.ts";
import { ren } from "./ren.ts";
import { sola } from "./sola.ts";
import { varr } from "./varr.ts";

/** How one hero moves. */
export interface Persona {
  /** From the right wrist to the middle of its palm, in millimetres; the left one mirrors it. */
  palm: readonly [number, number, number];
  /** Whose cloth hangs from its neck. */
  scarf?: "Cael" | "Varr";
  gait: { run: Run; period: number };
  /** The second jump. */
  second: "pirouette" | "somersault";
  stance: Key;
  /** Ways to do each ability. Attacks take them in turn. */
  moves: Record<string, readonly (readonly Key[])[]>;
  /** The teleport, which starts at its arrival. */
  arrival?: string;
  /** Abilities that take the whole body through the air. */
  whole: ReadonlySet<string>;
  /** The dodge, along the way it goes, or away from it. */
  dodge: { ahead: readonly Key[]; back: readonly Key[] };
  /** How much of a dodge's turn the chest takes, from 0 to 1. */
  dodgeChest: number;
  /** How long a cast holds the arms after its release while running, in seconds. */
  follow: number;
}

export const personas: readonly Persona[] = [cael, varr, iria, sola, ren, nyx];

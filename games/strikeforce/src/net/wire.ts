import { isJsonNumber, isJsonString } from "@vibedgames/multiplayer";
import type { JsonValue } from "@vibedgames/multiplayer";
import { Vector3 } from "three";

type WireField = JsonValue | undefined;

/** A JSON array of numbers, at least `min` long, or null. */
export const nums = (v: WireField, min = 0) => {
  if (!Array.isArray(v) || v.length < min) {
    return null;
  }

  const out: number[] = [];

  for (const item of v) {
    if (!isJsonNumber(item)) {
      return null;
    }

    out.push(item);
  }

  return out;
};

export const strs = (v: WireField) => (Array.isArray(v) ? v.filter(isJsonString) : []);

export const numOr = (v: WireField, fallback: number) => (isJsonNumber(v) ? v : fallback);

/** Three numbers starting at `at`, as a vector (into `out`). */
export const vecAt = (values: readonly number[], at: number, out = new Vector3()) =>
  out.set(values[at] ?? 0, values[at + 1] ?? 0, values[at + 2] ?? 0);

/** A vector as three wire numbers, rounded to the millimetre. */
export const vecWire = (v: Vector3 | null | undefined) =>
  v
    ? [Math.round(v.x * 1000) / 1000, Math.round(v.y * 1000) / 1000, Math.round(v.z * 1000) / 1000]
    : [0, 0, 0];

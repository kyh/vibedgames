import { isJsonNumber } from "@vibedgames/multiplayer";
import type { JsonValue } from "@vibedgames/multiplayer";

/** One field of a wire JSON dictionary — unvalidated until narrowed. */
export type WireField = JsonValue | undefined;

export const numberOr = (v: WireField, fallback: number) => (isJsonNumber(v) ? v : fallback);

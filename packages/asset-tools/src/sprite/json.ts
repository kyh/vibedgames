/**
 * Hand-edited JSON (manifests, atlases) arrives shapeless. Naming the
 * parse target and narrowing through these guards keeps every consumer branch
 * on a checked domain value instead of a raw `typeof` probe.
 */
export type JsonValue = string | number | boolean | null | JsonValue[] | JsonObject;

export interface JsonObject {
  [key: string]: JsonValue | undefined;
}

/** JSON cannot encode NaN/Infinity, so finiteness alone identifies a number. */
export const isFiniteNumber = (value: JsonValue | undefined): value is number =>
  Number.isFinite(value);

export const isJsonObject = (value: JsonValue | undefined): value is JsonObject =>
  Object(value) === value && !Array.isArray(value);

/** String-keyed read from a closed const table without widening the table's type. */
export const lookup = <T>(table: Record<string, T>, key: string) => table[key];

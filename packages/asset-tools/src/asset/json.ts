import * as z from "zod/mini";

/**
 * JSON domain types and guards for the asset commands: parse the payload once
 * at the file boundary, then branch on `JsonValue` with the guards instead of
 * sniffing representations inline.
 */

export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

/**
 * `T` when every leaf is JSON, else `never`: lets a report keep its interface
 * (which has no index signature, so it never widens to `JsonValue`) and still
 * be refused at compile time if it holds a function, symbol or bigint.
 */
export type JsonCompatible<T> = T extends string | number | boolean | null | undefined
  ? T
  : T extends readonly (infer Item)[]
    ? readonly JsonCompatible<Item>[]
    : T extends object
      ? T extends (...args: never) => void
        ? never
        : { [Key in keyof T]: JsonCompatible<T[Key]> }
      : never;

export interface JsonObject {
  [key: string]: JsonValue;
}

/** `JSON.parse`, checked at the boundary into a `JsonValue`. */
export const parseJsonText = (text: string) => {
  const value: JsonValue = z.json().parse(JSON.parse(text));

  return value;
};

export const isJsonObject = (value: JsonValue | undefined): value is JsonObject =>
  Object(value) === value && !Array.isArray(value);

export const isJsonString = (value: JsonValue | undefined): value is string =>
  Object.prototype.toString.call(value) === "[object String]";

/** Finite numbers only — `NaN`/`Infinity` cannot come from JSON anyway. */
export const isFiniteJsonNumber = (value: JsonValue | undefined): value is number =>
  Number.isFinite(value);

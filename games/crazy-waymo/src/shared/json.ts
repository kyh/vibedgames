import type { JsonValue } from "@vibedgames/multiplayer";

declare global {
  interface JSON {
    /** Without a reviver, `JSON.parse` can only produce a JSON value. */
    // oxlint-disable-next-line typescript/method-signature-style -- declaration merging adds this overload to lib's `JSON.parse` only as a method; a property would redeclare `parse` with a conflicting type
    parse(text: string): JsonValue;
  }
}

/**
 * `JSON.parse`, typed at the boundary. The world files run to megabytes, so
 * unlike the SDK's `parseJson` this does not walk the result to check it.
 */
export const parseJsonText: (text: string) => JsonValue = (text) => JSON.parse(text);

import type { JsonRecord, JsonValue, PlayerLimit } from "./types.ts";

/**
 * Minimal vendored Standard Schema v1 interface (the spec is designed to be
 * copied, not depended on). Any library exposing `~standard` satisfies it.
 */
export interface StandardSchemaV1<Input = unknown, Output = Input> {
  readonly "~standard": {
    readonly version: 1;
    readonly vendor: string;
    readonly validate: (
      value: Input,
    ) => StandardSchemaResult<Output> | Promise<StandardSchemaResult<Output>>;
  };
}

export interface StandardSchemaIssue {
  readonly message: string;
  readonly path?: readonly (PropertyKey | { readonly key: PropertyKey })[] | undefined;
}

export type StandardSchemaResult<Output> =
  | { readonly value: Output; readonly issues?: undefined }
  | { readonly issues: readonly StandardSchemaIssue[] };

/**
 * Ceiling on a single websocket message, in UTF-16 code units (≈ bytes for
 * ASCII-heavy JSON). Matches Cloudflare's 1 MiB websocket frame limit — a
 * message this large would be dropped by the platform anyway, so the server
 * refuses it explicitly instead of half-processing it.
 */
export const MAX_MESSAGE_BYTES = 1_048_576;

/**
 * Maximum nesting depth for shared/player state patches. Real game state is
 * a few levels deep; hundreds signal either a cycle escaping into JSON or a
 * deliberately pathological payload built to stack-overflow naive walkers.
 */
export const MAX_STATE_DEPTH = 32;

/** Whether `value` is a JSON object: not a primitive, null or an array. */
export const isJsonObject = (value: JsonValue | undefined): value is JsonRecord =>
  Object.prototype.toString.call(value) === "[object Object]";

export const isJsonString = (value: JsonValue | undefined): value is string =>
  Object.prototype.toString.call(value) === "[object String]";

/** Finite numbers only: JSON has no `NaN` or `Infinity`. */
export const isJsonNumber = (value: JsonValue | undefined): value is number =>
  Number.isFinite(value);

export const isJsonBoolean = (value: JsonValue | undefined): value is boolean =>
  value === true || value === false;

/** Narrows anything (an engine's `any`-typed cache, a parse) to the plain JSON it holds. */
export const isJsonValue = (value: unknown): value is JsonValue => {
  if (value === null || Number.isFinite(value)) {
    return true;
  }

  if (Array.isArray(value)) {
    return value.every((item) => isJsonValue(item));
  }

  const tag = Object.prototype.toString.call(value);

  if (tag === "[object String]" || tag === "[object Boolean]") {
    return true;
  }

  return (
    tag === "[object Object]" &&
    value instanceof Object &&
    Object.values(value).every((item) => isJsonValue(item))
  );
};

/** Parses `text` as JSON, refusing anything `JSON.parse` would not give back as plain JSON. */
export const parseJson = (text: string) => {
  const parsed: unknown = JSON.parse(text);

  if (!isJsonValue(parsed)) {
    throw new TypeError("not JSON");
  }

  return parsed;
};

/** Keys that could poison prototypes when patches are merged downstream. */
export const FORBIDDEN_KEYS: ReadonlySet<string> = new Set([
  "__proto__",
  "constructor",
  "prototype",
]);

/**
 * Why `value` — a container `depth` levels down, the state itself being level
 * 1 — nests past `MAX_STATE_DEPTH` or holds a prototype key; null if neither.
 *
 * This runs on every state/player patch (the server's per-tick hot path), so
 * it iterates keys without the tuple-array allocations of Object.entries and
 * never recurses into primitives — a big array of numbers costs one container
 * check per element, keeping the walk proportional to container count, not
 * payload size. The 1 MiB message cap bounds total work.
 */
export const findNestingIssue: (value: JsonValue, depth: number) => string | null = (
  value,
  depth,
) => {
  if (depth > MAX_STATE_DEPTH) {
    return `nesting exceeds ${MAX_STATE_DEPTH} levels`;
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      if (!(item instanceof Object)) {
        continue;
      }

      const issue = findNestingIssue(item, depth + 1);

      if (issue !== null && issue !== "") {
        return issue;
      }
    }

    return null;
  }

  if (value instanceof Object) {
    for (const key in value) {
      if (!Object.hasOwn(value, key)) {
        continue;
      }

      if (FORBIDDEN_KEYS.has(key)) {
        return `forbidden key "${key}"`;
      }

      const child = value[key];

      if (child === undefined || !(child instanceof Object)) {
        continue;
      }

      const issue = findNestingIssue(child, depth + 1);

      if (issue !== null && issue !== "") {
        return issue;
      }
    }
  }

  return null;
};

/**
 * Game-agnostic structural check for a state patch: must be a plain object
 * (a string/array root would spread index keys into room state), bounded in
 * depth, and free of prototype-polluting keys. Returns a human-readable issue
 * or null when the patch is acceptable. The party server runs this on every
 * `player_state_patch` before merging; a `state_patch` is ops (`readPatch`).
 */
export const findStructuralIssue: (data: JsonValue) => string | null = (data) => {
  if (data === null || Array.isArray(data) || !(data instanceof Object)) {
    return "patch must be a plain object";
  }

  return findNestingIssue(data, 1);
};

/** Whether every key of `patch` a room's `limits` name is a number within its bounds. */
export const withinLimits = (patch: JsonRecord, limits: Record<string, PlayerLimit> | undefined) =>
  Object.entries(limits ?? {}).every(([key, { max = Infinity, min = -Infinity }]) => {
    const value = patch[key];

    return value === undefined || (isJsonNumber(value) && value >= min && value <= max);
  });

export interface SchemaViolation {
  /** Which registered schema flagged the data. */
  channel: "sharedState" | "playerState";
  /** `outgoing` = blocked before send (local bug); `incoming` = dropped on receive. */
  direction: "outgoing" | "incoming";
  /** Player id the data came from, when known (incoming player state). */
  from?: string;
  issues: readonly StandardSchemaIssue[];
  /** The full candidate state that failed (post-merge, not the raw patch). */
  data: JsonRecord;
}

export interface MultiplayerSchemas {
  /**
   * Validated against the FULL shared state after a patch merges (never a
   * partial patch), so write it to describe the whole object. States start
   * empty, so empty objects bypass validation — model required fields
   * accordingly or seed them via `initialState`.
   */
  sharedState?: StandardSchemaV1<unknown, JsonRecord>;
  /** Validated against a single player's full state. Same empty-object bypass. */
  playerState?: StandardSchemaV1<unknown, JsonRecord>;
  /** Observe violations (metrics, dev overlays). Default logs a console.warn. */
  onViolation?: (violation: SchemaViolation) => void;
}

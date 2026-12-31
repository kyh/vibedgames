import { execFileSync } from "node:child_process";

import { asJsonArray, asJsonObject, asString, parseJson } from "./json.ts";

/** How hard Codex can think, from least to most. `ultra` also hands parts of the work to subagents. */
export const EFFORTS = ["low", "medium", "high", "xhigh", "max", "ultra"] as const;

export type Effort = (typeof EFFORTS)[number];

/** What agents on Codex use unless the user says otherwise. */
export const DEFAULT_EFFORT: Effort = "ultra";

const MODELS_TIMEOUT_MS = 60_000;
const MODELS_MAX_BYTES = 64 * 1024 * 1024;

/** Reads a thinking level by its name in Codex. Null when there is none like it. */
export const parseEffort = (raw: string) =>
  EFFORTS.find((effort) => effort === raw.trim().toLowerCase()) ?? null;

/**
 * The most a model can think, up to `wanted`, by the catalog that `codex debug models` prints for
 * this login: not every plan and model has every level. Null when the catalog doesn't say.
 */
export const highestEffort = (catalog: string, model: string, wanted: Effort) => {
  const found = asJsonArray(asJsonObject(parseJson(catalog))?.models)
    ?.map(asJsonObject)
    .find((entry) => asString(entry?.slug) === model);

  const offered = new Set(
    asJsonArray(found?.supported_reasoning_levels)?.map((level) =>
      asString(asJsonObject(level)?.effort),
    ),
  );

  return (
    EFFORTS.slice(0, EFFORTS.indexOf(wanted) + 1).findLast((effort) => offered.has(effort)) ?? null
  );
};

/** `highestEffort` by the user's own Codex. Null when it cannot list its models. */
export const effortFor = (bin: string, model: string, wanted: Effort) => {
  try {
    const catalog = execFileSync(bin, ["debug", "models"], {
      encoding: "utf-8",
      maxBuffer: MODELS_MAX_BYTES,
      stdio: ["ignore", "pipe", "ignore"],
      timeout: MODELS_TIMEOUT_MS,
    });

    return highestEffort(catalog, model, wanted);
  } catch {
    return null;
  }
};

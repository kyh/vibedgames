import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { isJsonObject, isJsonString, parseJsonText } from "./json.ts";
import type { JsonValue } from "./json.ts";
import { compareStrings, prettyPath, walkFiles } from "./paths.ts";

/** Manifest filenames looked for when `--manifest` is omitted. */
export const MANIFEST_CANDIDATES = [
  "assets_index.json",
  "asset_index.json",
  "assets/assets_index.json",
  "assets/asset_index.json",
];

const resolveManifestPath = (raw: string, manifestDir: string, root: string | null) => {
  if (path.isAbsolute(raw)) {
    return path.resolve(raw);
  }

  return root !== null && root !== ""
    ? path.resolve(manifestDir, root, raw)
    : path.resolve(manifestDir, raw);
};

const metaRootOf = (payload: JsonValue) => {
  if (!isJsonObject(payload)) {
    return null;
  }

  const { meta } = payload;

  if (!isJsonObject(meta)) {
    return null;
  }

  const { root } = meta;

  return isJsonString(root) && root ? root : null;
};

const collectJsonPaths = (payload: JsonValue) => {
  const paths: string[] = [];

  const visit = (node: JsonValue) => {
    if (Array.isArray(node)) {
      for (const item of node) {
        visit(item);
      }

      return;
    }

    if (!isJsonObject(node)) {
      return;
    }

    for (const [key, value] of Object.entries(node)) {
      if (key === "path" && isJsonString(value) && value.toLowerCase().endsWith(".png")) {
        paths.push(value);
      } else {
        visit(value);
      }
    }
  };

  visit(payload);

  return paths;
};

const readManifest = (manifestPath: string) => {
  const text = readFileSync(manifestPath, "utf-8");

  try {
    return parseJsonText(text);
  } catch (error) {
    throw new Error(`The manifest must be JSON: ${manifestPath}`, { cause: error });
  }
};

/** Absolute paths of every PNG the manifest references. */
export const extractManifestPaths = (manifestPath: string) => {
  const manifestDir = path.resolve(path.dirname(manifestPath));
  const payload = readManifest(manifestPath);

  if (!isJsonObject(payload)) {
    throw new Error("JSON manifest must be an object at top-level.");
  }

  const root = metaRootOf(payload);

  return new Set(collectJsonPaths(payload).map((p) => resolveManifestPath(p, manifestDir, root)));
};

export interface ManifestCheck {
  manifest_paths: number;
  actual_pngs: number;
  missing: string[];
  extra: string[];
}

/**
 * Compare the manifest against what is actually on disk.
 *
 * `missing` is art the game ships but never declares (so it never loads);
 * `extra` is art the manifest promises but nobody shipped (so it 404s at
 * runtime). Both are silent failures without this check.
 */
export const checkManifest = (manifestPath: string, root: string) => {
  const manifestPaths = extractManifestPaths(manifestPath);
  const actualPaths = new Set(walkFiles(root, ".png").map((p) => path.resolve(p)));

  const missing = [...actualPaths].flatMap((p) => (manifestPaths.has(p) ? [] : [prettyPath(p)]));
  const extra = [...manifestPaths].flatMap((p) => (actualPaths.has(p) ? [] : [prettyPath(p)]));

  return {
    actual_pngs: actualPaths.size,
    extra: extra.toSorted(compareStrings),
    manifest_paths: manifestPaths.size,
    missing: missing.toSorted(compareStrings),
  };
};

/** Find the first manifest that exists among the conventional names. */
export const autoDetectManifest = () => MANIFEST_CANDIDATES.find((p) => existsSync(p)) ?? null;

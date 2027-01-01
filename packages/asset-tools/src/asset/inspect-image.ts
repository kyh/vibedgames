import { existsSync, readFileSync } from "node:fs";

import { readImageSize } from "../image/raster.ts";
import { runQc } from "../sprite/qc.ts";
import type { QcReport } from "../sprite/qc.ts";
import { isJsonObject, parseJsonText } from "./json.ts";
import type { Size } from "./paths.ts";
import { probeSheet } from "./sheet.ts";

type Cell = [column: number, row: number];

/** What the cells of a sheet hold, and what is wrong with them. */
export interface SheetReport {
  frameWidth: number;
  frameHeight: number;
  columns: number;
  rows: number;
  /** Cells with art, zero-based, in reading order. */
  occupied: Cell[];
  /** Cells with none, zero-based, in reading order: padding after the last frame too, which `checks` leaves out. */
  empty: Cell[];
  verdict: QcReport["verdict"];
  checks: QcReport["checks"];
}

/** One PNG, as `vg asset inspect-image` reports it. */
export interface ImageReport {
  path: string;
  width: number;
  height: number;
  /** Only when the frame size is known: given, or read from the JSON atlas beside the image. */
  sheet?: SheetReport;
}

const hasAtlas = (path: string) => {
  const atlas = path.replace(/\.[^./\\]+$/u, ".json");

  if (!existsSync(atlas)) {
    return false;
  }

  const parsed = parseJsonText(readFileSync(atlas, "utf-8"));

  return (
    isJsonObject(parsed) &&
    ["frameCount", "frameHeight", "frameWidth"].every((key) => key in parsed)
  );
};

const inReadingOrder = (cells: Cell[]) => cells.toSorted((a, b) => a[1] - b[1] || a[0] - b[0]);

const inspectSheet = (path: string, frame: Size | null) => {
  const qc = runQc(path, frame?.width ?? null, frame?.height ?? null);
  const probe = probeSheet(path, { height: qc.frameHeight, width: qc.frameWidth }, true);

  const report: SheetReport = {
    checks: qc.checks,
    columns: probe.grid.columns,
    empty: inReadingOrder(probe.empty ?? []),
    frameHeight: qc.frameHeight,
    frameWidth: qc.frameWidth,
    occupied: inReadingOrder(probe.non_empty),
    rows: probe.grid.rows,
    verdict: qc.verdict,
  };

  return report;
};

/**
 * Report a PNG's size and, once its frame size is known, its grid.
 *
 * Without a frame size only the header is parsed, so a folder of a few hundred
 * images stays effectively instant.
 */
export const inspectImage = (path: string, frame: Size | null) => {
  const size = readImageSize(path);

  if (!size) {
    throw new Error(`Could not read image dimensions: ${path}`);
  }

  const report: ImageReport = { height: size.height, path, width: size.width };

  if (frame !== null || hasAtlas(path)) {
    report.sheet = inspectSheet(path, frame);
  }

  return report;
};

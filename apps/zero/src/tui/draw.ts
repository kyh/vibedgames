import { paint, text, widthOf } from "tui";
import type { Color, Frame, Rect, StyleInput } from "tui";

import { color } from "./theme.ts";

/** A style on Zero's background, or on `bg`. */
export const style = (fg: Color, extra: StyleInput = {}, bg: Color = color.bg) =>
  ({ bg, fg, ...extra }) satisfies StyleInput;

/** `s` cut to `width` columns, ending in an ellipsis when anything was cut. */
export const truncate = (s: string, width: number) => {
  if (width <= 0) {
    return "";
  }

  return s.length > width ? `${s.slice(0, Math.max(0, width - 1))}…` : s;
};

/** `text` in rows of `width`, every row after the first indented two columns. */
export const wrapText = (value: string, width: number) => {
  if (width <= 4 || value.length <= width) {
    return [truncate(value, Math.max(1, width))];
  }

  const rows: string[] = [];
  let row = "";

  for (const word of value.split(" ")) {
    const cap = rows.length === 0 ? width : width - 2;
    const candidate = row ? `${row} ${word}` : word;

    if (candidate.length <= cap) {
      row = candidate;
      continue;
    }

    if (row) {
      rows.push(rows.length === 0 ? row : `  ${row}`);
    }

    let rest = word;

    while (rest.length > width - 2) {
      rows.push(`  ${rest.slice(0, width - 2)}`);
      rest = rest.slice(width - 2);
    }

    row = rest;
  }

  if (row) {
    rows.push(rows.length === 0 ? row : `  ${row}`);
  }

  return rows;
};

/** One piece of a line: its text and style. */
export type Part = readonly [string, StyleInput];

/** Draws parts one after another from `x`, and returns the column after the last. */
export const drawParts = (
  frame: Frame,
  x: number,
  y: number,
  parts: readonly Part[],
  clip?: Rect,
) => {
  let at = x;

  for (const [value, partStyle] of parts) {
    at = text(frame, at, y, value, partStyle, clip);
  }

  return at;
};

/**
 * Draws parts so the last ends at column `right` (exclusive), unless they would start before
 * column `after`: what a line's left side already holds wins.
 */
export const drawPartsRight = (
  frame: Frame,
  right: number,
  y: number,
  parts: readonly Part[],
  after = 0,
) => {
  const start = right - parts.reduce((n, [value]) => n + widthOf(value), 0);

  if (start >= after) {
    drawParts(frame, start, y, parts);
  }
};

interface PanelOptions {
  title: string;
  titleColor?: Color;
  bottomTitle?: string | undefined;
  borderColor: Color;
  padding?: { left?: number; right?: number; top?: number };
}

/**
 * Draws a panel on the background: the title in its top rule, and the bottom title, when given,
 * at the right of its bottom rule. Returns the rect inside its border and padding.
 */
export const drawPanel = (frame: Frame, rect: Rect, options: PanelOptions) => {
  const { title, bottomTitle, borderColor, padding = {}, titleColor = borderColor } = options;
  const { left = 0, right = 0, top = 0 } = padding;
  const border = style(borderColor);
  const bottom = rect.y + rect.rows - 1;
  const fill = (used: number) => "─".repeat(Math.max(0, rect.columns - 2 - used));

  paint(frame, rect, { bg: color.bg });
  text(frame, rect.x, rect.y, `┌${title}${fill(widthOf(title))}┐`, border, rect);

  for (let y = rect.y + 1; y < bottom; y += 1) {
    text(frame, rect.x, y, "│", border, rect);
    text(frame, rect.x + rect.columns - 1, y, "│", border, rect);
  }

  text(
    frame,
    rect.x,
    bottom,
    bottomTitle === undefined ? `└${fill(0)}┘` : `└${fill(widthOf(bottomTitle))}${bottomTitle}┘`,
    border,
    rect,
  );

  text(frame, rect.x + 1, rect.y, title, style(titleColor), rect);

  if (bottomTitle !== undefined) {
    const x = rect.x + rect.columns - 1 - widthOf(bottomTitle);

    text(frame, x, bottom, bottomTitle, style(titleColor), rect);
  }

  return {
    columns: Math.max(0, rect.columns - 2 - left - right),
    rows: Math.max(0, rect.rows - 2 - top),
    x: rect.x + 1 + left,
    y: rect.y + 1 + top,
  } satisfies Rect;
};

/** A key and what it does, for the bar at the bottom. */
export interface KeyHint {
  keys: string;
  label: string;
}

/** Rows the key bar takes: its rule and its hints. */
export const KEY_BAR_ROWS = 2;

/** Draws the key bar on the two rows from `y`: a rule, then the hints and, at the right, `right`. */
export const drawKeyBar = (
  frame: Frame,
  y: number,
  width: number,
  keys: readonly KeyHint[],
  right?: string,
) => {
  text(frame, 0, y, "─".repeat(width), style(color.border));

  const parts: Part[] = keys.flatMap((k, i) => [
    ...(i > 0 ? [["   ", style(color.ghost)] satisfies Part] : []),
    ["[", style(color.faint)],
    [k.keys, style(color.accent)],
    ["]", style(color.faint)],
    [` ${k.label}`, style(color.dim)],
  ]);

  const end = drawParts(frame, 1, y + 1, parts);

  if (right !== undefined && right !== "") {
    drawPartsRight(frame, width - 1, y + 1, [[right, style(color.accentDim)]], end + 1);
  }
};

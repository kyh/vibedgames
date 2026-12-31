import { paint, text, truncate } from "tui";
import type { Color, Frame, Key } from "tui";

import { color } from "./theme.ts";

const FOCUSED_BG = "#232333";

interface Row {
  start: number;
  text: string;
  endsLine: boolean;
}

const layoutRows = (value: string, width: number) => {
  const rows: Row[] = [];
  let offset = 0;

  for (const line of value.split("\n")) {
    if (line.length === 0) {
      rows.push({ endsLine: true, start: offset, text: "" });
    }

    for (let at = 0; at < line.length; at += width) {
      const slice = line.slice(at, at + width);
      rows.push({ endsLine: at + width >= line.length, start: offset + at, text: slice });
    }

    offset += line.length + 1;
  }

  return rows;
};

const cursorRow = (rows: Row[], cursor: number) => {
  const index = rows.findIndex(
    (row) =>
      cursor >= row.start &&
      (cursor < row.start + row.text.length ||
        (row.endsLine && cursor === row.start + row.text.length)),
  );

  return Math.max(0, index);
};

const isCtrl = (key: Key, letter: string) => key.ctrl && key.base === letter;

const navigate = (key: Key, value: string, cursor: number) => {
  if (key.name === "left") {
    return Math.max(0, cursor - 1);
  }

  if (key.name === "right") {
    return Math.min(value.length, cursor + 1);
  }

  if (key.name === "home" || isCtrl(key, "a")) {
    return value.lastIndexOf("\n", cursor - 1) + 1;
  }

  if (key.name === "end" || isCtrl(key, "e")) {
    const lineEnd = value.indexOf("\n", cursor);

    return lineEnd === -1 ? value.length : lineEnd;
  }

  return null;
};

const cursorStyle = { bg: color.accent, fg: color.bg } as const;

/** Where a field draws and how it looks this frame. */
export interface FieldView {
  x: number;
  y: number;
  /** Content columns, so long values scroll or wrap instead of overflowing. */
  width: number;
  /** Rows shown; above 1, ENTER inserts a newline instead of submitting. */
  rows: number;
  focused: boolean;
  placeholder: string;
  placeholderColor?: Color;
}

/**
 * A minimal text field: its value and cursor, the keys that edit them, and how it draws. TAB,
 * ESC, the up and down arrows and every ctrl or alt key but ctrl+a and ctrl+e are left to the
 * screen around it, which owns focus and navigation.
 */
export const createTextField = (initial: string, rows = 1) => {
  const multiline = rows > 1;
  let value = initial;
  let cursor = initial.length;

  const insert = (raw: string) => {
    const typed = multiline
      ? raw.replaceAll("\r\n", "\n").replaceAll("\r", "\n")
      : raw.replaceAll(/[\r\n]+/gu, " ");

    if (!typed) {
      return;
    }

    value = value.slice(0, cursor) + typed + value.slice(cursor);
    cursor += typed.length;
  };

  const keys = (key: Key, onSubmit?: () => void) => {
    cursor = Math.min(cursor, value.length);

    const moved = navigate(key, value, cursor);

    if (moved !== null) {
      cursor = moved;
    } else if (key.name === "backspace" || key.name === "delete") {
      if (cursor > 0) {
        value = value.slice(0, cursor - 1) + value.slice(cursor);
        cursor -= 1;
      }
    } else if (key.name === "enter") {
      if (multiline) {
        insert("\n");
      } else {
        onSubmit?.();
      }
    } else if (key.name === "paste" || (key.name === "char" && !key.ctrl && !key.alt)) {
      insert(key.text);
    }
  };

  const draw = (frame: Frame, view: FieldView) => {
    const { x, y, width, focused, placeholder, placeholderColor = color.faint } = view;
    const bg = focused ? FOCUSED_BG : color.ghost;
    const clip = { columns: width, rows: view.rows, x, y };
    const at = Math.min(cursor, value.length);

    paint(frame, clip, { bg });

    if (!value) {
      const shown = truncate(
        focused ? (placeholder.slice(0, 1) || " ") + placeholder.slice(1) : placeholder,
        width,
      );

      text(frame, x, y, shown, { bg, fg: placeholderColor }, clip);

      if (focused) {
        text(frame, x, y, shown.slice(0, 1) || " ", cursorStyle, clip);
      }

      return;
    }

    const drawRow = (rowY: number, row: string, cursorCol: number | null) => {
      text(frame, x, rowY, row, { bg, fg: color.text }, clip);

      if (cursorCol !== null) {
        text(frame, x + cursorCol, rowY, row[cursorCol] ?? " ", cursorStyle, clip);
      }
    };

    if (!multiline) {
      const start = Math.max(0, at - width + 1);

      drawRow(y, value.slice(start, start + width), focused ? at - start : null);

      return;
    }

    const laidOut = layoutRows(value, width - 1);
    const active = cursorRow(laidOut, at);
    const first = Math.max(0, Math.min(active - view.rows + 1, laidOut.length - view.rows));

    for (const [i, row] of laidOut.slice(first, first + view.rows).entries()) {
      drawRow(y + i, row.text, focused && first + i === active ? at - row.start : null);
    }
  };

  return {
    draw,
    keys,
    reset: (next: string) => {
      value = next;
      cursor = next.length;
    },
    value: () => value,
  };
};

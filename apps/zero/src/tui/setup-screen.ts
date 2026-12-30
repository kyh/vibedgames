import { existsSync } from "node:fs";

import { matchesShortcut, paint, text, widthOf, wrap } from "tui";
import type { Color, Frame, Key } from "tui";

import { hasExistingProject } from "../state.ts";
import { WISHLIST_EXAMPLE } from "../steam-wishlist.ts";
import type { AppController, Seed, SetupForm } from "./controller.ts";
import { drawKeyBar, drawPanel, drawParts, KEY_BAR_ROWS, style, truncate } from "./draw.ts";
import type { Part } from "./draw.ts";
import { createPong, PADDLE_H, pongPlayable } from "./pong.ts";
import type { Solid } from "./pong.ts";
import { createTextField } from "./text-field.ts";
import { color } from "./theme.ts";
import { VG_WORDMARK, ZERO_WORDMARK } from "./wordmark.ts";

const IDEA_EXAMPLES = [
  "a cozy roguelike about beekeeping",
  "a rhythm game where you conduct thunderstorms",
  "tower defense played from the tower's point of view",
  "a racing game for ghosts haunting a mansion",
  "a fishing RPG on the moon",
  "a puzzle game about folding tiny origami worlds",
  "a deck-builder where the cards are recipes",
  "a platformer where you play the shadow, not the hero",
  "a farming sim at the bottom of the ocean",
  "a stealth game about a museum cat at night",
  "physics golf across city rooftops",
  "an idle game about running a lighthouse",
  "a survival game inside a snow globe",
  "a detective game where the witnesses are houseplants",
  "a kart racer on library bookshelves",
  "a city builder for ants in a garden",
  "a boss rush where you befriend the bosses instead",
  "a metroidvania inside a grand piano",
  "a horde survivor as the last scarecrow in the field",
  "a dating sim for retired video game villains",
] as const;

const FOLDER_FIELD = 0;
const SOURCE_FIELD = 1;
const SEED_FIELD = 2;
const FIELD_COUNT = 3;
const IDEA_ROWS = 3;
const SOURCE_FOCUSED_BG = "#232333";
const SUBTITLE = "VIBEDGAMES // autonomous game studio";

const randomIdeaExample = () =>
  IDEA_EXAMPLES[Math.floor(Math.random() * IDEA_EXAMPLES.length)] ?? IDEA_EXAMPLES[0];

const dirHintFor = (
  controller: AppController,
  dirValue: string,
  dirPath: string,
  adopting: boolean,
) => {
  if (!dirValue) {
    return `point at a project to build on it — new games land in ${controller.defaultDirLabel()}`;
  }

  if (!existsSync(dirPath)) {
    return "folder will be created";
  }

  return adopting
    ? "✓ existing project detected — the agent builds on what's there"
    : "empty folder — the agent starts from scratch";
};

const ideaKeys = [
  { keys: "ENTER", label: "NEW LINE" },
  { keys: "TAB", label: "NEXT FIELD" },
  { keys: "ESC", label: "QUIT" },
];

const fieldKeys = [
  { keys: "TAB", label: "NEXT FIELD" },
  { keys: "ENTER", label: "START" },
  { keys: "ESC", label: "QUIT" },
];

const sourceKeys = [
  { keys: "←→", label: "SWITCH" },
  { keys: "TAB", label: "NEXT FIELD" },
  { keys: "ENTER", label: "START" },
  { keys: "ESC", label: "QUIT" },
];

const keysFor = (focus: number, from: Seed["from"]) => {
  if (focus === SOURCE_FIELD) {
    return sourceKeys;
  }

  return focus === SEED_FIELD && from === "description" ? ideaKeys : fieldKeys;
};

const centered = (outer: number, inner: number) => Math.round((outer - inner) / 2);

const drawLabel = (
  frame: Frame,
  x: number,
  y: number,
  width: number,
  label: string,
  focused: boolean,
  note = "",
) => {
  drawParts(frame, x, y, [
    [focused ? "▸ " : "  ", style(focused ? color.accent : color.faint, { bold: true })],
    [label, style(focused ? color.text : color.dim, { bold: true })],
  ]);
  text(frame, x + width - widthOf(note), y, note, style(color.faint));
};

const drawPong = (frame: Frame, pong: ReturnType<typeof createPong>, solids: Solid[]) => {
  const { columns: width, rows: height } = frame.rect;

  if (!pongPlayable(width, height)) {
    return;
  }

  const game = pong.step(frame.delta, width, height, solids);

  paint(frame, { columns: 1, rows: PADDLE_H, x: 2, y: game.leftY }, { bg: color.accentDim });
  paint(
    frame,
    { columns: 1, rows: PADDLE_H, x: width - 3, y: game.rightY },
    { bg: color.accentDim },
  );
  text(frame, game.ball.x, game.ball.y, "■", style(color.accent));
  frame.animate();
};

const drawTitle = (frame: Frame, title: Solid, lines: Part[]) => {
  const left =
    title.left + centered(title.width, Math.max(...lines.map(([line]) => widthOf(line))));

  for (const [i, [line, lineStyle]] of lines.entries()) {
    text(frame, left, title.top + i, line, lineStyle);
  }

  text(
    frame,
    title.left + centered(title.width, widthOf(SUBTITLE)),
    title.top + lines.length,
    SUBTITLE,
    style(color.faint),
  );
};

const SOURCES = [
  { from: "description", label: "describe it" },
  { from: "wishlist", label: "Steam wishlist" },
] as const;

const drawSourceRow = (
  frame: Frame,
  x: number,
  y: number,
  fieldWidth: number,
  picked: Seed["from"],
  focused: boolean,
) => {
  const bg = focused ? SOURCE_FOCUSED_BG : color.ghost;
  const rect = { columns: fieldWidth - 2, rows: 1, x: x + 2, y: y + 1 };

  drawLabel(frame, x, y, fieldWidth, "START FROM", focused);
  paint(frame, rect, { bg });
  drawParts(
    frame,
    rect.x + 1,
    rect.y,
    SOURCES.map(({ from, label }) => {
      const on = from === picked;
      const tone = on ? color.accent : color.dim;

      return [`${on ? "●" : "○"} ${label}    `, style(tone, { bold: on }, bg)] satisfies Part;
    }),
  );
  text(
    frame,
    x + 2,
    y + 2,
    picked === "description"
      ? "the agent builds what you describe"
      : "one random game from your wishlist inspires yours",
    style(color.faint),
  );
};

/**
 * The setup screen: the form that collects a new game's folder and what to start it from,
 * over a game of pong. It keeps its own values while it's shown.
 */
export const createSetupScreen = (controller: AppController, prefill: SetupForm) => {
  const folder = createTextField(prefill.dir);
  const { seed } = prefill;
  const idea = createTextField(seed.from === "description" ? seed.text : "", IDEA_ROWS);
  const link = createTextField(seed.from === "wishlist" ? seed.link : "");
  const pong = createPong();
  const ideaExample = randomIdeaExample();

  let focus = FOLDER_FIELD;
  let { from } = seed;

  const submit = () => {
    controller.submitSetup({
      dir: folder.value(),
      seed: from === "description" ? { from, text: idea.value() } : { from, link: link.value() },
    });
  };

  const typed = (key: Key) => {
    if (focus === FOLDER_FIELD) {
      folder.keys(key, submit);
    } else if (focus === SEED_FIELD && from === "wishlist") {
      link.keys(key, submit);
    } else if (focus === SEED_FIELD) {
      idea.keys(key);
    } else if (key.name === "left" || key.name === "right") {
      from = from === "description" ? "wishlist" : "description";
    } else if (key.name === "enter") {
      submit();
    }
  };

  const keys = (key: Key) => {
    const writing = focus === SEED_FIELD && from === "description";

    typed(key);

    if (matchesShortcut(key, "escape") || matchesShortcut(key, "ctrl+c")) {
      controller.quit();
    } else if (matchesShortcut(key, "shift+tab") || (key.name === "up" && !writing)) {
      focus = (focus + FIELD_COUNT - 1) % FIELD_COUNT;
    } else if (matchesShortcut(key, "tab") || (key.name === "down" && !writing)) {
      focus = (focus + 1) % FIELD_COUNT;
    }
  };

  const view = (frame: Frame, error: string | null) => {
    const { columns: width, rows: height } = frame.rect;
    const formWidth = Math.min(64, Math.max(40, width - 8));
    const fieldWidth = formWidth - 6;

    const errorLines = error !== null && error !== "" ? wrap(`✘ ${error}`, fieldWidth) : [];
    const showWordmark = height >= 30 + errorLines.length && width >= 66;
    const gap = height >= 22 + errorLines.length ? 1 : 0;

    const titleLines: Part[] = showWordmark
      ? [
          ...VG_WORDMARK.map((line) => [line, style(color.accentDim)] satisfies Part),
          ...ZERO_WORDMARK.map((line) => [line, style(color.accent)] satisfies Part),
        ]
      : [["VIBEDGAMES ZERO", style(color.accent, { bold: true })]];

    const titleWidth = Math.max(widthOf(SUBTITLE), ...titleLines.map(([line]) => widthOf(line)));
    const titleHeight = titleLines.length + 1;
    const cardHeight = 2 + 3 * FIELD_COUNT + (IDEA_ROWS - 1) + 4 * gap + errorLines.length;
    const columnHeight = titleHeight + gap + cardHeight;
    const columnTop = Math.max(0, Math.floor((height - KEY_BAR_ROWS - columnHeight) / 2));

    const title: Solid = {
      height: titleHeight,
      left: centered(width, titleWidth),
      top: columnTop,
      width: titleWidth,
    };

    const card: Solid = {
      height: cardHeight,
      left: centered(width, formWidth),
      top: columnTop + titleHeight + gap,
      width: formWidth,
    };

    paint(frame, frame.rect, { bg: color.bg });

    drawPong(frame, pong, [title, card]);
    drawTitle(frame, title, titleLines);

    const inner = drawPanel(
      frame,
      { columns: card.width, rows: card.height, x: card.left, y: card.top },
      {
        borderColor: color.borderActive,
        padding: { left: 2, right: 2, top: gap },
        title: " NEW GAME ",
      },
    );

    const dirValue = folder.value().trim();
    const dirPath = dirValue ? controller.expandPath(dirValue) : "";
    const adopting = Boolean(dirValue) && existsSync(dirPath) && hasExistingProject(dirPath);

    const drawField = (
      row: {
        label: string;
        note: string;
        field: ReturnType<typeof createTextField>;
        placeholder: string;
        rows: number;
        hint: string;
        hintTone: Color;
      },
      top: number,
      focused: boolean,
    ) => {
      drawLabel(frame, inner.x, top, fieldWidth, row.label, focused, row.note);
      row.field.draw(frame, {
        focused,
        placeholder: row.placeholder,
        rows: row.rows,
        width: fieldWidth - 2,
        x: inner.x + 2,
        y: top + 1,
      });
      text(
        frame,
        inner.x + 2,
        top + 1 + row.rows,
        truncate(row.hint, fieldWidth - 2) || " ",
        style(row.hintTone),
      );
    };

    let { y } = inner;

    drawField(
      {
        field: folder,
        hint: dirHintFor(controller, dirValue, dirPath, adopting),
        hintTone: adopting ? color.ok : color.faint,
        label: "FOLDER",
        note: "[optional]",
        placeholder: "~/games/my-prototype",
        rows: 1,
      },
      y,
      focus === FOLDER_FIELD,
    );
    y += 3 + gap;

    drawSourceRow(frame, inner.x, y, fieldWidth, from, focus === SOURCE_FIELD);
    y += 3 + gap;

    drawField(
      from === "description"
        ? {
            field: idea,
            hint: adopting
              ? "extra direction for the existing project"
              : "what should it build? the agent names it too",
            hintTone: color.faint,
            label: "INSTRUCTIONS",
            note: adopting ? "[optional]" : "",
            placeholder: ideaExample,
            rows: IDEA_ROWS,
          }
        : {
            field: link,
            hint: "the wishlist has to be public",
            hintTone: color.faint,
            label: "WISHLIST LINK",
            note: "",
            placeholder: WISHLIST_EXAMPLE,
            rows: 1,
          },
      y,
      focus === SEED_FIELD,
    );
    y += 2 + IDEA_ROWS + gap;

    for (const line of errorLines) {
      text(frame, inner.x, y, line, style(color.err));
      y += 1;
    }

    drawKeyBar(frame, height - KEY_BAR_ROWS, width, keysFor(focus, from));
  };

  return { keys, view };
};

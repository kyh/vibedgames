import { existsSync } from "node:fs";

import { matchesShortcut, paint, text, widthOf, wrap } from "tui";
import type { Frame, Key } from "tui";

import { hasExistingProject } from "../state.ts";
import type { AppController, SetupForm } from "./controller.ts";
import { drawKeyBar, drawPanel, drawParts, KEY_BAR_ROWS, style, truncate } from "./draw.ts";
import type { Part } from "./draw.ts";
import { createPong, PADDLE_H, pongPlayable } from "./pong.ts";
import type { Solid } from "./pong.ts";
import { createTextField } from "./text-field.ts";
import { color } from "./theme.ts";
import { FACTORY_WORDMARK, VG_WORDMARK } from "./wordmark.ts";

interface ModelChoice {
  name: string;
  description: string;
  runner: "claude" | "codex";
  model: string;
}

const MODEL_CHOICES: ModelChoice[] = [
  {
    description: "claude-fable-5 — highest craft",
    model: "claude-fable-5",
    name: "fable",
    runner: "claude",
  },
  { description: "claude-opus-4-8", model: "claude-opus-4-8", name: "opus", runner: "claude" },
  {
    description: "claude sonnet — cheaper loop",
    model: "sonnet",
    name: "sonnet",
    runner: "claude",
  },
  {
    description: "codex — gpt-5.6-sol",
    model: "gpt-5.6-sol",
    name: "gpt-5.6-sol",
    runner: "codex",
  },
  { description: "codex — cheaper loop", model: "gpt-5.5", name: "gpt-5.5", runner: "codex" },
];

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
const IDEA_FIELD = 1;
const SLUG_FIELD = 2;
const MODEL_FIELD = 3;
const FIELD_COUNT = 4;
const IDEA_ROWS = 3;
const MODEL_FOCUSED_BG = "#232333";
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

const slugHintFor = (slug: string, preview: string | null) => {
  if (slug.trim()) {
    return preview !== null && preview !== ""
      ? `deploys to ${preview}.vibedgames.com`
      : "invalid — lowercase letters, digits, hyphens";
  }

  return preview !== null && preview !== ""
    ? `auto: ${preview}.vibedgames.com`
    : "derived from the folder or instructions";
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

const centered = (outer: number, inner: number) => Math.round((outer - inner) / 2);

const drawLabel = (
  frame: Frame,
  x: number,
  y: number,
  width: number,
  label: string,
  focused: boolean,
) => {
  drawParts(frame, x, y, [
    [focused ? "▸ " : "  ", style(focused ? color.accent : color.faint, { bold: true })],
    [label, style(focused ? color.text : color.dim, { bold: true })],
  ]);
  text(frame, x + width - widthOf("[optional]"), y, "[optional]", style(color.faint));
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
  for (const [i, [line, lineStyle]] of lines.entries()) {
    text(frame, title.left, title.top + i, line, lineStyle);
  }

  text(
    frame,
    title.left + centered(title.width, widthOf(SUBTITLE)),
    title.top + lines.length,
    SUBTITLE,
    style(color.faint),
  );
};

const drawModelRow = (
  frame: Frame,
  x: number,
  y: number,
  fieldWidth: number,
  picked: ModelChoice,
  focused: boolean,
) => {
  const bg = focused ? MODEL_FOCUSED_BG : color.ghost;
  const rect = { columns: fieldWidth - 2, rows: 1, x: x + 2, y: y + 1 };

  drawLabel(frame, x, y, fieldWidth, "MODEL", focused);
  paint(frame, rect, { bg });
  text(
    frame,
    rect.x + 1,
    rect.y,
    picked.name,
    style(focused ? color.text : color.dim, {}, bg),
    rect,
  );
  text(
    frame,
    rect.x + rect.columns - 2,
    rect.y,
    "⇅",
    style(focused ? color.accent : color.faint, {}, bg),
  );
  text(frame, x + 2, y + 2, picked.description, style(color.faint));
};

/**
 * The setup screen: the form that collects a new game's folder, instructions, slug and model,
 * over a game of pong. It keeps its own values while it's shown.
 */
export const createSetupScreen = (controller: AppController, prefill: SetupForm) => {
  const folder = createTextField(prefill.dir);
  const idea = createTextField(prefill.idea, IDEA_ROWS);
  const slug = createTextField(prefill.slug);
  const pong = createPong();
  const ideaExample = randomIdeaExample();

  const modelChoices: [ModelChoice, ...ModelChoice[]] = [
    {
      description: `${prefill.model} via ${prefill.runner}`,
      model: prefill.model,
      name: prefill.model.replace(/^claude-/u, ""),
      runner: prefill.runner,
    },
    ...MODEL_CHOICES.filter((c) => c.model !== prefill.model || c.runner !== prefill.runner),
  ];

  let focus = FOLDER_FIELD;
  let modelIdx = 0;

  const choice = () => modelChoices[modelIdx] ?? modelChoices[0];

  const fields = [folder, idea, slug];

  const submit = () => {
    const picked = choice();

    controller.submitSetup({
      dir: folder.value(),
      idea: idea.value(),
      model: picked.model,
      runner: picked.runner,
      slug: slug.value(),
    });
  };

  const keys = (key: Key) => {
    const field = fields[focus];

    field?.keys(key, focus === IDEA_FIELD ? undefined : submit);

    if (matchesShortcut(key, "escape") || matchesShortcut(key, "ctrl+c")) {
      controller.quit();
    } else if (matchesShortcut(key, "shift+tab")) {
      focus = (focus + FIELD_COUNT - 1) % FIELD_COUNT;
    } else if (matchesShortcut(key, "tab")) {
      focus = (focus + 1) % FIELD_COUNT;
    } else if (key.name === "down" && focus === MODEL_FIELD) {
      modelIdx = (modelIdx + 1) % modelChoices.length;
    } else if (key.name === "up" && focus === MODEL_FIELD) {
      modelIdx = (modelIdx + modelChoices.length - 1) % modelChoices.length;
    } else if (key.name === "down" && focus !== IDEA_FIELD) {
      focus = (focus + 1) % FIELD_COUNT;
    } else if (key.name === "up" && focus !== IDEA_FIELD) {
      focus = (focus + FIELD_COUNT - 1) % FIELD_COUNT;
    } else if (key.name === "enter" && focus === MODEL_FIELD) {
      submit();
    }
  };

  const view = (frame: Frame, error: string | null) => {
    const { columns: width, rows: height } = frame.rect;
    const formWidth = Math.min(64, Math.max(40, width - 8));
    const fieldWidth = formWidth - 6;
    const showWordmark = height >= 33 && width >= 66;

    const titleLines: Part[] = showWordmark
      ? [
          ...VG_WORDMARK.map((line) => [line, style(color.accentDim)] satisfies Part),
          ...FACTORY_WORDMARK.map((line) => [line, style(color.accent)] satisfies Part),
        ]
      : [["VG FACTORY", style(color.accent, { bold: true })]];

    const titleWidth = Math.max(widthOf(SUBTITLE), ...titleLines.map(([line]) => widthOf(line)));
    const titleHeight = titleLines.length + 1;
    const errorLines = error !== null && error !== "" ? wrap(`✘ ${error}`, formWidth - 6) : [];
    const cardHeight = 2 + 4 + (IDEA_ROWS + 3) + 4 + 4 + errorLines.length + 1;
    const columnHeight = titleHeight + 1 + cardHeight;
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
      top: columnTop + titleHeight + 1,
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
        padding: { left: 2, right: 2, top: 1 },
        title: " NEW GAME ",
      },
    );

    const dirValue = folder.value().trim();
    const dirPath = dirValue ? controller.expandPath(dirValue) : "";
    const adopting = Boolean(dirValue) && existsSync(dirPath) && hasExistingProject(dirPath);

    const preview = controller.previewSlug({
      dir: folder.value(),
      idea: idea.value(),
      model: prefill.model,
      runner: prefill.runner,
      slug: slug.value(),
    });

    const slugValue = slug.value();

    const rows = [
      {
        field: folder,
        hint: dirHintFor(controller, dirValue, dirPath, adopting),
        hintTone: adopting ? color.ok : color.faint,
        index: FOLDER_FIELD,
        label: "FOLDER",
        placeholder: "~/games/my-prototype",
        rows: 1,
      },
      {
        field: idea,
        hint: adopting
          ? "extra direction for the existing project"
          : "what should it build? needed when starting from scratch",
        hintTone: color.faint,
        index: IDEA_FIELD,
        label: "INSTRUCTIONS",
        placeholder: ideaExample,
        rows: IDEA_ROWS,
      },
      {
        field: slug,
        hint: slugHintFor(slugValue, preview),
        hintTone:
          slugValue.trim() && (preview === null || preview === "") ? color.warn : color.faint,
        index: SLUG_FIELD,
        label: "SLUG",
        placeholder: "auto",
        rows: 1,
      },
    ];

    let { y } = inner;

    for (const row of rows) {
      const focused = focus === row.index;

      drawLabel(frame, inner.x, y, fieldWidth, row.label, focused);
      row.field.draw(frame, {
        focused,
        placeholder: row.placeholder,
        rows: row.rows,
        width: fieldWidth - 2,
        x: inner.x + 2,
        y: y + 1,
      });
      text(
        frame,
        inner.x + 2,
        y + 1 + row.rows,
        truncate(row.hint, fieldWidth - 2) || " ",
        style(row.hintTone),
      );
      y += row.rows + 3;
    }

    drawModelRow(frame, inner.x, y, fieldWidth, choice(), focus === MODEL_FIELD);
    y += 4;

    for (const line of errorLines) {
      text(frame, inner.x, y, line, style(color.err));
      y += 1;
    }

    drawKeyBar(frame, height - KEY_BAR_ROWS, width, focus === IDEA_FIELD ? ideaKeys : fieldKeys);
  };

  return { keys, view };
};

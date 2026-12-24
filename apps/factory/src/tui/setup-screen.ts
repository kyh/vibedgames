import { existsSync } from "node:fs";

import { matchesShortcut, paint, text, widthOf, wrap } from "tui";
import type { Color, Frame, Key } from "tui";

import { hasExistingProject } from "../state.ts";
import type { AppController, SetupForm } from "./controller.ts";
import { drawKeyBar, drawPanel, drawParts, KEY_BAR_ROWS, style, truncate } from "./draw.ts";
import type { Part } from "./draw.ts";
import { createPong, PADDLE_H, pongPlayable } from "./pong.ts";
import type { Solid } from "./pong.ts";
import type { Snapshot, SteamLink } from "./store.ts";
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
const STEAM_FIELD = 4;
const FIELD_COUNT = 5;
const IDEA_ROWS = 3;
const PICKER_FOCUSED_BG = "#232333";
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

const ideaHintFor = (adopting: boolean, wishlistOn: boolean) => {
  if (adopting) {
    return "extra direction for the existing project";
  }

  return wishlistOn
    ? "what should it build? empty: your wishlist decides"
    : "what should it build? needed when starting from scratch";
};

const slugHintFor = (slug: string, preview: string | null, wishlistOn: boolean) => {
  if (slug.trim()) {
    return preview !== null && preview !== ""
      ? `deploys to ${preview}.vibedgames.com`
      : "invalid — lowercase letters, digits, hyphens";
  }

  const unnamedHint = wishlistOn
    ? "name the game here if INSTRUCTIONS is empty"
    : "derived from the folder or instructions";

  return preview !== null && preview !== "" ? `auto: ${preview}.vibedgames.com` : unnamedHint;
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

const steamKeys = [
  { keys: "ENTER", label: "SIGN IN WITH STEAM" },
  { keys: "TAB", label: "SKIP" },
  { keys: "ESC", label: "QUIT" },
];

const waitingKeys = [
  { keys: "TAB", label: "SKIP" },
  { keys: "ESC", label: "QUIT" },
];

const connectedKeys = [
  { keys: "↑↓", label: "ON/OFF" },
  { keys: "ENTER", label: "START" },
  { keys: "TAB", label: "NEXT FIELD" },
  { keys: "ESC", label: "QUIT" },
];

const keysFor = (focus: number, steam: SteamLink) => {
  if (focus === IDEA_FIELD) {
    return ideaKeys;
  }

  if (focus !== STEAM_FIELD) {
    return fieldKeys;
  }

  if (steam.status === "connected") {
    return connectedKeys;
  }

  return steam.status === "off" ? steamKeys : waitingKeys;
};

interface Picker {
  label: string;
  value: string;
  hint: string;
  hintTone: Color;
  arrows: boolean;
}

const steamPicker = (steam: SteamLink, used: boolean) => {
  const label = "STEAM WISHLIST";

  switch (steam.status) {
    case "signing-in": {
      return {
        hint:
          steam.url === null
            ? "opening your browser"
            : `finish in your browser, or open ${steam.url}`,
        hintTone: color.accent,
        label,
        arrows: false,
        value: "signing in…",
      } satisfies Picker;
    }

    case "connected": {
      return {
        hint: used
          ? `✓ ${steam.account.name}'s wishlist inspires the idea and look`
          : `${steam.account.name}'s wishlist is not used for this game`,
        hintTone: used ? color.ok : color.faint,
        label,
        arrows: true,
        value: used ? "on" : "off",
      } satisfies Picker;
    }

    default: {
      return {
        hint: steam.error ?? "use your Steam wishlist to inspire the idea and look",
        hintTone: steam.error === null ? color.faint : color.warn,
        label,
        arrows: false,
        value: "not connected",
      } satisfies Picker;
    }
  }
};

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
  if (title.height === 0) {
    return;
  }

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

const errorLinesOf = (error: string | null, width: number) =>
  error !== null && error !== "" ? wrap(`✘ ${error}`, width) : [];

const cardRows = (ideaRows: number, gap: number) =>
  2 + gap + 3 * FIELD_COUNT + (ideaRows - 1) + gap * FIELD_COUNT;

const drawPickerRow = (
  frame: Frame,
  x: number,
  y: number,
  fieldWidth: number,
  picker: Picker,
  focused: boolean,
) => {
  const bg = focused ? PICKER_FOCUSED_BG : color.ghost;
  const rect = { columns: fieldWidth - 2, rows: 1, x: x + 2, y: y + 1 };

  drawLabel(frame, x, y, fieldWidth, picker.label, focused);
  paint(frame, rect, { bg });
  text(
    frame,
    rect.x + 1,
    rect.y,
    picker.value,
    style(focused ? color.text : color.dim, {}, bg),
    rect,
  );

  if (picker.arrows) {
    text(
      frame,
      rect.x + rect.columns - 2,
      rect.y,
      "⇅",
      style(focused ? color.accent : color.faint, {}, bg),
    );
  }

  text(frame, x + 2, y + 2, truncate(picker.hint, fieldWidth - 2), style(picker.hintTone));
};

/**
 * The setup screen: the form that collects a new game's folder, instructions, slug, model
 * and Steam wishlist, over a game of pong. It keeps its own values while it's shown.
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
  let { useSteam } = prefill;

  const steamOn = () => useSteam ?? true;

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
      useSteam,
    });
  };

  const pickerKeys = (key: Key, steam: SteamLink) => {
    const steps = key.name === "up" || key.name === "down";

    if (focus === MODEL_FIELD && steps) {
      const step = key.name === "down" ? 1 : modelChoices.length - 1;

      modelIdx = (modelIdx + step) % modelChoices.length;

      return true;
    }

    if (focus === STEAM_FIELD && steps && steam.status === "connected") {
      useSteam = !steamOn();

      return true;
    }

    if (focus === STEAM_FIELD && key.name === "enter" && steam.status !== "connected") {
      useSteam = true;
      controller.connectSteam();

      return true;
    }

    return false;
  };

  const keys = (key: Key, steam: SteamLink) => {
    const field = fields[focus];

    if (pickerKeys(key, steam)) {
      return;
    }

    field?.keys(key, focus === IDEA_FIELD ? undefined : submit);

    if (matchesShortcut(key, "escape") || matchesShortcut(key, "ctrl+c")) {
      controller.quit();
    } else if (matchesShortcut(key, "shift+tab")) {
      focus = (focus + FIELD_COUNT - 1) % FIELD_COUNT;
    } else if (matchesShortcut(key, "tab")) {
      focus = (focus + 1) % FIELD_COUNT;
    } else if (key.name === "down" && focus !== IDEA_FIELD) {
      focus = (focus + 1) % FIELD_COUNT;
    } else if (key.name === "up" && focus !== IDEA_FIELD) {
      focus = (focus + FIELD_COUNT - 1) % FIELD_COUNT;
    } else if (key.name === "enter" && focus >= MODEL_FIELD) {
      submit();
    }
  };

  const view = (
    frame: Frame,
    { setupError: error, steam }: Pick<Snapshot, "setupError" | "steam">,
  ) => {
    const { columns: width, rows: height } = frame.rect;
    const formWidth = Math.min(64, Math.max(40, width - 8));
    const fieldWidth = formWidth - 6;
    const showWordmark = height >= 37 && width >= 66;
    const gap = height >= 30 ? 1 : 0;

    const titleLines: Part[] = showWordmark
      ? [
          ...VG_WORDMARK.map((line) => [line, style(color.accentDim)] satisfies Part),
          ...FACTORY_WORDMARK.map((line) => [line, style(color.accent)] satisfies Part),
        ]
      : [["VG FACTORY", style(color.accent, { bold: true })]];

    const titleWidth = Math.max(widthOf(SUBTITLE), ...titleLines.map(([line]) => widthOf(line)));
    const errorLines = errorLinesOf(error, fieldWidth);
    const fullHeight = titleLines.length + 1 + gap + cardRows(IDEA_ROWS, gap) + errorLines.length;
    const crowded = errorLines.length > 0 && fullHeight > height - KEY_BAR_ROWS;
    const titleHeight = crowded ? 0 : titleLines.length + 1;
    const ideaRows = crowded ? 1 : IDEA_ROWS;
    const cardHeight = cardRows(ideaRows, gap) + errorLines.length;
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

    const preview = controller.previewSlug({
      dir: folder.value(),
      idea: idea.value(),
      model: prefill.model,
      runner: prefill.runner,
      slug: slug.value(),
      useSteam,
    });

    const slugValue = slug.value();
    const wishlistOn = steamOn() && steam.status === "connected";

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
        hint: ideaHintFor(adopting, wishlistOn),
        hintTone: color.faint,
        index: IDEA_FIELD,
        label: "INSTRUCTIONS",
        placeholder: ideaExample,
        rows: ideaRows,
      },
      {
        field: slug,
        hint: slugHintFor(slugValue, preview, wishlistOn),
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
      y += row.rows + 2 + gap;
    }

    const pickers = [
      {
        index: MODEL_FIELD,
        picker: {
          hint: choice().description,
          hintTone: color.faint,
          label: "MODEL",
          arrows: true,
          value: choice().name,
        } satisfies Picker,
      },
      { index: STEAM_FIELD, picker: steamPicker(steam, steamOn()) },
    ];

    for (const { index, picker } of pickers) {
      drawPickerRow(frame, inner.x, y, fieldWidth, picker, focus === index);
      y += 3 + gap;
    }

    for (const line of errorLines) {
      text(frame, inner.x, y, line, style(color.err));
      y += 1;
    }

    drawKeyBar(frame, height - KEY_BAR_ROWS, width, keysFor(focus, steam));
  };

  return { keys, view };
};

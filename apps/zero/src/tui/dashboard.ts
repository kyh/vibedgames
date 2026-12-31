import { matchesShortcut, paint, text, widthOf, wrap } from "tui";
import type { Frame, Key, Rect } from "tui";

import { spendNote } from "../reporter.ts";
import type { BacklogItem } from "./backlog.ts";
import type { AppController } from "./controller.ts";
import {
  drawKeyBar,
  drawPanel,
  drawParts,
  drawPartsRight,
  KEY_BAR_ROWS,
  style,
  truncate,
  wrapText,
} from "./draw.ts";
import type { Part } from "./draw.ts";
import type { FeedLine, Snapshot, Tone } from "./store.ts";
import { createTextField } from "./text-field.ts";
import { color } from "./theme.ts";

export const SPINNER = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"] as const;
const BACKLOG_WIDTH = 36;
const STEER_HELP = "ENTER apply · ESC cancel · empty clears the directive";
const CHECKPOINT_LABEL = "⏸ CHECKPOINT ";
const DIRECTIVE_LABEL = "◈ DIRECTIVE ";

export const toneColor = {
  error: color.err,
  info: color.accentDim,
  marker: color.accent,
  success: color.ok,
  text: color.text,
  tool: color.dim,
  warn: color.warn,
} satisfies Record<Tone, string>;

export const fmtElapsed = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));

  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

const runStatus = (running: boolean, stopping: boolean, paused: boolean) => {
  if (!running) {
    return { dot: color.faint, label: "STOPPED" };
  }

  if (stopping) {
    return { dot: color.warn, label: "STOPPING" };
  }

  return paused ? { dot: color.warn, label: "PAUSED" } : { dot: color.ok, label: "RUNNING" };
};

const ideaLine = ({ setup, state }: Snapshot) => {
  if (state !== null && state.inspiration !== null) {
    return `inspired by ${state.inspiration.name}`;
  }

  if (setup !== null && setup.idea !== "") {
    return setup.idea;
  }

  if (state !== null && state.wishlist !== null) {
    return "(from a Steam wishlist)";
  }

  return setup?.existingProject === false ? "(from your references)" : "(existing project)";
};

const deployStatus = (setup: Snapshot["setup"], approvalPending: boolean) => {
  if (setup?.noShip === true) {
    return { fg: color.faint, text: "DEPLOY OFF (--skip-ship)" };
  }

  if (setup?.autoDeploy === true) {
    return { fg: color.warn, text: "DEPLOY AUTO" };
  }

  if (approvalPending) {
    return { fg: color.accent, text: "APPROVAL PENDING — ships at the next release point" };
  }

  return { fg: color.dim, text: "DEPLOY GATED — [A] approves one release" };
};

const idleMessage = (running: boolean, stopping: boolean) => {
  if (!running) {
    return "stopped — [ENTER] resumes from the saved phase";
  }

  return stopping ? "stopping — waiting for the current step to wrap up" : "between steps…";
};

const keyHints = (running: boolean, stopping: boolean, paused: boolean) => {
  if (!running) {
    return [
      { keys: "ENTER", label: "RESUME" },
      { keys: "I", label: "STEER" },
      { keys: "A", label: "APPROVE" },
      { keys: "Q", label: "EXIT" },
    ];
  }

  if (stopping) {
    return [{ keys: "Q", label: "FORCE QUIT" }];
  }

  return [
    { keys: "A", label: "APPROVE" },
    { keys: "S", label: "STOP" },
    { keys: "⇧S", label: "STOP@RELEASE" },
    { keys: "P", label: paused ? "RESUME" : "PAUSE" },
    { keys: "I", label: "STEER" },
    { keys: "Q", label: "QUIT" },
  ];
};

/** The feed as rows of `width`: text lines wrap, the rest are cut. */
export const feedRows = (feed: readonly FeedLine[], width: number) => {
  const rows: { tone: Tone; text: string; bold: boolean }[] = [];

  for (const line of feed) {
    const bold = line.tone === "marker";

    if (line.tone === "text") {
      for (const row of wrapText(line.text, width)) {
        rows.push({ bold, text: row, tone: line.tone });
      }
    } else {
      rows.push({ bold, text: truncate(line.text, width), tone: line.tone });
    }
  }

  return rows;
};

const glyphColor = (item: BacklogItem) => {
  if (item.done) {
    return color.ok;
  }

  return item.priority <= 1 ? color.err : color.accent;
};

export const drawHeader = (frame: Frame, snapshot: Snapshot, width: number) => {
  const { setup, state, running, stopping, paused } = snapshot;
  const status = runStatus(running, stopping, paused);

  const idea = ideaLine(snapshot);

  const left = 21 + (setup?.slug.length ?? 0);

  const end = drawParts(frame, 1, 0, [
    ["VIBEDGAMES ZERO", style(color.accent, { bold: true })],
    [" // ", style(color.faint)],
    [setup?.slug ?? "", style(color.text, { bold: true })],
    [`  ${truncate(idea, Math.max(0, width - left - 36))}`, style(color.dim)],
  ]);

  drawPartsRight(
    frame,
    width - 1,
    0,
    [
      ["●", style(status.dot)],
      [` ${status.label}`, style(color.dim, { bold: true })],
      ["  │  ", style(color.ghost)],
      [state === null ? "" : spendNote(state), style(color.text, { bold: true })],
    ],
    end,
  );
  text(frame, 0, 1, "─".repeat(width), style(color.border));
};

const drawStatusRow = (frame: Frame, snapshot: Snapshot, width: number, y: number) => {
  const { setup, state, approvalPending } = snapshot;
  const deploy = deployStatus(setup, approvalPending);

  const end = drawParts(frame, 1, y, [
    ["PHASE ", style(color.faint)],
    [(state?.phase ?? "…").toUpperCase(), style(color.accent, { bold: true })],
    [`  CYCLE ${state?.cycle ?? 0}`, style(color.faint)],
    [`  ITER ${state?.iteration ?? 0}`, style(color.faint)],
    ["  │  ", style(color.ghost)],
    [deploy.text, style(deploy.fg)],
  ]);

  if (setup) {
    drawPartsRight(
      frame,
      width - 1,
      y,
      [[`${setup.runner} · ${setup.model}`, style(color.faint)]],
      end + 1,
    );
  }
};

const drawBacklog = (
  frame: Frame,
  rect: Rect,
  backlog: readonly BacklogItem[],
  maxRows: number,
) => {
  const done = backlog.filter((b) => b.done).length;
  const visible = backlog.slice(0, Math.max(1, maxRows));
  const width = rect.columns - 4;

  const inner = drawPanel(frame, rect, {
    borderColor: color.border,
    bottomTitle: backlog.length > 0 ? ` ${done}/${backlog.length} DONE ` : undefined,
    padding: { left: 1, right: 1 },
    title: " BACKLOG ",
  });

  const clip = inner;

  if (backlog.length === 0) {
    text(
      frame,
      inner.x,
      inner.y,
      truncate("empty — the director fills this as it plans", width),
      style(color.faint),
      clip,
    );

    return;
  }

  for (const [i, item] of visible.entries()) {
    const tag = item.type ? `[${item.type}] ` : "";

    drawParts(
      frame,
      inner.x,
      inner.y + i,
      [
        [`${item.done ? "✓" : "▸"} `, style(glyphColor(item))],
        [
          truncate(`${tag}${item.title}`, Math.max(4, width - 2)),
          style(item.done ? color.faint : color.dim),
        ],
      ],
      clip,
    );
  }

  if (backlog.length > visible.length) {
    text(
      frame,
      inner.x,
      inner.y + visible.length,
      `  +${backlog.length - visible.length} more`,
      style(color.ghost),
      clip,
    );
  }
};

const drawFeed = (
  frame: Frame,
  activity: Rect,
  rows: readonly ReturnType<typeof feedRows>[number][],
  scrolledUp: number,
) => {
  const maxScroll = Math.max(0, rows.length - activity.rows);
  const offset = maxScroll - Math.min(scrolledUp, maxScroll);
  const content = { ...activity, columns: Math.max(0, activity.columns - 2), x: activity.x + 1 };

  for (const [i, row] of rows.slice(offset, offset + activity.rows).entries()) {
    text(
      frame,
      content.x,
      content.y + i,
      truncate(row.text, content.columns) || " ",
      style(toneColor[row.tone], { bold: row.bold }),
      content,
    );
  }

  return maxScroll;
};

const drawDirective = (frame: Frame, top: number, lines: readonly string[]) => {
  let y = top;

  for (const [i, line] of lines.entries()) {
    if (i === 0) {
      text(frame, 1, y, DIRECTIVE_LABEL, style(color.accentDim));
    }

    text(frame, 1 + widthOf(DIRECTIVE_LABEL), y, line, style(color.dim));
    y += 1;
  }

  return y;
};

const drawCheckpoint = (
  frame: Frame,
  y: number,
  width: number,
  lines: readonly string[],
  right: readonly Part[],
) => {
  let end = 0;

  for (const [i, line] of lines.entries()) {
    if (i === 0) {
      text(frame, 1, y, CHECKPOINT_LABEL, style(color.warn, { bold: true }));
    }

    end = Math.max(end, text(frame, 1 + widthOf(CHECKPOINT_LABEL), y + i, line, style(color.text)));
  }

  drawPartsRight(frame, width - 1, y, right, end);
};

const drawTurn = (
  frame: Frame,
  y: number,
  width: number,
  turn: NonNullable<Snapshot["turn"]>,
  now: number,
) => {
  const end = drawParts(frame, 1, y, [
    [`${SPINNER[Math.floor(now / 250) % SPINNER.length] ?? SPINNER[0]} `, style(color.accent)],
    [`${turn.emoji} ${turn.role}`, style(color.text, { bold: true })],
    [
      ` — ${turn.phase} · cycle ${turn.cycle}${turn.iteration === null ? "" : ` · iteration ${turn.iteration}`}`,
      style(color.dim),
    ],
  ]);

  drawPartsRight(
    frame,
    width - 1,
    y,
    [[`${fmtElapsed(now - turn.startedAt)} · ${turn.events} events`, style(color.dim)]],
    end + 1,
  );
};

/**
 * The dashboard: the run's header and status, the activity feed (which the arrows and page keys
 * scroll), the backlog, the turn or checkpoint bar, and the steering overlay.
 */
export const createDashboard = (controller: AppController) => {
  const steer = createTextField("");
  let steering = false;
  let scrolledUp = 0;
  let lastMaxScroll = 0;
  let lastPage = 1;

  const keys = (key: Key, snapshot: Snapshot) => {
    if (steering) {
      if (matchesShortcut(key, "escape")) {
        steering = false;

        return;
      }

      steer.keys(key, () => {
        controller.redirect(steer.value());
        steer.reset("");
        steering = false;
      });

      return;
    }

    const fromBottom = Math.min(scrolledUp, lastMaxScroll);

    if (key.name === "up") {
      scrolledUp = Math.min(lastMaxScroll, fromBottom + 1);
    } else if (key.name === "down") {
      scrolledUp = Math.max(0, fromBottom - 1);
    } else if (key.name === "pageup") {
      scrolledUp = Math.min(lastMaxScroll, fromBottom + lastPage);
    } else if (key.name === "pagedown") {
      scrolledUp = Math.max(0, fromBottom - lastPage);
    }

    const typed = key.name === "char" ? key.text : "";

    if (matchesShortcut(key, "ctrl+c") || typed === "q") {
      controller.quit();
    } else if (typed === "S") {
      controller.stopAtRelease();
    } else if (typed === "s") {
      controller.stop();
    } else if (typed === "a") {
      controller.approve();
    } else if (typed === "p") {
      controller.togglePause();
    } else if (typed === "i") {
      steer.reset(snapshot.directive ?? "");
      steering = true;
    } else if (key.name === "enter") {
      if (snapshot.checkpoint) {
        controller.continueNow();
      } else {
        controller.resume();
      }
    }
  };

  const drawSteer = (frame: Frame) => {
    const { columns: width, rows: height } = frame.rect;
    const overlayWidth = Math.min(70, width - 4);
    const help = wrap(STEER_HELP, Math.max(1, overlayWidth - 4));

    const inner = drawPanel(
      frame,
      {
        columns: overlayWidth,
        rows: 4 + help.length,
        x: Math.max(1, Math.floor((width - overlayWidth) / 2)),
        y: Math.max(1, Math.floor(height / 2) - 3),
      },
      {
        borderColor: color.borderActive,
        padding: { left: 1, right: 1, top: 1 },
        title: " STEER THE AGENT ",
      },
    );

    steer.draw(frame, {
      focused: true,
      placeholder: "e.g. focus on mobile controls; make the boss easier",
      rows: 1,
      width: overlayWidth - 4,
      x: inner.x,
      y: inner.y,
    });

    for (const [i, line] of help.entries()) {
      text(frame, inner.x, inner.y + 1 + i, line, style(color.faint));
    }
  };

  const view = (frame: Frame, snapshot: Snapshot, now: number) => {
    const { columns: width, rows: height } = frame.rect;
    const { running, stopping, paused, turn, checkpoint, directive } = snapshot;
    const showBacklog = width >= 96;

    const directiveLines =
      directive === null || directive === ""
        ? []
        : wrap(directive, Math.max(1, width - 2 - widthOf(DIRECTIVE_LABEL)));

    const checkpointLeft = checkpoint
      ? Math.max(0, Math.ceil((checkpoint.deadline - now) / 1000))
      : 0;

    const checkpointRight: Part[] = [
      [` continuing in ${checkpointLeft}s `, style(color.warn)],
      ["· ENTER continue · I respond · S stop", style(color.dim)],
    ];

    const checkpointLines = checkpoint
      ? wrap(
          checkpoint.message,
          Math.max(
            1,
            width -
              2 -
              widthOf(CHECKPOINT_LABEL) -
              checkpointRight.reduce((n, [v]) => n + widthOf(v), 0),
          ),
        )
      : [];

    const barRows = checkpoint ? Math.max(1, checkpointLines.length) : 1;
    const middleTop = 3;

    const middleRows = Math.max(
      2,
      height - middleTop - directiveLines.length - barRows - KEY_BAR_ROWS,
    );

    const activityWidth = showBacklog ? width - BACKLOG_WIDTH : width;

    paint(frame, frame.rect, { bg: color.bg });
    drawHeader(frame, snapshot, width);
    drawStatusRow(frame, snapshot, width, 2);

    const activity = drawPanel(
      frame,
      { columns: activityWidth, rows: middleRows, x: 0, y: middleTop },
      { borderColor: color.border, title: " ACTIVITY " },
    );

    const rows = feedRows(snapshot.feed, Math.max(8, activityWidth - 7));
    const maxScroll = drawFeed(frame, activity, rows, scrolledUp);

    lastMaxScroll = maxScroll;
    lastPage = Math.max(1, activity.rows - 1);

    if (showBacklog) {
      drawBacklog(
        frame,
        { columns: BACKLOG_WIDTH, rows: middleRows, x: width - BACKLOG_WIDTH, y: middleTop },
        snapshot.backlog,
        Math.max(1, height - 9),
      );
    }

    let y = middleTop + middleRows;

    y = drawDirective(frame, y, directiveLines);

    if (checkpoint) {
      drawCheckpoint(frame, y, width, checkpointLines, checkpointRight);
    } else if (turn) {
      drawTurn(frame, y, width, turn, now);
    } else {
      text(frame, 1, y, idleMessage(running, stopping), style(running ? color.dim : color.faint));
    }

    const live = snapshot.state?.deployUrl;

    drawKeyBar(
      frame,
      height - KEY_BAR_ROWS,
      width,
      keyHints(running, stopping, paused),
      live !== undefined && live !== null && live !== ""
        ? truncate(`LIVE ▸ ${live}`, 40)
        : undefined,
    );

    if (steering) {
      drawSteer(frame);
    }
  };

  return { keys, view };
};

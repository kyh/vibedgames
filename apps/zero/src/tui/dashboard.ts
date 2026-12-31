import { matchesShortcut, paint, text, widthOf, wrap } from "tui";
import type { Frame, Key, Rect } from "tui";

import { ROLES } from "../agents.ts";
import type { Thread } from "../orchestrator/store.ts";
import { isBusy, phaseOf } from "../orchestrator/view.ts";
import type { ProjectView } from "../orchestrator/view.ts";
import { spendNote } from "../reporter.ts";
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

const SPINNER = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"] as const;
const THREADS_WIDTH = 36;
const WHO_WIDTH = 13;
const STEER_HELP = "ENTER apply · ESC cancel · empty clears the directive";
const DIRECTIVE_LABEL = "◈ DIRECTIVE ";

const toneColor = {
  error: color.err,
  info: color.accentDim,
  marker: color.accent,
  success: color.ok,
  text: color.text,
  tool: color.dim,
  warn: color.warn,
  zero: color.text,
} satisfies Record<Tone, string>;

const fmtElapsed = (ms: number) => {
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

const deployStatus = ({ approvalPending, project, setup }: Snapshot) => {
  if (setup?.noShip === true) {
    return { fg: color.faint, text: "DEPLOY OFF (--skip-ship)" };
  }

  if (setup?.autoDeploy === true) {
    return { fg: color.warn, text: "DEPLOY AUTO" };
  }

  if (approvalPending) {
    return { fg: color.accent, text: "APPROVAL PENDING — ships the next build that passes" };
  }

  if (project?.ready === true) {
    return { fg: color.accent, text: "READY TO PUBLISH — [A] approves this build" };
  }

  return { fg: color.dim, text: "DEPLOY GATED — [A] approves one release" };
};

const idleMessage = (running: boolean, stopping: boolean) => {
  if (!running) {
    return "stopped — [ENTER] resumes where it left off";
  }

  return stopping ? "stopping — wrapping up" : "between turns…";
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

const feedRows = (feed: readonly FeedLine[], width: number) =>
  feed.flatMap(({ text: line, tone, who }) => {
    const bold = tone === "marker" || tone === "zero";
    const room = width - (who === "" ? 0 : WHO_WIDTH);
    const lines = tone === "tool" ? [truncate(line, room)] : wrapText(line, room);

    return lines.map((row, i) => ({ bold, first: i === 0, text: row, tone, who }));
  });

const threadMark = ({ state }: Thread) => {
  switch (state) {
    case "working":
    case "landing": {
      return { fg: color.accent, mark: "▸" };
    }

    case "failed": {
      return { fg: color.err, mark: "✘" };
    }

    case "queued": {
      return { fg: color.faint, mark: "○" };
    }

    case "idle":
    case "resolved": {
      return { fg: color.ok, mark: "✓" };
    }

    default: {
      throw new Error(`unhandled thread state ${JSON.stringify(state)}`);
    }
  }
};

const isDone = ({ state }: Thread) => state === "idle" || state === "resolved";

const inOrder = (threads: readonly Thread[]) => [
  ...threads.filter(isBusy),
  ...threads.filter(({ state }) => state === "queued"),
  ...threads.filter(({ state }) => state === "failed").toReversed(),
  ...threads.filter(isDone).toReversed(),
];

const drawHeader = (frame: Frame, snapshot: Snapshot, width: number) => {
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
  const { project, setup, state } = snapshot;
  const deploy = deployStatus(snapshot);

  const end = drawParts(frame, 1, y, [
    ["PHASE ", style(color.faint)],
    [
      (project === null ? "…" : phaseOf(project.threads)).toUpperCase(),
      style(color.accent, { bold: true }),
    ],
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

const drawThreads = (frame: Frame, rect: Rect, threads: readonly Thread[]) => {
  const done = threads.filter(isDone).length;
  const width = rect.columns - 4;

  const clip = drawPanel(frame, rect, {
    borderColor: color.border,
    bottomTitle: threads.length > 0 ? ` ${done}/${threads.length} DONE ` : undefined,
    padding: { left: 1, right: 1 },
    title: " THREADS ",
  });

  if (threads.length === 0) {
    text(
      frame,
      clip.x,
      clip.y,
      truncate("empty — zero starts them as it plans", width),
      style(color.faint),
      clip,
    );

    return;
  }

  const shown = threads.length > clip.rows ? clip.rows - 1 : threads.length;

  for (const [i, thread] of inOrder(threads).slice(0, shown).entries()) {
    const { fg, mark } = threadMark(thread);

    drawParts(
      frame,
      clip.x,
      clip.y + i,
      [
        [`${mark} `, style(fg)],
        [
          truncate(`[${thread.role}] ${thread.title}`, Math.max(4, width - 2)),
          style(isDone(thread) ? color.faint : color.dim),
        ],
      ],
      clip,
    );
  }

  if (threads.length > shown) {
    text(
      frame,
      clip.x,
      clip.y + shown,
      `  +${threads.length - shown} more`,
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
    const indent = row.who === "" ? 0 : WHO_WIDTH;

    if (row.first && row.who !== "") {
      text(frame, content.x, content.y + i, row.who, style(color.accentDim), content);
    }

    text(
      frame,
      content.x + indent,
      content.y + i,
      truncate(row.text, content.columns - indent) || " ",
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

const drawWork = (
  frame: Frame,
  y: number,
  width: number,
  { project, events, now }: { project: ProjectView; events: number; now: number },
) => {
  const busy = project.threads.filter(isBusy);
  const [only] = busy;

  const elapsed = ({ started }: Thread) => fmtElapsed(now - Date.parse(started));
  const bold = style(color.text, { bold: true });
  const dim = style(color.dim);

  const work: Part[] = [];

  for (const thread of busy) {
    work.push(
      [`${ROLES[thread.role].emoji} ${thread.role}`, bold],
      [busy.length === 1 ? ` — ${thread.title}` : ` ${elapsed(thread)}   `, dim],
    );
  }

  if (only === undefined) {
    work.push(["🎬 zero", bold], [" — deciding what comes next", dim]);
  }

  const end = drawParts(frame, 1, y, [
    [`${SPINNER[Math.floor(now / 250) % SPINNER.length] ?? SPINNER[0]} `, style(color.accent)],
    ...work,
  ]);

  const lead =
    only === undefined || busy.length > 1
      ? `${busy.length}/${project.limit} agents`
      : elapsed(only);

  drawPartsRight(frame, width - 1, y, [[`${lead} · ${events} events`, dim]], end + 1);
};

/**
 * The dashboard: the run's header and status, the activity feed (which the arrows and page keys
 * scroll), the threads, the bar with who works now, and the steering overlay.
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
      controller.resume();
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
    const { directive, paused, project, running, stopping } = snapshot;
    const showThreads = width >= 96;

    const directiveLines =
      directive === null || directive === ""
        ? []
        : wrap(directive, Math.max(1, width - 2 - widthOf(DIRECTIVE_LABEL)));

    const middleTop = 3;

    const middleRows = Math.max(2, height - middleTop - directiveLines.length - 1 - KEY_BAR_ROWS);

    const activityWidth = showThreads ? width - THREADS_WIDTH : width;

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

    if (showThreads) {
      drawThreads(
        frame,
        { columns: THREADS_WIDTH, rows: middleRows, x: width - THREADS_WIDTH, y: middleTop },
        project?.threads ?? [],
      );
    }

    const y = drawDirective(frame, middleTop + middleRows, directiveLines);

    if (running && project !== null && (project.thinking || project.threads.some(isBusy))) {
      drawWork(frame, y, width, { events: snapshot.events, now, project });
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

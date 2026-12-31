import { matchesShortcut, paint, text, truncate, widthOf, wrap } from "tui";
import type { Frame, Key, Rect } from "tui";

import type { Message, Thread } from "../orchestrator/store.ts";
import type { ProjectView } from "../orchestrator/view.ts";
import type { AppController } from "./controller.ts";
import { drawHeader, fmtElapsed, SPINNER, toneColor } from "./dashboard.ts";
import { drawKeyBar, drawPanel, drawParts, drawPartsRight, KEY_BAR_ROWS, style } from "./draw.ts";
import type { Part } from "./draw.ts";
import type { FeedLine, Snapshot } from "./store.ts";
import { createTextField } from "./text-field.ts";
import { color } from "./theme.ts";

type ProjectSnapshot = Snapshot & { project: ProjectView };

const MAIN = 0;
const THREADS_WIDTH = 40;
const WIDE = 96;
const LABEL_WIDTH = 6;

const GROUPS = [
  { label: "WORKING", states: ["working", "landing"] },
  { label: "WAITING", states: ["queued"] },
  { label: "FAILED", states: ["failed"] },
  { label: "IDLE", states: ["idle"] },
  { label: "DONE", states: ["resolved"] },
] satisfies { label: string; states: Thread["state"][] }[];

const isBusy = ({ state }: Thread) => state === "working" || state === "landing";

const canWriteTo = ({ role }: Thread) => role !== "shipper";

const hintFor = (thread: Thread | null) => {
  if (thread === null) {
    return "Tell Zero what you want, any time. It works on without you.";
  }

  return canWriteTo(thread)
    ? `Write to this ${thread.role} directly.`
    : "This thread only publishes. What you type goes to Zero.";
};

const spinner = (now: number) => SPINNER[Math.floor(now / 250) % SPINNER.length] ?? SPINNER[0];

const grouped = (threads: readonly Thread[]) =>
  GROUPS.flatMap(({ label, states }) => {
    const members = threads.filter(({ state }) => states.some((name) => name === state));

    return members.length === 0
      ? []
      : [{ label, threads: members.toSorted((a, b) => b.id - a.id) }];
  });

const order = (threads: readonly Thread[]) => [
  MAIN,
  ...grouped(threads).flatMap((group) => group.threads.map(({ id }) => id)),
];

const glyphOf = ({ state }: Thread, now: number) => {
  switch (state) {
    case "working":
    case "landing": {
      return { fg: color.accent, glyph: spinner(now) };
    }

    case "failed": {
      return { fg: color.err, glyph: "✘" };
    }

    case "queued": {
      return { fg: color.warn, glyph: "○" };
    }

    case "idle":
    case "resolved": {
      return { fg: state === "idle" ? color.ok : color.dim, glyph: "✓" };
    }

    default: {
      throw new Error("unhandled thread state");
    }
  }
};

type Row = readonly Part[];

const clock = (at: string) => {
  const time = new Date(at);

  return `${String(time.getHours()).padStart(2, "0")}:${String(time.getMinutes()).padStart(2, "0")}`;
};

const wrapped = (body: string, width: number) =>
  body
    .trim()
    .split("\n")
    .flatMap((line) => (line === "" ? [""] : wrap(line, Math.max(8, width))));

const speaker = (author: Message["author"], thread: Thread | null) => {
  switch (author) {
    case "user": {
      return { fg: color.tool, label: "YOU" };
    }

    case "zero": {
      return { fg: color.accent, label: "ZERO" };
    }

    case "thread": {
      return { fg: color.ok, label: (thread?.role ?? "agent").toUpperCase() };
    }

    case "system": {
      return { fg: color.warn, label: "NOTICE" };
    }

    default: {
      throw new Error("unhandled author");
    }
  }
};

const messageRows = (message: Message, thread: Thread | null, width: number) => {
  const { fg, label } = speaker(message.author, thread);
  const body = style(color.text);

  return [
    [
      [label, style(fg, { bold: true })],
      [`  ${clock(message.at)}`, style(color.dim)],
    ],
    ...wrapped(message.body, width).map((line) => [[line, body]] satisfies Row),
    [],
  ] satisfies Row[];
};

const lineRows = (line: FeedLine, width: number) =>
  (line.tone === "text" ? wrap(line.text, Math.max(8, width)) : [truncate(line.text, width)]).map(
    (row) => [[row, style(toneColor[line.tone], { bold: line.tone === "marker" })]] satisfies Row,
  );

const mergedRows = (
  messages: readonly Message[],
  lines: readonly FeedLine[],
  thread: Thread | null,
  width: number,
) => {
  const items = [
    ...messages.map((message) => ({
      at: Date.parse(message.at),
      line: false,
      rows: messageRows(message, thread, width),
    })),
    ...lines.map((line) => ({ at: line.at, line: true, rows: lineRows(line, width) })),
  ].toSorted((a, b) => a.at - b.at);

  const gap: Row = [];

  return items.flatMap<Row>(({ line, rows }, index) =>
    line && items[index + 1]?.line === false ? [...rows, gap] : rows,
  );
};

const conversationRows = (
  { activity, feed, project }: ProjectSnapshot,
  thread: Thread | null,
  width: number,
) => {
  const messages = project.conversations.get(thread?.id ?? MAIN) ?? [];

  if (thread === null) {
    return mergedRows(messages, feed, null, width);
  }

  return [
    [["GOAL", style(color.accentDim, { bold: true })]],
    ...wrapped(thread.goal, width).map((line) => [[line, style(color.dim)]] satisfies Row),
    [],
    ...mergedRows(messages, activity.get(thread.id) ?? [], thread, width),
  ] satisfies Row[];
};

const titleOf = (thread: Thread | null, width: number) => {
  if (thread === null) {
    return " CONVERSATION ";
  }

  return ` ${truncate(`T${thread.id} · ${thread.role.toUpperCase()} · ${thread.title}`, Math.max(8, width - 6))} `;
};

const drawThreads = (
  frame: Frame,
  rect: Rect,
  { activity, project }: ProjectSnapshot,
  shown: number,
  now: number,
) => {
  const busy = project.threads.filter(isBusy).length;

  const inner = drawPanel(frame, rect, {
    borderColor: color.border,
    bottomTitle: ` ${busy}/${project.limit} WORKING `,
    padding: { left: 1, right: 1 },
    title: " THREADS ",
    titleColor: color.dim,
  });

  if (project.threads.length === 0) {
    text(frame, inner.x, inner.y, "none yet", style(color.dim), inner);

    return;
  }

  const rows: { parts: Row; id: number | null }[] = [];

  for (const [index, { label, threads }] of grouped(project.threads).entries()) {
    if (index > 0) {
      rows.push({ id: null, parts: [] });
    }

    rows.push({ id: null, parts: [[`${label} ${threads.length}`, style(color.accentDim)]] });

    for (const thread of threads) {
      const { fg, glyph } = glyphOf(thread, now);
      const selected = thread.id === shown;
      const latest = activity.get(thread.id)?.at(-1)?.text ?? "starting";

      rows.push({
        id: thread.id,
        parts: [
          [`${glyph} `, style(fg)],
          [`t${thread.id} `, style(selected ? color.accent : color.dim)],
          [
            truncate(thread.title, inner.columns - 3 - widthOf(`t${thread.id}`)),
            style(selected || isBusy(thread) ? color.text : color.dim, { bold: selected }),
          ],
        ],
      });

      if (isBusy(thread)) {
        const doing = thread.state === "landing" ? "checking the build…" : latest;
        const note = `${thread.role} · ${fmtElapsed(now - Date.parse(thread.started))} · `;

        rows.push({
          id: thread.id,
          parts: [[`  ${truncate(`${note}${doing}`, inner.columns - 2)}`, style(color.dim)]],
        });
      }
    }
  }

  const selectedAt = rows.findIndex(({ id }) => id === shown && shown !== MAIN);
  const first = Math.max(0, Math.min(selectedAt - inner.rows + 2, rows.length - inner.rows));

  for (const [i, { parts }] of rows.slice(first, first + inner.rows).entries()) {
    drawParts(frame, inner.x, inner.y + i, parts, inner);
  }
};

const drawThreadStrip = (
  frame: Frame,
  y: number,
  width: number,
  { project }: ProjectSnapshot,
  shown: number,
  now: number,
) => {
  const ids = order(project.threads);
  const waiting = ids.slice(Math.max(1, ids.indexOf(shown)));
  const right = width - 1;
  let x = 1;

  for (const [index, id] of waiting.entries()) {
    const thread = project.threads.find((candidate) => candidate.id === id);

    if (thread !== undefined) {
      const { fg, glyph } = glyphOf(thread, now);
      const label = `t${id} ${truncate(thread.title, 18)}`;
      const more = waiting.length - index;
      const room = right - (more > 1 ? widthOf(`+${more} more`) + 3 : 0);

      if (x + widthOf(`${glyph} ${label}`) > room) {
        text(frame, x, y, `+${more} more`, style(color.dim));

        return;
      }

      x =
        3 +
        drawParts(frame, x, y, [
          [`${glyph} `, style(fg)],
          [label, style(id === shown ? color.text : color.dim, { bold: id === shown })],
        ]);
    }
  }

  if (waiting.length === 0) {
    text(frame, x, y, "no threads yet", style(color.dim));
  }
};

const statusOf = (snapshot: ProjectSnapshot) => {
  const { project, running, stopping } = snapshot;
  const working = project.threads.filter(isBusy).length;
  const agents = `${working} ${working === 1 ? "agent" : "agents"} working`;

  if (!running) {
    return "stopped. Send a message or press ENTER to go on";
  }

  if (stopping) {
    return working === 0 ? "stopping…" : `stopping once ${agents.replace("working", "finish")}`;
  }

  return project.thinking ? `Zero is thinking · ${agents}` : agents;
};

const publishStatus = ({ approvalPending, project, setup, state }: ProjectSnapshot) => {
  const url = state?.deployUrl ?? "";

  if (approvalPending) {
    return { fg: color.accent, text: "PUBLISHING NEXT" };
  }

  if (project.ready && setup?.autoDeploy !== true) {
    return { fg: color.ok, text: "READY TO PUBLISH ▸ ^P" };
  }

  if (url !== "") {
    return { fg: color.accentDim, text: `LIVE ▸ ${url}` };
  }

  if (setup?.noShip === true) {
    return { fg: color.dim, text: "PUBLISHING OFF" };
  }

  return {
    fg: color.dim,
    text: setup?.autoDeploy === true ? "PUBLISHES BY ITSELF" : "NOT PUBLISHED",
  };
};

const keyHints = ({ running, stopping }: ProjectSnapshot, inThread: boolean) => {
  if (stopping) {
    return [
      { keys: "TAB", label: "THREADS" },
      { keys: "^C", label: "FORCE QUIT" },
    ];
  }

  return [
    { keys: "ENTER", label: "SEND" },
    { keys: "TAB", label: "THREADS" },
    ...(inThread ? [{ keys: "ESC", label: "BACK" }] : []),
    { keys: "↑↓", label: "SCROLL" },
    { keys: "^P", label: "PUBLISH" },
    { keys: "^C", label: running ? "STOP" : "EXIT" },
  ];
};

/**
 * The screen of a game an orchestrator runs: one conversation with Zero, the threads beside it,
 * and a message box that always has the keyboard. Tab opens the threads one after another, each
 * with its own conversation, and Esc goes back.
 */
export const createProjectScreen = (controller: AppController) => {
  const box = createTextField("");
  let shown = MAIN;
  let confirming = false;
  let scrolledUp = 0;
  let lastMaxScroll = 0;
  let lastPage = 1;

  const open = (id: number) => {
    shown = id;
    scrolledUp = 0;
  };

  const scroll = (by: number) => {
    scrolledUp = Math.max(0, Math.min(lastMaxScroll, Math.min(scrolledUp, lastMaxScroll) + by));
  };

  const send = (running: boolean, thread: Thread | undefined) => {
    const message = box.value().trim();

    if (message !== "") {
      if (thread !== undefined && !canWriteTo(thread)) {
        open(MAIN);
      }

      controller.say(message, shown);
      box.reset("");
      scrolledUp = 0;
    } else if (!running) {
      controller.resume();
    }
  };

  const keys = (key: Key, { project, running }: ProjectSnapshot) => {
    const ids = order(project.threads);
    const at = Math.max(0, ids.indexOf(shown));
    const confirmed = confirming || project.ready;

    confirming = false;

    if (matchesShortcut(key, "ctrl+c")) {
      controller.quit();
    } else if (matchesShortcut(key, "ctrl+p")) {
      if (confirmed) {
        controller.approve();
      } else {
        confirming = true;
      }
    } else if (matchesShortcut(key, "shift+tab")) {
      open(ids.at(at - 1) ?? MAIN);
    } else if (matchesShortcut(key, "tab")) {
      open(ids[at + 1] ?? MAIN);
    } else if (matchesShortcut(key, "escape")) {
      open(MAIN);
    } else if (key.name === "up") {
      scroll(1);
    } else if (key.name === "down") {
      scroll(-1);
    } else if (key.name === "pageup") {
      scroll(lastPage);
    } else if (key.name === "pagedown") {
      scroll(-lastPage);
    } else {
      box.keys(key, () => {
        send(
          running,
          project.threads.find(({ id }) => id === shown),
        );
      });
    }
  };

  const drawBox = (frame: Frame, y: number, width: number, thread: Thread | null) => {
    const label = thread === null ? "ZERO ▸ " : `T${thread.id} ▸ `.padEnd(LABEL_WIDTH);
    const labelWidth = widthOf(label);

    text(frame, 1, y, label, style(color.accent, { bold: true }));
    box.draw(frame, {
      focused: true,
      placeholder: hintFor(thread),
      placeholderColor: color.dim,
      rows: 1,
      width: Math.max(8, width - 2 - labelWidth),
      x: 1 + labelWidth,
      y,
    });
  };

  const view = (frame: Frame, snapshot: ProjectSnapshot, now: number) => {
    const { columns: width, rows: height } = frame.rect;
    const wide = width >= WIDE;
    const thread = snapshot.project.threads.find(({ id }) => id === shown) ?? null;
    const top = 2;
    const stripRows = wide ? 0 : 1;
    const panelRows = Math.max(3, height - top - stripRows - 2 - KEY_BAR_ROWS);
    const panelWidth = wide ? width - THREADS_WIDTH : width;

    paint(frame, frame.rect, { bg: color.bg });
    drawHeader(frame, snapshot, width);

    if (!wide) {
      drawThreadStrip(frame, top, width, snapshot, shown, now);
    }

    const inner = drawPanel(
      frame,
      { columns: panelWidth, rows: panelRows, x: 0, y: top + stripRows },
      {
        borderColor: thread === null ? color.border : color.borderActive,
        titleColor: thread === null ? color.dim : color.accent,
        padding: { left: 1, right: 1 },
        title: titleOf(thread, panelWidth),
      },
    );

    const rows = conversationRows(snapshot, thread, inner.columns);

    lastMaxScroll = Math.max(0, rows.length - inner.rows);
    lastPage = Math.max(1, inner.rows - 1);

    const first = lastMaxScroll - Math.min(scrolledUp, lastMaxScroll);

    for (const [i, row] of rows.slice(first, first + inner.rows).entries()) {
      drawParts(frame, inner.x, inner.y + i, row, inner);
    }

    if (wide) {
      drawThreads(
        frame,
        { columns: THREADS_WIDTH, rows: panelRows, x: width - THREADS_WIDTH, y: top },
        snapshot,
        shown,
        now,
      );
    }

    const statusY = top + stripRows + panelRows;

    const alive =
      snapshot.running && (snapshot.project.thinking || snapshot.project.threads.some(isBusy));

    const publish = publishStatus(snapshot);

    const end = drawParts(frame, 1, statusY, [
      [alive ? `${spinner(now)} ` : "", style(color.accent)],
      confirming
        ? ["No new build has passed its playtest. ^P again publishes anyway.", style(color.warn)]
        : [statusOf(snapshot), style(color.dim)],
    ]);

    drawPartsRight(
      frame,
      width - 1,
      statusY,
      [[publish.text, style(publish.fg, { bold: snapshot.project.ready })]],
      end + 2,
    );
    drawBox(frame, statusY + 1, width, thread);
    drawKeyBar(frame, height - KEY_BAR_ROWS, width, keyHints(snapshot, thread !== null));
  };

  return { keys, view };
};

import type { Activity, Reporter, RunSetup, RunSummary } from "../reporter.ts";
import { ROLES } from "../agents.ts";
import { spendNote } from "../reporter.ts";
import type { AgentState } from "../state.ts";
import type { Message, Thread } from "../orchestrator/store.ts";
import { createNews } from "../orchestrator/view.ts";
import type { ProjectView } from "../orchestrator/view.ts";
import type { Tone, TuiStore } from "./store.ts";

const REPLAYED = 20;

const nameOf = ({ id, role }: Thread) => `${role} t${id}`;

const saidBy = {
  system: { mark: "·", tone: "info" },
  thread: { mark: "", tone: "text" },
  user: { mark: "⟶", tone: "marker" },
  zero: { mark: "◆", tone: "zero" },
} satisfies Record<Message["author"], { mark: string; tone: Tone }>;

const describeActivity: (activity: Activity) => { text: string; tone: Tone } = (activity) => {
  switch (activity.kind) {
    case "init": {
      return {
        text: `session started (${activity.model ?? "model"}${activity.tools === undefined ? "" : `, ${activity.tools} tools`})`,
        tone: "info",
      };
    }

    case "text": {
      return { text: activity.text, tone: "text" };
    }

    case "tool": {
      return {
        text: `⚙ ${activity.name}${activity.detail !== undefined && activity.detail !== "" ? ` · ${activity.detail}` : ""}`,
        tone: "tool",
      };
    }

    default: {
      throw new Error(`unhandled activity ${JSON.stringify(activity)}`);
    }
  }
};

/**
 * The dashboard reporter: a pure sink that translates orchestrator events into
 * store mutations. Owns no terminal state — the controller (main.tsx) owns the
 * renderer, keyboard, and lifecycle.
 */
export class TuiSink implements Reporter {
  readonly #store: TuiStore;
  #news = createNews(REPLAYED);

  constructor(store: TuiStore) {
    this.#store = store;
  }

  start(setup: RunSetup) {
    if (this.#store.getSnapshot().setup?.workspace !== setup.workspace) {
      this.#news = createNews(REPLAYED);
    }

    this.#store.set({ running: true, screen: "dashboard", setup, stopping: false });
  }

  activity(thread: number, activity: Activity) {
    const { text, tone } = describeActivity(activity);
    const known = this.#store.getSnapshot().project?.threads.find(({ id }) => id === thread);

    this.#store.bumpEvents();
    this.#store.push(tone, text, known === undefined ? "zero" : nameOf(known));
  }

  projectChanged(project: ProjectView) {
    this.#store.set({ project });

    for (const item of this.#news(project)) {
      if (item.kind === "message") {
        const { mark, tone } = saidBy[item.message.author];

        this.#store.push(tone, `${mark} ${item.message.body.trim().replaceAll(/\n+/gu, "\n  ")}`);
      } else {
        this.#threadMoved(item.kind, item.thread);
      }
    }
  }

  #threadMoved(kind: "started" | "done" | "again" | "failed", thread: Thread) {
    const { role, title } = thread;

    switch (kind) {
      case "started": {
        this.#store.push("marker", `▶ ${ROLES[role].emoji} ${role} — ${title} · t${thread.id}`);
        break;
      }

      case "done": {
        this.#store.push("success", `✔ ${role} done — ${title}`, nameOf(thread));
        break;
      }

      case "again": {
        this.#store.push("warn", `↻ ${role} goes again — ${title}`, nameOf(thread));
        break;
      }

      case "failed": {
        this.#store.push("error", `✘ ${role} failed — ${title}`, nameOf(thread));
        break;
      }

      default: {
        throw new Error(`unhandled ${JSON.stringify(kind)}`);
      }
    }
  }

  info(msg: string) {
    this.#store.push("info", msg);
  }

  warn(msg: string) {
    this.#store.push("warn", msg);
  }

  error(msg: string) {
    this.#store.push("error", msg);
  }

  stateChanged(state: AgentState, approvalPending: boolean) {
    this.#store.stateChanged(state, approvalPending);
  }

  runEnded(summary: RunSummary) {
    this.#store.set({ running: false, stopping: false });
    this.#store.push(
      "marker",
      `■ stopped — ${summary.cycles} cycles · ${summary.iterations} iterations · ${spendNote(summary)}`,
    );

    if (summary.deployUrl !== null && summary.deployUrl !== "") {
      this.#store.push("info", `live at ${summary.deployUrl}`);
    }
  }
}

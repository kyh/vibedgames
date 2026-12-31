import type {
  Activity,
  Reporter,
  RunSetup,
  RunSummary,
  TurnInfo,
  TurnResult,
} from "../reporter.ts";
import { spendNote } from "../reporter.ts";
import type { AgentState } from "../state.ts";
import type { ProjectView } from "../orchestrator/view.ts";
import type { Tone, TuiStore } from "./store.ts";

const costNote = (c?: number) => (c === undefined ? "" : ` ($${c.toFixed(2)})`);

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

  constructor(store: TuiStore) {
    this.#store = store;
  }

  start(setup: RunSetup) {
    this.#store.set({ running: true, screen: "dashboard", setup, stopping: false });
  }

  turnStart(turn: TurnInfo) {
    this.#store.turnStart(turn);
    this.#store.push(
      "marker",
      `▶ ${turn.emoji} ${turn.role} — ${turn.phase} · cycle ${turn.cycle}${
        turn.iteration === null ? "" : ` · iteration ${turn.iteration}`
      }`,
    );
  }

  activity(activity: Activity) {
    const { text, tone } = describeActivity(activity);

    this.#store.bumpEvents();
    this.#store.push(tone, text);
  }

  threadActivity(thread: number, activity: Activity) {
    const { text, tone } = describeActivity(activity);

    this.#store.pushActivity(thread, tone, text);
  }

  projectChanged(project: ProjectView) {
    this.#store.set({ project });
  }

  turnEnd(result: TurnResult) {
    if (result.ok) {
      this.#store.push(
        "success",
        `✔ done${costNote(result.costUsd)} · ${result.numTurns ?? "?"} turns`,
      );
    } else {
      this.#store.push("error", `✘ failed: ${result.error ?? "unknown error"}`);
    }

    this.#store.turnEnd();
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

  checkpointStarted(message: string, waitMs: number) {
    this.#store.push("marker", `⏸ checkpoint: ${message}`);
    this.#store.set({ checkpoint: { deadline: Date.now() + waitMs, message } });
  }

  checkpointEnded() {
    this.#store.set({ checkpoint: null });
  }

  runEnded(summary: RunSummary) {
    this.#store.set({ running: false, stopping: false, turn: null });
    this.#store.push(
      "marker",
      `■ agent stopped — ${summary.cycles} cycles · ${summary.iterations} iterations · ${spendNote(summary)}`,
    );

    if (summary.deployUrl !== null && summary.deployUrl !== "") {
      this.#store.push("info", `live at ${summary.deployUrl}`);
    }
  }
}

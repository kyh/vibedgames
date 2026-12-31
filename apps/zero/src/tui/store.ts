import type { RunSetup } from "../reporter.ts";
import type { ProjectView } from "../orchestrator/view.ts";
import type { AgentState } from "../state.ts";

/** How a feed line is toned when rendered. */
export type Tone = "marker" | "zero" | "text" | "tool" | "info" | "warn" | "error" | "success";

export interface FeedLine {
  id: number;
  tone: Tone;
  text: string;
  /** The agent it is about, or empty when it is about the game. */
  who: string;
}

type Screen = "setup" | "dashboard";

/** Immutable view of everything the TUI renders. Replaced on every mutation. */
export interface Snapshot {
  screen: Screen;
  /** True while the studio is working (between start and runEnded). */
  running: boolean;
  /** True once a graceful stop has been requested for the current run. */
  stopping: boolean;
  setup: RunSetup | null;
  state: AgentState | null;
  approvalPending: boolean;
  feed: readonly FeedLine[];
  /** The threads and what was said, once the game's records are open. */
  project: ProjectView | null;
  /** How many things the agents did since the dashboard opened. */
  events: number;
  /** Validation error shown on the setup screen. */
  setupError: string | null;
  /** True while no new turn starts. */
  paused: boolean;
  /** The standing operator directive, when set. */
  directive: string | null;
}

const FEED_CAP = 1000;

/**
 * External store bridging the (non-React) orchestrator/controller to the React
 * tree via useSyncExternalStore. The sink and controller mutate it; the App
 * renders snapshots.
 */
export class TuiStore {
  #snapshot: Snapshot = {
    approvalPending: false,
    directive: null,
    events: 0,
    feed: [],
    paused: false,
    project: null,
    running: false,
    screen: "setup",
    setup: null,
    setupError: null,
    state: null,
    stopping: false,
  };
  readonly #listeners = new Set<() => void>();
  #nextId = 1;

  subscribe = (listener: () => void) => {
    this.#listeners.add(listener);

    return () => {
      this.#listeners.delete(listener);
    };
  };

  getSnapshot = () => this.#snapshot;

  set(patch: Partial<Snapshot>) {
    this.#snapshot = { ...this.#snapshot, ...patch };

    for (const listener of this.#listeners) {
      listener();
    }
  }

  push(tone: Tone, text: string, who = "") {
    const lines = text.split("\n").map((line) => {
      const id = this.#nextId;
      this.#nextId += 1;

      return { id, text: line, tone, who };
    });

    this.set({ feed: [...this.#snapshot.feed, ...lines].slice(-FEED_CAP) });
  }

  bumpEvents() {
    this.set({ events: this.#snapshot.events + 1 });
  }

  stateChanged(state: AgentState, approvalPending: boolean) {
    this.set({ approvalPending, state });
  }
}

import type { RunSetup, TurnInfo } from "../reporter.ts";
import type { ProjectView } from "../orchestrator/view.ts";
import type { AgentState } from "../state.ts";
import type { BacklogItem } from "./backlog.ts";

/** How a feed line is toned when rendered. */
export type Tone = "marker" | "text" | "tool" | "info" | "warn" | "error" | "success";

export interface FeedLine {
  id: number;
  tone: Tone;
  text: string;
  at: number;
}

type CurrentTurn = TurnInfo & { startedAt: number; events: number };

type Screen = "setup" | "dashboard";

/** Immutable view of everything the TUI renders. Replaced on every mutation. */
export interface Snapshot {
  screen: Screen;
  /** True while the agent loop is executing (between start and runEnded). */
  running: boolean;
  /** True once a graceful stop has been requested for the current run. */
  stopping: boolean;
  setup: RunSetup | null;
  state: AgentState | null;
  approvalPending: boolean;
  turn: CurrentTurn | null;
  feed: readonly FeedLine[];
  /** The conversations and threads, once an orchestrator runs the game. */
  project: ProjectView | null;
  /** What each thread's agent did this session, and the orchestrator's under 0. */
  activity: ReadonlyMap<number, readonly FeedLine[]>;
  backlog: readonly BacklogItem[];
  /** Validation error shown on the setup screen. */
  setupError: string | null;
  /** True while the loop is held between steps. */
  paused: boolean;
  /** The standing operator directive, when set. */
  directive: string | null;
  /** Active agent checkpoint: what it wants feedback on + auto-continue time. */
  checkpoint: { message: string; deadline: number } | null;
}

const FEED_CAP = 400;
const ACTIVITY_CAP = 200;

/**
 * External store bridging the (non-React) orchestrator/controller to the React
 * tree via useSyncExternalStore. The sink and controller mutate it; the App
 * renders snapshots.
 */
export class TuiStore {
  #snapshot: Snapshot = {
    activity: new Map(),
    approvalPending: false,
    backlog: [],
    checkpoint: null,
    directive: null,
    feed: [],
    paused: false,
    project: null,
    running: false,
    screen: "setup",
    setup: null,
    setupError: null,
    state: null,
    stopping: false,
    turn: null,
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

  #lines(tone: Tone, text: string) {
    return text.split("\n").map((t) => {
      const id = this.#nextId;
      this.#nextId += 1;

      return { at: Date.now(), id, text: t, tone };
    });
  }

  push(tone: Tone, text: string) {
    this.set({ feed: [...this.#snapshot.feed, ...this.#lines(tone, text)].slice(-FEED_CAP) });
  }

  pushActivity(thread: number, tone: Tone, text: string) {
    const { activity } = this.#snapshot;
    const lines = [...(activity.get(thread) ?? []), ...this.#lines(tone, text)];

    this.set({ activity: new Map([...activity, [thread, lines.slice(-ACTIVITY_CAP)]]) });
  }

  turnStart(turn: TurnInfo) {
    this.set({ turn: { ...turn, events: 0, startedAt: Date.now() } });
  }

  bumpEvents() {
    const { turn } = this.#snapshot;

    if (turn) {
      this.set({ turn: { ...turn, events: turn.events + 1 } });
    }
  }

  turnEnd() {
    this.set({ turn: null });
  }

  stateChanged(state: AgentState, approvalPending: boolean) {
    this.set({ approvalPending, state });
  }
}

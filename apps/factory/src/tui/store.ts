import type { RunSetup, TurnInfo } from "../reporter.ts";
import type { AgentState } from "../state.ts";
import type { SteamAccount } from "../steam-account.ts";
import type { BacklogItem } from "./backlog.ts";

/** How a feed line is toned when rendered. */
export type Tone = "marker" | "text" | "tool" | "info" | "warn" | "error" | "success";

export interface FeedLine {
  id: number;
  tone: Tone;
  text: string;
}

type CurrentTurn = TurnInfo & { startedAt: number; events: number };

type Screen = "setup" | "dashboard";

/** The setup screen's Steam connection. `url` leads to Steam's sign-in page. */
export type SteamLink =
  | { status: "off"; error: string | null }
  | { status: "signing-in"; url: string | null }
  | { status: "connected"; account: SteamAccount };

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
  backlog: readonly BacklogItem[];
  /** Validation error shown on the setup screen. */
  setupError: string | null;
  steam: SteamLink;
  /** True while the loop is held between steps. */
  paused: boolean;
  /** The standing operator directive, when set. */
  directive: string | null;
  /** Active agent checkpoint: what it wants feedback on + auto-continue time. */
  checkpoint: { message: string; deadline: number } | null;
}

const FEED_CAP = 400;

/**
 * External store bridging the (non-React) orchestrator/controller to the React
 * tree via useSyncExternalStore. The sink and controller mutate it; the App
 * renders snapshots.
 */
export class TuiStore {
  #snapshot: Snapshot = {
    approvalPending: false,
    backlog: [],
    checkpoint: null,
    directive: null,
    feed: [],
    paused: false,
    running: false,
    screen: "setup",
    setup: null,
    setupError: null,
    state: null,
    steam: { error: null, status: "off" },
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

  push(tone: Tone, text: string) {
    const lines = text.split("\n").map((t) => {
      const id = this.#nextId;
      this.#nextId += 1;

      return { id, text: t, tone };
    });

    this.set({ feed: [...this.#snapshot.feed, ...lines].slice(-FEED_CAP) });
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

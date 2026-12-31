import type { RoleName } from "../agents.ts";
import type { Message, Store, Thread } from "./store.ts";

const MESSAGES = 200;

/** Everything a person sees of a running game. */
export interface ProjectView {
  /** How many agents may work at once. */
  limit: number;
  /** What the orchestrator, the user and Zero's checks said, oldest first. */
  messages: readonly Message[];
  /** Whether a build passed its review and waits to be published. */
  ready: boolean;
  /** Whether the orchestrator is deciding something right now. */
  thinking: boolean;
  threads: readonly Thread[];
}

/** What the store holds now, as a person sees it. */
export const projectView = (
  store: Store,
  rest: Pick<ProjectView, "limit" | "ready" | "thinking">,
) =>
  ({
    messages: store.messages(0, MESSAGES),
    ...rest,
    threads: store.threads(),
  }) satisfies ProjectView;

/** Whether a thread's agent is on it now, or its work is landing. */
export const isBusy = ({ state }: Thread) => state === "working" || state === "landing";

const PHASES = {
  artist: "assets",
  creative: "concept",
  designer: "spec",
  engineer: "build",
  feel: "playtest",
  look: "playtest",
  player: "playtest",
  qa: "playtest",
  shipper: "ship",
  skeptic: "spec",
  sound: "assets",
  visual: "visual",
} satisfies Record<RoleName, string>;

/** What the studio is doing, in a word for each kind of work under way. */
export const phaseOf = (threads: readonly Thread[]) => {
  const phases = new Set(
    threads.flatMap((thread) => (isBusy(thread) ? [PHASES[thread.role]] : [])),
  );

  return phases.size === 0 ? "plan" : [...phases].join(" + ");
};

type Happening =
  | { kind: "message"; message: Message }
  | { kind: "started" | "done" | "again" | "failed"; thread: Thread };

const happened = (thread: Thread, before: Thread["state"] | undefined) => {
  if (thread.state === before) {
    return null;
  }

  if (thread.state === "working") {
    return "started";
  }

  if (thread.state === "failed") {
    return "failed";
  }

  if (before !== "working" && before !== "landing") {
    return null;
  }

  if (thread.state === "queued") {
    return "again";
  }

  return thread.state === "landing" ? null : "done";
};

/**
 * Tells what is new in each view after the last: messages, and threads that started, finished,
 * failed or go again. The first view is where the game stands, so it answers with only its last
 * `replay` messages.
 */
export const createNews = (replay: number) => {
  let last: number | null = null;
  let states = new Map<number, Thread["state"]>();

  return ({ messages, threads }: Pick<ProjectView, "messages" | "threads">) => {
    const seen = last;
    const before = states;

    const fresh =
      seen === null
        ? messages.slice(messages.length - Math.min(replay, messages.length))
        : messages.filter(({ id }) => id > seen);

    last = Math.max(seen ?? 0, messages.at(-1)?.id ?? 0);
    states = new Map(threads.map(({ id, state }) => [id, state]));

    const moved =
      seen === null
        ? []
        : threads.flatMap((thread) => {
            const kind = happened(thread, before.get(thread.id));

            return kind === null ? [] : [{ kind, thread } satisfies Happening];
          });

    return [
      ...moved,
      ...fresh.map((message) => ({ kind: "message", message }) satisfies Happening),
    ] satisfies Happening[];
  };
};

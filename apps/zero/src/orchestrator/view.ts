import type { Message, Store, Thread } from "./store.ts";

const MESSAGES_EACH = 200;

/** Everything a person sees of a running game: each conversation, and the threads. */
export interface ProjectView {
  /** The messages by thread, with the main conversation under 0. Resolved threads keep theirs. */
  conversations: ReadonlyMap<number, readonly Message[]>;
  /** How many threads may run at once. */
  limit: number;
  /** Whether the orchestrator is deciding something right now. */
  thinking: boolean;
  threads: readonly Thread[];
}

/** What the store holds now, as a person sees it. */
export const projectView = (store: Store, limit: number, thinking: boolean) => {
  const threads = store.threads();

  return {
    conversations: new Map(
      [0, ...threads.map(({ id }) => id)].map((id) => [id, store.messages(id, MESSAGES_EACH)]),
    ),
    limit,
    thinking,
    threads,
  } satisfies ProjectView;
};

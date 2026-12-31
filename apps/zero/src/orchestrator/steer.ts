import { readDirective, setDirective } from "../state.ts";
import type { Blackboard } from "../state.ts";
import { openStore } from "./store.ts";

/**
 * Sets what the user wants from here on, or clears it with empty text. Every agent is told it
 * until it changes, and the orchestrator hears of it at once. Answers with the directive.
 */
export const steer = (bb: Blackboard, text: string) => {
  setDirective(bb, text);

  const directive = readDirective(bb);
  const store = openStore(bb.dir);

  store.addMessage({
    author: "user",
    body: directive ?? "My last directive no longer counts. Go on as you think best.",
    thread: 0,
  });
  store.close();

  return directive;
};

import type { Unit } from "../sim/types.ts";
import { actionAvailability } from "./action-availability.ts";
import type { Action } from "./action-availability.ts";

/** How early a cast, dash or tap may come and still count. */
export const EARLY_PRESS_MS = 180;

const AFTERGLOW_MS = 300;

const idOf = (action: Action) => (action.kind === "dash" ? "dash" : action.key);

const readyAt = (u: Unit, action: Action) => {
  if (!u.hero) {
    return Infinity;
  }

  let at = action.kind === "dash" ? u.hero.dashReadyAt : u.hero.abilities[action.key].readyAt;

  for (const status of u.statuses) {
    if (status.kind === "stun" || (status.kind === "silence" && action.kind === "ability")) {
      at = Math.max(at, status.until);
    }
  }

  return at;
};

/** Remembers presses that come a moment before an action is ready, one per action. */
export const createEarlyPress = () => {
  const held = new Map<string, { again: () => void; at: number }>();
  const usedAt = new Map<string, number>();

  return {
    press(u: Unit, now: number, action: Action, again: () => void) {
      const id = idOf(action);
      held.delete(id);
      const state = actionAvailability(u, now, action);

      if (state.kind === "available") {
        usedAt.set(id, now);

        return "go";
      }

      const at = readyAt(u, action);

      const waits =
        state.reason === "cooldown" || state.reason === "stunned" || state.reason === "silenced";

      if (waits && at > now && at - now <= EARLY_PRESS_MS) {
        held.set(id, { again, at });

        return "held";
      }

      return now - (usedAt.get(id) ?? -Infinity) < AFTERGLOW_MS ? "ignored" : "refused";
    },
    run(now: number, allowed: boolean) {
      for (const [id, press] of held) {
        if (now >= press.at) {
          held.delete(id);

          if (allowed) {
            press.again();
          }
        }
      }
    },
    clear() {
      held.clear();
      usedAt.clear();
    },
  };
};

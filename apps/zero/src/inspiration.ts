import type { Reporter } from "./reporter.ts";
import { appendJournal, saveState } from "./state.ts";
import type { AgentState, Blackboard } from "./state.ts";
import { libraryDir, pullGame } from "./steam-library.ts";
import type { SteamOptions } from "./steam-web.ts";
import { pickWishlistGame } from "./steam-wishlist.ts";

/** Where the media of the game that inspires this one is, or null. */
export const inspirationDir = ({ inspiration }: AgentState) =>
  inspiration === null ? null : libraryDir(inspiration.appid);

/**
 * Picks the wishlist game that inspires this one, once, and makes sure its media is on this
 * computer. Returns what went wrong, or null. An aborted `signal` counts as nothing wrong.
 */
export const prepareInspiration = async (
  { bb, reporter, state }: { bb: Blackboard; reporter: Reporter; state: AgentState },
  options: SteamOptions & { library?: string } = {},
) => {
  if (state.wishlist === null) {
    return null;
  }

  try {
    if (state.inspiration === null) {
      reporter.info("Picking a game from the Steam wishlist…");
      state.inspiration = await pickWishlistGame(state.wishlist, options);
      saveState(bb, state);

      if (state.mode === "loop") {
        appendJournal(
          bb,
          `inspiration: ${state.inspiration.name}, picked from the Steam wishlist.`,
        );
      }

      reporter.info(`Picked ${state.inspiration.name}. Getting its screenshots and trailers…`);
    }

    const { appid, name } = state.inspiration;
    const dir = await pullGame(appid, options);

    reporter.info(`Inspired by ${name}. Its screenshots and trailers are in ${dir}`);

    return null;
  } catch (error) {
    return options.signal?.aborted === true
      ? null
      : `Could not use the Steam wishlist. ${error instanceof Error ? error.message : String(error)}`;
  }
};

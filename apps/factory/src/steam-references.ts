import { rmSync } from "node:fs";

import type { Reporter } from "./reporter.ts";
import { appendJournal, saveState } from "./state.ts";
import type { AgentState, Blackboard } from "./state.ts";
import type { SteamAccount } from "./steam-account.ts";
import { STEAM } from "./steam-web.ts";
import type { SteamHosts } from "./steam-web.ts";
import { PRIVATE_WISHLIST, pullWishlist } from "./steam-wishlist.ts";

/**
 * Refreshes the game's Steam references from `account`, or removes them when the game goes
 * without. References already pulled stay when Steam can't be reached, if they are this
 * account's. Returns why there are no fresh ones, or null.
 */
export const refreshSteamReferences = async (
  { bb, reporter, state }: { bb: Blackboard; reporter: Reporter; state: AgentState },
  account: SteamAccount | undefined,
  { hosts = STEAM, signal }: { hosts?: SteamHosts; signal?: AbortSignal } = {},
) => {
  if (account === undefined || !state.useSteam) {
    rmSync(bb.steam, { force: true, recursive: true });

    if (account !== undefined) {
      reporter.info("This game leaves your Steam wishlist out. Start it with --steam to use it.");
    }

    return null;
  }

  if (state.steamId !== account.steamId) {
    rmSync(bb.steam, { force: true, recursive: true });
    state.steamId = account.steamId;
    saveState(bb, state);
  }

  reporter.info(`Reading ${account.name}'s Steam wishlist…`);

  try {
    const games = await pullWishlist(account, bb.steam, { hosts, signal });

    if (games === 0) {
      reporter.warn(PRIVATE_WISHLIST);

      return PRIVATE_WISHLIST;
    }

    reporter.info(`Steam: ${games} wishlist games are references for the concept and look.`);
    appendJournal(bb, `steam: ${games} wishlist games saved in .vgfactory/steam as references.`);

    return null;
  } catch (error) {
    if (signal?.aborted === true) {
      return null;
    }

    const problem = `Could not read the Steam wishlist: ${error instanceof Error ? error.message : String(error)}`;

    reporter.warn(problem);

    return problem;
  }
};

import { MultiplayerClient } from "@vibedgames/multiplayer";
import type { MultiplayerClientOptions } from "@vibedgames/multiplayer";
import { isPlaytestRequested } from "@vibedgames/playtest";

import { isOfflineRequested } from "./offline.ts";

const LIVE_HOST = "https://party.vibedgames.com";
const LOCAL_PORT = "8787";

/**
 * The party server this page talks to: the live one from a build, the local
 * `pnpm dev:party` from the dev server. There, `?partyhost=` picks another: a
 * port on this machine or a whole URL. Builds ignore it.
 */
export const partyHost = () => {
  if (import.meta.env?.PROD) {
    return LIVE_HOST;
  }

  const asked =
    "location" in globalThis ? new URLSearchParams(location.search).get("partyhost") : null;

  const party = asked === null || asked === "" ? LOCAL_PORT : asked;

  return /^\d+$/u.test(party) ? `http://localhost:${party}` : party;
};

/** Whether this page must stay out of shared rooms: `?offline=1`, YouTube Playables, a playtest (`?test=1`). */
export const isSoloPage = () => isOfflineRequested() || isPlaytestRequested();

/** Everything but where the server is: the room, its cap and rules, `fallbackMs`, the listeners. */
export type RoomOptions = Omit<MultiplayerClientOptions, "host" | "party">;

/**
 * Join a room on the Vibedgames party server. The client never dials from a
 * page that must stay solo ({@link isSoloPage}), nor with `offline`, which is
 * for the game's own reasons: a trailer, a practice match.
 */
export const joinRoom = (options: RoomOptions) =>
  new MultiplayerClient({
    ...options,
    host: partyHost(),
    offline: options.offline === true || isSoloPage(),
    party: "vg-server",
  });

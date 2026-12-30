import { isSoloPage, joinRoom, partyHost } from "@repo/embed/room";
import type { RoomOptions } from "@repo/embed/room";
import { quickMatch } from "@vibedgames/multiplayer";

import { FALLBACK_MS, LOBBY, MAX_PLAYERS, roomId } from "./protocol.ts";

/** Open this tab's room. Resolves offline at once when play must stay solo. */
export const openRoom = async (
  params: URLSearchParams,
  { onEvent, solo }: Pick<RoomOptions, "onEvent"> & { solo: boolean },
) => {
  const base = { fallbackMs: FALLBACK_MS, maxPlayers: MAX_PLAYERS, onEvent };

  if (solo || isSoloPage()) {
    return joinRoom({ ...base, offline: true, room: roomId("solo") });
  }

  const code = params.get("room");

  if (code !== null && code !== "") {
    return joinRoom({ ...base, room: roomId(code) });
  }

  const room = await quickMatch({
    host: partyHost(),
    lobby: LOBBY,
    maxPlayers: MAX_PLAYERS,
  }).catch(() => roomId("public"));

  return joinRoom({ ...base, lobby: LOBBY, room });
};

import { isOfflineRequested, MultiplayerClient, quickMatch } from "@vibedgames/multiplayer";
import type { MultiplayerClientOptions } from "@vibedgames/multiplayer";

import { FALLBACK_MS, LOBBY, MAX_PLAYERS, roomId } from "./protocol.ts";

/** Open this tab's room. Resolves offline at once when play must stay solo. */
export const openRoom = async (
  params: URLSearchParams,
  { onEvent, solo }: Pick<MultiplayerClientOptions, "onEvent"> & { solo: boolean },
) => {
  const base = { fallbackMs: FALLBACK_MS, maxPlayers: MAX_PLAYERS, onEvent };

  if (solo || isOfflineRequested()) {
    return new MultiplayerClient({ ...base, offline: true, room: roomId("solo") });
  }

  const code = params.get("room");

  if (code !== null && code !== "") {
    return new MultiplayerClient({ ...base, keepSeat: true, room: roomId(code) });
  }

  const room = await quickMatch({ lobby: LOBBY, maxPlayers: MAX_PLAYERS }).catch(() =>
    roomId("public"),
  );

  return new MultiplayerClient({ ...base, keepSeat: true, lobby: LOBBY, room });
};

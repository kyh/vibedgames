import { isOfflineRequested } from "@repo/embed";
import { MultiplayerClient } from "@vibedgames/multiplayer";
import type { MultiplayerClientOptions } from "@vibedgames/multiplayer";

const MULTIPLAYER_HOST = import.meta.env.DEV
  ? "http://localhost:8787"
  : "https://party.vibedgames.com";

export type RoomOptions = Omit<MultiplayerClientOptions, "host" | "party">;

/** Join the match room. Offline by intent (`?offline=1`, a playtest) never dials. */
export const joinRoom = (options: RoomOptions) =>
  new MultiplayerClient({
    ...options,
    host: MULTIPLAYER_HOST,
    offline: options.offline === true || isOfflineRequested(),
    party: "vg-server",
  });

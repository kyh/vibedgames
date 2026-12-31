import { isOfflineRequested } from "@vibedgames/multiplayer";

/** Leave the match for hero select. */
export const backToLobby = () => {
  location.search = isOfflineRequested() ? "?menu&offline=1" : "?menu";
};

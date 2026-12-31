import type { MuteAccessor } from "./pause-shell.ts";
import { readStored, writeStored } from "./storage.ts";

/**
 * The player's saved sound choice for one game: muted until they turn sound
 * on, then remembered on this browser under `<game>:sound`. `game` is the
 * game's slug. `set` only records the choice; the game applies it to its own
 * audio.
 */
export const createMuteSetting: (game: string) => MuteAccessor = (game) => {
  const key = `${game}:sound`;
  let muted = readStored(key) !== "1";

  return {
    get: () => muted,
    set: (next) => {
      muted = next;
      writeStored(key, next ? "0" : "1");
    },
  };
};

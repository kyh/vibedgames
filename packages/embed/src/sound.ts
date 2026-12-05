import { isEmbedded } from "./game.ts";
import { playablesAudio } from "./playables.ts";
import { SET_SOUND_MESSAGE, SOUND_REQUEST_MESSAGE, isSoundMessage } from "./protocol.ts";
import type { MessageData } from "./protocol.ts";
import type { MuteAccessor } from "./pause-shell.ts";

/** The game's own sound switch, as {@link connectSound} drives it. */
export interface GameSound extends MuteAccessor {
  /**
   * Mute or unmute without remembering it. A host owns the switch then (the
   * vibedgames site, YouTube), and its choice must not overwrite the one the
   * player made in the standalone game at the same origin.
   */
  follow: (muted: boolean) => void;
}

/**
 * Hand the game's sound to whoever owns the switch, and get back the toggle
 * every in-game control must use: the M key, a touch button, the pause shell's
 * `mute`.
 *
 * - Standalone: the game's own switch, persisted as before.
 * - Inside the vibedgames site: the site's sound toggle is the switch. The game
 *   follows it, and flipping the game's toggle flips the site's, so the two
 *   never disagree.
 * - Inside YouTube Playables: YouTube's switch is the only say. Returns
 *   undefined: the game shows no mute control and M does nothing.
 *
 * Call it once at boot, before any sound plays.
 */
export const connectSound: (sound: GameSound) => MuteAccessor | undefined = (sound) => {
  const youtube = playablesAudio();

  if (youtube !== null) {
    sound.follow(!youtube.enabled());
    youtube.watch((enabled) => {
      sound.follow(!enabled);
    });
  } else if (isEmbedded()) {
    followWrapper(sound);
  }

  return youtube === null ? toggleFor(sound) : undefined;
};

const followWrapper = (sound: GameSound) => {
  window.addEventListener("message", (event: MessageEvent<MessageData>) => {
    if (event.source === window.parent && isSoundMessage(event.data)) {
      sound.follow(!event.data.enabled);
    }
  });
  window.parent.postMessage({ type: SOUND_REQUEST_MESSAGE }, "*");
};

const toggleFor = (sound: GameSound) =>
  isEmbedded()
    ? ({
        get: sound.get,
        set: (muted: boolean) => {
          sound.follow(muted);
          window.parent.postMessage({ enabled: !muted, type: SET_SOUND_MESSAGE }, "*");
        },
      } satisfies MuteAccessor)
    : ({ get: sound.get, set: sound.set } satisfies MuteAccessor);

import { PAUSE_GAME_MESSAGE, SOUND_MESSAGE } from "./protocol.ts";

export {
  GAME_PAUSED_MESSAGE,
  GAME_STARTED_MESSAGE,
  WRAPPER_FRAME_NAME,
  isGamePausedMessage,
  isGameStartedMessage,
  isSetSoundMessage,
  isSoundRequestMessage,
} from "./protocol.ts";

export type {
  GamePausedMessage,
  GameStartedMessage,
  MessageData,
  SetSoundMessage,
  SoundRequestMessage,
} from "./protocol.ts";

/** Ask the embedded game to pause (it shows its own pause overlay). */
export const requestGamePause = (game: Window, targetOrigin = "*") => {
  game.postMessage({ type: PAUSE_GAME_MESSAGE }, targetOrigin);
};

/** Tell the embedded game whether the site's sound is on. */
export const sendGameSound = (game: Window, enabled: boolean, targetOrigin = "*") => {
  game.postMessage({ enabled, type: SOUND_MESSAGE }, targetOrigin);
};

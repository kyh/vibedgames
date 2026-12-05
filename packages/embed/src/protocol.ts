/**
 * The `name` the wrapper gives its game iframe, which the game reads back as
 * `window.name`. Being framed is not evidence of the wrapper: a game portal
 * frames the same build and answers none of this protocol, and a game that took
 * it for the wrapper would wait on chrome that never comes.
 */
export const WRAPPER_FRAME_NAME = "vibedgames";

export const GAME_STARTED_MESSAGE = "vibedgames:game-started";
export const PAUSE_GAME_MESSAGE = "vibedgames:pause-game";
export const GAME_PAUSED_MESSAGE = "vibedgames:game-paused";
export const SOUND_MESSAGE = "vibedgames:sound";
export const SOUND_REQUEST_MESSAGE = "vibedgames:sound-request";
export const SET_SOUND_MESSAGE = "vibedgames:set-sound";

/** Game → wrapper: active play began (or resumed) — hide the wrapper chrome. */
export interface GameStartedMessage {
  readonly type: typeof GAME_STARTED_MESSAGE;
}

/** Wrapper → game: the player asked for the wrapper back — pause the game. */
export interface PauseGameMessage {
  readonly type: typeof PAUSE_GAME_MESSAGE;
}

/** Game → wrapper: the game paused itself (Escape) — show the wrapper chrome. */
export interface GamePausedMessage {
  readonly type: typeof GAME_PAUSED_MESSAGE;
}

/** Wrapper → game: the site's sound switch. The game plays sound exactly while `enabled`. */
export interface SoundMessage {
  readonly type: typeof SOUND_MESSAGE;
  readonly enabled: boolean;
}

/** Game → wrapper: the game is listening; answer with a {@link SoundMessage}. */
export interface SoundRequestMessage {
  readonly type: typeof SOUND_REQUEST_MESSAGE;
}

/** Game → wrapper: the player flipped the game's own sound toggle; flip the site's. */
export interface SetSoundMessage {
  readonly type: typeof SET_SOUND_MESSAGE;
  readonly enabled: boolean;
}

/** What `MessageEvent.data` can carry over this protocol — plain JSON. */
export type MessageData =
  | string
  | number
  | boolean
  | null
  | MessageData[]
  | { [key: string]: MessageData };

interface TaggedMessage {
  readonly type: string;
}

const hasType = (value: unknown, type: string): value is TaggedMessage =>
  value instanceof Object && !Array.isArray(value) && "type" in value && value.type === type;

export const isGameStartedMessage = (value: unknown): value is GameStartedMessage =>
  hasType(value, GAME_STARTED_MESSAGE);

export const isPauseGameMessage = (value: unknown): value is PauseGameMessage =>
  hasType(value, PAUSE_GAME_MESSAGE);

export const isGamePausedMessage = (value: unknown): value is GamePausedMessage =>
  hasType(value, GAME_PAUSED_MESSAGE);

const hasEnabled = (value: TaggedMessage) =>
  "enabled" in value && (value.enabled === true || value.enabled === false);

export const isSoundMessage = (value: unknown): value is SoundMessage =>
  hasType(value, SOUND_MESSAGE) && hasEnabled(value);

export const isSoundRequestMessage = (value: unknown): value is SoundRequestMessage =>
  hasType(value, SOUND_REQUEST_MESSAGE);

export const isSetSoundMessage = (value: unknown): value is SetSoundMessage =>
  hasType(value, SET_SOUND_MESSAGE) && hasEnabled(value);

/** The title of the frame a game plays in, which is also how it is found. */
export const GAME_FRAME_TITLE = "Game";

/** The frame of the game that is playing, if one is. */
export const gameFrame = () =>
  document.querySelector<HTMLIFrameElement>(`iframe[title="${GAME_FRAME_TITLE}"]`);

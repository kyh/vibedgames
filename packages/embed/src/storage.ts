/**
 * Read a value the game saved in this browser, or null when there is none.
 * Private mode and sandboxed frames can refuse storage; a refusal reads as
 * nothing saved, so it never stops a game from starting.
 */
export const readStored = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

/** Save a value in this browser. False when storage is refused or full: the choice lasts this visit. */
export const writeStored = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);

    return true;
  } catch {
    return false;
  }
};

/** Forget a saved value. False when storage is refused. */
export const clearStored = (key: string) => {
  try {
    localStorage.removeItem(key);

    return true;
  } catch {
    return false;
  }
};

/** A saved best score: a whole number, 0 when nothing usable is saved. Save it with {@link writeStored}. */
export const readStoredScore = (key: string) => {
  const score = Math.trunc(Number(readStored(key)));

  return Number.isSafeInteger(score) && score > 0 ? score : 0;
};

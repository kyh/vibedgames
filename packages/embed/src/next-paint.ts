/**
 * Resolves once the browser has drawn the page as it stands. Await it after
 * the fonts and before building a scene: that build holds the main thread for
 * seconds on a phone, and until something is drawn the player sees a blank
 * page. A hidden page draws nothing, so there it resolves at once.
 */
export const nextPaint = async () => {
  if (document.visibilityState === "hidden") {
    return;
  }

  const { promise, resolve } = Promise.withResolvers<null>();

  const drawn = () => {
    document.removeEventListener("visibilitychange", drawn);
    setTimeout(resolve, 0, null);
  };

  document.addEventListener("visibilitychange", drawn);
  requestAnimationFrame(drawn);
  await promise;
};

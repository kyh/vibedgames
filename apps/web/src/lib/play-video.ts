/** Plays a video, or leaves it paused where the browser won't let it play. */
export const playVideo = async (video: HTMLVideoElement) => {
  try {
    await video.play();
  } catch {
    video.pause();
  }
};

export const setupTrailer = () => {
  const watch = document.querySelector("#watch");
  const dialog = document.querySelector<HTMLDialogElement>("#trailer");
  const video = dialog?.querySelector("video");
  const message = dialog?.querySelector("p");
  const back = dialog?.querySelector("button");

  if (!(watch && dialog && video && message && back)) {
    throw new Error("Missing trailer controls");
  }

  const params = new URLSearchParams(window.location.search);

  const play = async () => {
    try {
      await video.play();
    } catch {
      if (dialog.open && video.paused) {
        video.focus();
      }
    }
  };

  const open = () => {
    video.hidden = false;
    message.hidden = true;
    video.loop = params.get("loop") === "1";
    video.poster = `${import.meta.env.BASE_URL}og.jpg`;
    video.src = `${import.meta.env.BASE_URL}media/trailer.mp4`;
    dialog.showModal();
    void play();
  };

  watch.addEventListener("click", open);
  back.addEventListener("click", () => {
    dialog.close();
  });
  dialog.addEventListener("close", () => {
    video.pause();
    video.removeAttribute("src");
    video.load();
  });
  video.addEventListener("error", () => {
    if (dialog.open) {
      video.hidden = true;
      message.hidden = false;
      back.focus();
    }
  });

  if (params.get("trailer") === "1") {
    open();
  }

  return {
    dialog,
    toggle: () => {
      if (video.error) {
        dialog.close();
      } else if (video.paused) {
        void play();
      } else {
        video.pause();
      }
    },
  };
};

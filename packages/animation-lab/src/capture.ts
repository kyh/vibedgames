import type { Adapter, Controller } from "./controller.ts";

const surface = (width: number, height: number) => {
  if (!(width > 0 && height > 0 && Number.isFinite(height))) {
    throw new Error("Invalid canvas size");
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  if (!ctx) {
    throw new Error("Canvas unavailable");
  }

  return ctx;
};

export const captureLock = () => {
  let busy = false;

  const exclusive =
    <Args extends unknown[], Result>(capture: (...args: Args) => Promise<Result>) =>
    async (...args: Args) => {
      if (busy) {
        throw new Error("Capture already in progress");
      }

      busy = true;

      try {
        return await capture(...args);
      } finally {
        busy = false;
      }
    };

  return { busy: () => busy, exclusive };
};

const isObject = (value: unknown): value is object =>
  Object(value) === value && !Array.isArray(value);

const isString = (value: unknown): value is string =>
  Object.prototype.toString.call(value) === "[object String]";

interface Selection {
  character: string;
  clip: string;
}

export const readBaseline = (storage: Storage, id: string, selected: Selection) => {
  const raw = storage.getItem(id);

  if (raw === null) {
    throw new Error("Save a baseline for this clip and views first");
  }

  const invalid = new Error("Invalid baseline. Save a new baseline for this clip.");
  let data: unknown;

  try {
    const legacy = raw.startsWith("data:");
    const json: unknown = JSON.parse(legacy ? (storage.getItem(`${id}-report`) ?? "null") : raw);
    data = legacy ? { image: raw, report: json } : json;
  } catch (error) {
    throw new Error(invalid.message, { cause: error });
  }

  if (!isObject(data) || !("image" in data) || !("report" in data)) {
    throw invalid;
  }

  const { image, report } = data;

  if (
    !isString(image) ||
    !image.startsWith("data:image/jpeg;base64,/9j/") ||
    !isObject(report) ||
    !("state" in report) ||
    !("findings" in report) ||
    !isObject(report.state) ||
    !("character" in report.state) ||
    !("clip" in report.state) ||
    report.state.character !== selected.character ||
    report.state.clip !== selected.clip ||
    !Array.isArray(report.findings)
  ) {
    throw invalid;
  }

  return { image, report };
};

export const captureTools = (adapter: Adapter, lab: Controller) => {
  const { canvas } = adapter;
  const { busy, exclusive } = captureLock();

  const draw = async (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
  ) => {
    const { promise, resolve, reject } = Promise.withResolvers<undefined>();

    const copy = () => {
      try {
        ctx.drawImage(canvas, x, y, w, h);
        resolve(undefined);
      } catch (error) {
        reject(new Error("Capture failed", { cause: error }));
      }
    };

    if (adapter.afterRender) {
      adapter.afterRender(copy);
    } else {
      requestAnimationFrame(copy);
    }

    const timer = setTimeout(() => {
      reject(new Error("Timed out waiting for the next rendered frame"));
    }, 5000);

    try {
      await promise;
    } finally {
      clearTimeout(timer);
    }
  };

  const onionSkin = async () => {
    const { duration, time, playing } = lab.state();

    if (duration === null) {
      throw new Error("Choose a clip");
    }

    const ctx = surface(canvas.width, canvas.height);

    const drawAt = async (t: number, opacity: number) => {
      lab.seek(t);
      ctx.globalAlpha = opacity;
      await draw(ctx, 0, 0, canvas.width, canvas.height);
    };

    try {
      await drawAt(time, 1);
      await drawAt((time + (duration * 7) / 8) % duration, 0.26);
      await drawAt((time + duration / 8) % duration, 0.22);

      return ctx.canvas.toDataURL();
    } finally {
      try {
        lab.seek(time);
      } finally {
        lab.play(playing);
      }
    }
  };

  const screenshot = async () => {
    const ctx = surface(canvas.width, canvas.height);
    await draw(ctx, 0, 0, canvas.width, canvas.height);

    return ctx.canvas.toDataURL();
  };

  const captureContactSheet = async (views: string[] = []) => {
    const { duration, time, playing } = lab.state();

    if (duration === null) {
      throw new Error("Use a clip for contact sheets");
    }

    const w = 384;
    const h = Math.round((w * canvas.height) / canvas.width);

    if (views.some((v) => !v || !Object.hasOwn(adapter.views ?? {}, v))) {
      throw new Error("Unknown camera");
    }

    const rows = views.length ? [...views] : [""];
    const ctx = surface(4 * w, 2 * (h + 22) * rows.length);

    const { view: original } = lab.state();
    const restore = views.length ? adapter.saveView?.() : undefined;

    try {
      for (const [row, view] of rows.entries()) {
        if (view) {
          lab.view(view);
        }

        for (let i = 0; i < 8; i += 1) {
          const x = (i % 4) * w;
          const y = (row * 2 + Math.floor(i / 4)) * (h + 22);
          lab.seek((duration * i) / 8);
          // oxlint-disable-next-line eslint/no-await-in-loop -- Every sample shares the same renderer and must finish before the next seek.
          await draw(ctx, x, y, w, h);
          ctx.fillStyle = "#111827";
          ctx.fillRect(x, y + h, w, 22);
          ctx.fillStyle = "white";
          ctx.font = "13px monospace";
          ctx.fillText(`${view}  ${i * 12.5}%`, x + 8, y + h + 16);
        }
      }

      const image = ctx.canvas.toDataURL("image/jpeg", 0.92);

      if (!image.startsWith("data:image/jpeg;base64,")) {
        throw new Error("Could not encode contact sheet");
      }

      return image;
    } finally {
      try {
        lab.seek(time);
      } finally {
        lab.play(playing);

        if (rows[0] !== "" && original !== undefined) {
          lab.view(original);
        }

        restore?.();
      }
    }
  };

  const key = (views: string[]) => {
    const { character, clip } = lab.state();

    return JSON.stringify([adapter.title, character, clip, ...views]);
  };

  const evidence = async (views: string[]) => {
    const state = structuredClone(lab.state());
    const findings = lab.analyze();
    const image = await captureContactSheet(views);

    return { state, findings, image };
  };

  const baseline = async (views: string[] = []) => {
    const id = key(views);
    const snapshot = await evidence(views);
    const { image, state, findings } = snapshot;
    localStorage.setItem(id, JSON.stringify({ image, report: { state, findings } }));

    return snapshot;
  };

  const compare = async (views: string[] = []) => {
    const rows = [...views];
    const before = readBaseline(localStorage, key(rows), lab.state());
    const jpeg = new Image();
    jpeg.src = before.image;
    await jpeg.decode();

    return { before, after: await evidence(rows) };
  };

  const record = async (seconds = 3, restart?: Selection) => {
    if (!(Number.isFinite(seconds) && seconds > 0 && seconds <= 30)) {
      throw new Error("Choose up to 30 seconds");
    }

    const stream = canvas.captureStream(30);
    let timer: ReturnType<typeof setTimeout> | undefined;

    try {
      const recorder = new MediaRecorder(stream);
      const chunks: Blob[] = [];

      const { promise, resolve, reject } = Promise.withResolvers<Blob>();
      recorder.addEventListener("dataavailable", (e) => {
        chunks.push(e.data);
      });
      recorder.addEventListener("error", () => {
        reject(new Error("Recording failed"));
      });
      recorder.addEventListener("stop", () => {
        resolve(new Blob(chunks, { type: recorder.mimeType }));
      });
      recorder.start();

      if (restart) {
        lab.select(restart.character, restart.clip);
      }

      timer = setTimeout(() => {
        if (recorder.state !== "inactive") {
          recorder.stop();
        }
      }, seconds * 1000);

      const video = await promise;

      if (!video.size) {
        throw new Error("Recording produced no frames");
      }

      return video;
    } finally {
      clearTimeout(timer);

      for (const track of stream.getTracks()) {
        track.stop();
      }
    }
  };

  return {
    busy,
    onionSkin: exclusive(onionSkin),
    screenshot: exclusive(screenshot),
    captureContactSheet: exclusive(captureContactSheet),
    baseline: exclusive(baseline),
    compare: exclusive(compare),
    record: exclusive(record),
  };
};

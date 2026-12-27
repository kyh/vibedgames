import type { Adapter, Controller } from "./controller.ts";

const surface = (width: number, height: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  if (!ctx) {
    throw new Error("Canvas unavailable");
  }

  return ctx;
};

export const captureTools = (adapter: Adapter, lab: Controller) => {
  const { canvas } = adapter;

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

    await promise;
  };

  const onionSkin = async () => {
    const { duration, time, playing } = lab.state();

    if (duration === null) {
      throw new Error("Choose a clip");
    }

    const ctx = surface(canvas.width, canvas.height);

    const drawAt = async (t: number, opacity: number) => {
      lab.seek((t + duration) % duration);
      ctx.globalAlpha = opacity;
      await draw(ctx, 0, 0, canvas.width, canvas.height);
    };

    try {
      await drawAt(time, 1);
      await drawAt(time - duration / 8, 0.26);
      await drawAt(time + duration / 8, 0.22);

      return ctx.canvas.toDataURL();
    } finally {
      lab.seek(time);
      lab.play(playing);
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
    const rows = views.length ? views : [""];
    const ctx = surface(4 * w, 2 * (h + 22) * rows.length);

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

      return ctx.canvas.toDataURL("image/jpeg", 0.92);
    } finally {
      lab.seek(time);
      lab.play(playing);
    }
  };

  const key = () => JSON.stringify([adapter.title, lab.state().character, lab.state().clip]);

  const evidence = async () => {
    const state = lab.state();
    const findings = lab.analyze();
    const image = await captureContactSheet();

    return { state, findings, image };
  };

  const baseline = async () => {
    const id = key();
    const snapshot = await evidence();
    localStorage.setItem(id, snapshot.image);
    localStorage.setItem(
      `${id}-report`,
      JSON.stringify({ state: snapshot.state, findings: snapshot.findings }),
    );

    return snapshot;
  };

  const compare = async () => {
    const previous = localStorage.getItem(key());

    if (previous === null) {
      throw new Error("Save a baseline for this clip first");
    }

    const report: unknown = JSON.parse(localStorage.getItem(`${key()}-report`) ?? "null");
    const before = { image: previous, report };

    return { before, after: await evidence() };
  };

  const record = async (seconds = 3) => {
    if (!(seconds > 0 && seconds <= 30)) {
      throw new Error("Choose up to 30 seconds");
    }

    const stream = canvas.captureStream(30);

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
      setTimeout(() => {
        if (recorder.state !== "inactive") {
          recorder.stop();
        }
      }, seconds * 1000);

      return await promise;
    } finally {
      for (const track of stream.getTracks()) {
        track.stop();
      }
    }
  };

  return { onionSkin, screenshot, captureContactSheet, baseline, compare, record };
};

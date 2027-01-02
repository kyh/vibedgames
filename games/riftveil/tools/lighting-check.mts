import assert from "node:assert/strict";
import { baseURL, run } from "./browser.mts";

const mode = process.argv[2] ?? "desktop";
const rounds = process.argv[3] === "pace" ? "pace" : Number(process.argv[3] ?? 6);

assert.ok(mode === "desktop" || mode === "mobile", "Expected desktop or mobile");

assert.ok(
  rounds === "pace" || (Number.isSafeInteger(rounds) && rounds > 0),
  "Expected pace or a positive sample count",
);

await run(async (browser) => {
  const mobile = mode === "mobile";
  const viewport = mobile ? { width: 412, height: 780 } : { width: 960, height: 540 };

  const page = await browser.newPage({
    viewport,
    deviceScaleFactor: 1,
    isMobile: mobile,
    hasTouch: mobile,
  });

  const shaderErrors: string[] = [];

  page.on("console", (message) => {
    if (message.type() === "error" && /WebGL|Shader Error/iu.test(message.text())) {
      shaderErrors.push(message.text());
    }
  });

  await page.routeWebSocket("**/*", () => null);
  await page.addInitScript(() => {
    const modulus = 2 ** 32;
    let seed = 5875;

    Math.random = () => {
      seed = (seed * 1_664_525 + 1_013_904_223) % modulus;

      return seed / modulus;
    };
  });
  await page.goto(baseURL);

  const result = await page.evaluate(
    async ({ count, pace }) => {
      const { ai } = await import("../src/bots.ts");
      const { fresh, step } = await import("../src/sim.ts");
      const { at } = await import("../src/state.ts");
      const { draw } = await import("../src/view.ts");
      const canvas = document.querySelector<HTMLCanvasElement>("#world");
      const gl = canvas?.getContext("webgl2");

      if (!canvas || !gl) {
        throw new Error("Missing arena canvas");
      }

      const drawn = { calls: 0, triangles: 0 };

      const tally = (kind: number, vertices: number, copies = 1) => {
        drawn.calls += 1;
        drawn.triangles += kind === gl.TRIANGLES ? (vertices / 3) * copies : 0;
      };

      const arrays = gl.drawArrays.bind(gl);
      const elements = gl.drawElements.bind(gl);
      const arraysInstanced = gl.drawArraysInstanced.bind(gl);
      const elementsInstanced = gl.drawElementsInstanced.bind(gl);

      gl.drawArrays = (kind, first, vertices) => {
        tally(kind, vertices);
        arrays(kind, first, vertices);
      };

      gl.drawElements = (kind, vertices, type, offset) => {
        tally(kind, vertices);
        elements(kind, vertices, type, offset);
      };

      gl.drawArraysInstanced = (kind, first, vertices, copies) => {
        tally(kind, vertices, copies);
        arraysInstanced(kind, first, vertices, copies);
      };

      gl.drawElementsInstanced = (kind, vertices, type, offset, copies) => {
        tally(kind, vertices, copies);
        elementsInstanced(kind, vertices, type, offset, copies);
      };

      const extension = gl.getExtension("WEBGL_debug_renderer_info");
      const gpu: unknown = extension && gl.getParameter(extension.UNMASKED_RENDERER_WEBGL);
      const pixel = new Uint8Array(4);
      const state = fresh(8, [0, 1, 2, 3, 4, 5, 0, 2]);
      let tick = 0;

      const heard: string[] = [];

      const listen = ({ k }: { k: string }) => {
        heard.push(k);
      };

      const median = (values: number[]) => {
        const sorted = values.toSorted((a, b) => a - b);
        const center = (sorted.length - 1) / 2;

        return (at(sorted, Math.floor(center)) + at(sorted, Math.ceil(center))) / 2;
      };

      const show = (time: number, seconds: number) => {
        const { fx, fz } = at(state.p, 0);
        const look = { yaw: Math.atan2(fx, -fz), range: 10, focus: false, ease: 0 };
        Object.assign(drawn, { calls: 0, triangles: 0 });
        draw(state, 0, time, seconds, listen, { look, aim: { x: 0, z: 0 }, spell: undefined });
      };

      const advance = (until: number) => {
        while (tick < until) {
          step(
            state,
            state.p.map((_, i) => ai(state, i)),
          );
          tick += 1;
        }
      };

      if (pace) {
        const main = document.querySelector("main");
        const hud = document.querySelector<HTMLElement>("#hud");
        main?.toggleAttribute("hidden", true);
        hud?.toggleAttribute("hidden", false);
        advance(420);

        const frames: {
          tick: number;
          width: number;
          calls: number;
          triangles: number;
          ms: number;
        }[] = [];

        let last = performance.now();
        let i = -5;
        const done = Promise.withResolvers<number>();

        const frame = () => {
          try {
            const now = performance.now();
            const ms = now - last;
            last = now;
            const previous = frames.at(-1);

            if (previous) {
              previous.ms = Math.round(ms * 100) / 100;
            }

            if (i === 46) {
              done.resolve(i);

              return;
            }

            if (i >= 0) {
              advance(tick + 3);
            }

            show(state.t, i < 0 ? 1 / 60 : Math.min(0.18, ms / 1000));

            if (i >= 0) {
              const { calls, triangles } = drawn;
              frames.push({ tick, width: canvas.width, calls, triangles, ms: 0 });
            }

            i += 1;
            requestAnimationFrame(frame);
          } catch (error) {
            done.reject(error);
          }
        };

        requestAnimationFrame(frame);
        await done.promise;

        const percentiles = (key: "ms" | "calls" | "triangles") => {
          const sorted = frames.map((f) => f[key]).toSorted((a, b) => a - b);

          return {
            median: median(sorted),
            p95: at(sorted, Math.ceil(0.95 * sorted.length) - 1),
            worst: sorted.at(-1),
          };
        };

        const changes = frames.slice(1).map((f, j) => Math.abs(f.ms - at(frames, j).ms));

        return {
          gpu,
          medianChange: median(changes),
          interval: percentiles("ms"),
          calls: percentiles("calls"),
          triangles: percentiles("triangles"),
          frames,
        };
      }

      const sample = (until: number) => {
        advance(until);
        const frames = [];

        for (let i = -2; i < count; i += 1) {
          const start = performance.now();
          show(state.t + Math.max(0, i) / 60, 1 / 60);
          gl.readPixels(3, 3, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
          const ms = performance.now() - start;

          if (i >= 0) {
            const { triangles, calls } = drawn;
            frames.push({ ms, triangles, calls });
          }
        }

        return {
          tick,
          medianMs: Math.round(median(frames.map((f) => f.ms)) * 100) / 100,
          medianTriangles: median(frames.map((f) => f.triangles)),
          medianCalls: median(frames.map((f) => f.calls)),
        };
      };

      return {
        gpu,
        scenes: {
          arrival: sample(148),
          opening: sample(260),
          crossfire: sample(420),
          spells: sample(600),
          melee: sample(900),
        },
      };
    },
    { count: Number(rounds) || 0, pace: rounds === "pace" },
  );

  assert.deepEqual(shaderErrors, []);
  console.log(JSON.stringify({ mode, viewport, rounds, ...result }, null, 2));
});

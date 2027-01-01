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
      const { ai, at, fresh, step } = await import("../src/sim.ts");
      const { draw, openStudio } = await import("../src/view.ts");
      const { renderer } = openStudio();
      const gl = renderer.getContext();
      const extension = gl.getExtension("WEBGL_debug_renderer_info");
      const gpu: unknown = extension && gl.getParameter(extension.UNMASKED_RENDERER_WEBGL);
      const pixel = new Uint8Array(4);
      const state = fresh(8, [2, 5, 8, 11, 14, 17, 2, 8]);
      let tick = 0;
      renderer.info.autoReset = false;

      const median = (values: number[]) => {
        const sorted = values.toSorted((a, b) => a - b);
        const center = (sorted.length - 1) / 2;

        return (at(sorted, Math.floor(center)) + at(sorted, Math.ceil(center))) / 2;
      };

      const advance = (until: number) => {
        while (tick < until) {
          step(
            state,
            state.p.map((_, i) =>
              i === 0
                ? {
                    keys: [true, false, state.t > 3.7, state.t > 3.3, false],
                    z: state.t > 2.55 ? -0.5 : 0,
                  }
                : ai(state, i),
            ),
          );
          tick += 1;
        }
      };

      if (pace) {
        const main = document.querySelector("main");
        const hud = document.querySelector<HTMLElement>("#hud");
        main?.toggleAttribute("hidden", true);
        hud?.toggleAttribute("hidden", false);
        advance(142);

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

            renderer.info.reset();
            draw(state, 0, state.t, i < 0 ? 1 / 60 : Math.min(0.18, ms / 1000), (cue) => {
              console.debug(cue);
            });

            if (i >= 0) {
              const { calls, triangles } = renderer.info.render;
              frames.push({ tick, width: renderer.domElement.width, calls, triangles, ms: 0 });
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
          renderer.info.reset();
          const start = performance.now();
          draw(state, 0, state.t + Math.max(0, i) / 60, 1 / 60, (cue) => {
            console.debug(cue);
          });
          gl.readPixels(3, 3, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
          const ms = performance.now() - start;

          if (i >= 0) {
            const { triangles, calls } = renderer.info.render;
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
          crossfire: sample(176),
          spells: sample(220),
          nova: sample(236),
          impact: sample(254),
        },
      };
    },
    { count: Number(rounds) || 0, pace: rounds === "pace" },
  );

  assert.deepEqual(shaderErrors, []);
  console.log(JSON.stringify({ mode, viewport, rounds, ...result }, null, 2));
});

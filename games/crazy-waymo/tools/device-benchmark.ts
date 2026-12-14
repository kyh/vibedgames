import { z } from "zod";
import type { WebGLRenderer } from "three";
import type { PostPipeline } from "../src/render/post.ts";
import type { TaxiDebugApi } from "../src/debug/dev-hooks.ts";

declare global {
  interface Window {
    __renderer?: WebGLRenderer;
    __post?: PostPipeline | null;
  }
}

const pre = document.querySelector("pre");
const frame = document.querySelector("iframe");
const status = document.querySelector("#status");

if (!frame?.contentWindow || !status || !pre) {
  throw new Error("Missing benchmark UI");
}

const view = frame.contentWindow;

const routes = [
  { lawn: true, name: "Golden Gate Park", phase: 0.25, u: 0.14, v: 0.4, yaw: 0 },
  { name: "Downtown day", phase: 0.25, u: 0.738, v: 0.19, yaw: 1.57 },
  { name: "Downtown night", phase: 0.7, u: 0.738, v: 0.19, yaw: 1.57 },
];

const settleMs = 4000;
const sampleMs = 6000;

const summary = (values: number[]) => {
  values.sort((a, b) => a - b);
  const at = (p: number) => values[Math.ceil(p * values.length) - 1];

  return { max: at(1), median: at(0.5), p95: at(0.95) };
};

const profileGpu = <Args extends unknown[]>(
  renderer: WebGLRenderer,
  output: { render: (...args: Args) => void },
  samples: () => number[] | null,
  original: (...args: Args) => void = output.render,
) => {
  const gl = renderer.getContext();

  if (!("createQuery" in gl)) {
    return null;
  }

  const ext = z
    .object({ GPU_DISJOINT_EXT: z.number(), TIME_ELAPSED_EXT: z.number() })
    .safeParse(gl.getExtension("EXT_disjoint_timer_query_webgl2")).data;

  if (!ext) {
    return null;
  }

  const pending: { query: WebGLQuery; target: number[] }[] = [];

  const clear = () => {
    for (const item of pending) {
      gl.deleteQuery(item.query);
    }

    pending.length = 0;
  };

  output.render = function render(...args: Args) {
    if (gl.getParameter(ext.GPU_DISJOINT_EXT) === true) {
      clear();
    }

    while (
      pending[0] &&
      gl.getQueryParameter(pending[0].query, gl.QUERY_RESULT_AVAILABLE) === true
    ) {
      const [{ query, target }] = pending;
      pending.shift();
      target.push(Number(gl.getQueryParameter(query, gl.QUERY_RESULT)) / 1e6);
      gl.deleteQuery(query);
    }

    const target = samples();
    const query = target && pending.length < 8 ? gl.createQuery() : null;

    if (!query || !target) {
      original.apply(this, args);

      return;
    }

    gl.beginQuery(ext.TIME_ELAPSED_EXT, query);

    try {
      original.apply(this, args);
    } finally {
      gl.endQuery(ext.TIME_ELAPSED_EXT);
      pending.push({ query, target });
    }
  };

  return () => {
    output.render = original;
    clear();
  };
};

const run = (taxi: TaxiDebugApi, renderer: WebGLRenderer) => {
  const { game } = taxi;
  const runs: object[] = [];
  const { info } = renderer;

  const report = {
    coarse: view.matchMedia("(pointer: coarse)").matches,
    multiDraw: renderer.extensions.has("WEBGL_multi_draw"),
    post: !!view.__post,
    runs,
    sampleMs,
    settleMs,
    userAgent: navigator.userAgent,
    viewport: [view.innerWidth, view.innerHeight],
  };

  const original = game.update.bind(game);
  const { autoReset } = info;

  info.autoReset = false;
  let route = 0;
  let start = -1;
  let previous: number | undefined;
  let intervals: number[] = [];
  let calls: number[] = [];
  let triangles: number[] = [];
  let origin: ReturnType<TaxiDebugApi["probe"]> = null;
  let gpu: number[] = [];
  const samples = () => (previous === undefined ? null : gpu);

  const stopGpu = view.__post
    ? profileGpu(renderer, view.__post, samples)
    : profileGpu(renderer, renderer, samples);

  const pedal = (down: boolean) =>
    view.dispatchEvent(new KeyboardEvent(down ? "keydown" : "keyup", { key: "ArrowUp" }));

  const finish = (error?: string) => {
    pedal(false);
    stopGpu?.();
    game.update = original;
    info.autoReset = autoReset;
    document.removeEventListener("visibilitychange", abort);
    window.removeEventListener("resize", abort);
    frame.remove();
    status.remove();
    pre.textContent = JSON.stringify({ ...report, error }, null, 2);
  };

  const abort = () => {
    finish("Interrupted. Reload and keep the screen visible at a fixed size.");
  };

  document.addEventListener("visibilitychange", abort);
  window.addEventListener("resize", abort);
  renderer.domElement.addEventListener("webglcontextlost", abort, { once: true });

  const stage = (now: number) => {
    const target = routes[route];

    if (!target || !game.car) {
      throw new Error("Missing benchmark route or vehicle");
    }

    status.textContent = `${target.name} · ${route + 1} / ${routes.length}`;
    taxi.setPhase(target.phase);

    if (target.lawn === true) {
      game.car.reset((target.u - 0.5) * 3172, (target.v - 0.5) * 2600, target.yaw);
    } else {
      taxi.teleport(target.u, target.v, target.yaw);
    }

    start = now;
    previous = undefined;
    intervals = [];
    gpu = [];
    calls = [];
    triangles = [];
  };

  game.update = function update(dt) {
    const now = performance.now();

    if (start < 0) {
      stage(now);
    }

    if (now - start >= settleMs) {
      if (previous === undefined) {
        origin = taxi.probe();
        pedal(true);
      } else {
        intervals.push(now - previous);
        calls.push(info.render.calls);
        triangles.push(info.render.triangles);

        if (now - start >= settleMs + sampleMs) {
          pedal(false);
          const end = taxi.probe();
          const displacement = origin && end ? Math.hypot(end.x - origin.x, end.z - origin.z) : 0;
          report.runs.push({
            calls: summary(calls),
            displacement,
            frames: intervals.length,
            gpuMs: gpu.length ? summary(gpu) : null,
            gpuSamples: gpu.length,
            inconclusive: intervals.length < 60 || displacement < 5,
            intervalMs: summary(intervals),
            meanFps: (1000 * intervals.length) / intervals.reduce((sum, x) => sum + x, 0),
            memory: { ...info.memory },
            name: routes[route]?.name,
            pixelRatio: renderer.getPixelRatio(),
            tier: taxi.tier(),
            triangles: summary(triangles),
          });
          route += 1;

          if (route === routes.length) {
            finish();

            original.call(game, dt);

            return;
          }

          stage(now);
          info.reset();

          original.call(game, dt);

          return;
        }
      }

      previous = now;
    }

    info.reset();

    original.call(game, dt);
  };
};

const timer = setInterval(() => {
  if (view.__renderer && view.__taxi?.game.mode.kind === "playing") {
    clearInterval(timer);
    run(view.__taxi, view.__renderer);
  }
}, 200);

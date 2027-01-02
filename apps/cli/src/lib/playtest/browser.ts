import { parseJson } from "@repo/contract/json";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";

import type { JsonValue } from "../types.ts";
import { isJsonObject, isJsonString } from "../types.ts";
import { BrokenGameError } from "./broken-game-error.ts";
import { HarnessError } from "./errors.ts";
import { isBlank } from "./picture.ts";

const READ_FN = `const __botRead = () => {
  const d = window.__GAME_DIAGNOSTICS__, p = (d && d.player) || {};
  return { x: p.x ?? 0, y: p.y ?? 0, z: p.z ?? 0, frame: (d && d.frame) ?? 0, score: (d && d.score) ?? 0, complete: !!(d && d.complete) };
};
const __botDist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);`;

const CONTRACT_READY =
  "window.__GAME_DIAGNOSTICS__ !== undefined && window.__GAME_TEST_HOOKS__ !== undefined";

/** What moved during one tracked window. */
export interface Window {
  path: number;
  peak: number;
  frameBefore: number;
  frame: number;
  scoreBefore: number;
  score: number;
  x: number;
  y: number;
  z: number;
  complete: boolean;
}

/** The run's baseline, read the same way the tracker reads. */
export interface Sample {
  frame: number;
  score: number;
  complete: boolean;
}

const BLANK_LOOKS = 4;
const BLANK_LOOK_GAP_MS = 1500;
const NO_ANSWER = /no response came back/u;

const PACE_FRAMES = 20;
const PACE_MS = 10_000;

const tooSlow = (seen: string) =>
  new HarnessError(
    `the game draws too slowly on this machine to judge it: ${seen}. Run \`vg playtest run\` on a computer with a graphics card.`,
  );

interface GpuInfo {
  renderer: string | null;
  softwareRendered: boolean | null;
  vendor: string | null;
}

const num = (value: JsonValue | undefined) => (Number.isFinite(value) ? Number(value) : 0);

export interface LaunchOptions {
  url: string;
  seed: number;
  headed: boolean;
}

interface Launched {
  before: Sample;
  seedApplied: "hook" | "boot-param";
  manifest: JsonValue | null;
}

export class GameBrowser {
  private readonly bin: string;
  private readonly session: string;

  constructor(bin: string, session: string) {
    this.bin = bin;
    this.session = session;
  }

  private spawn(args: string[]) {
    const res = spawnSync(this.bin, ["--session", this.session, ...args], {
      encoding: "utf-8",
      maxBuffer: 64 * 1024 * 1024,
      timeout: 120_000,
    });

    if (res.error) {
      throw new HarnessError(`couldn't run the playtest browser (${res.error.message}).`);
    }

    return { status: res.status ?? 1, stderr: res.stderr ?? "", stdout: res.stdout ?? "" };
  }

  /**
   * Run one agent-browser command in this session. A heavy game on a machine with no GPU can hold
   * the page longer than agent-browser waits, so a command that got no answer is sent once more:
   * every command sent here must be safe to repeat.
   */
  run(args: string[]) {
    const first = this.spawn(args);

    if (!NO_ANSWER.test(`${first.stderr}${first.stdout}`)) {
      return first;
    }

    const second = this.spawn(args);

    if (NO_ANSWER.test(`${second.stderr}${second.stdout}`)) {
      throw tooSlow("the browser was too busy drawing to answer");
    }

    return second;
  }

  /**
   * Read the payload of a `--json` command. agent-browser wraps every JSON
   * response as `{ success, data, error }`, with the command's payload under
   * `data` — `data.result` for `eval`, `data.messages` for `console`.
   * Verified against agent-browser 0.45. A shape this doesn't recognize is a
   * harness failure, not something to guess around.
   */
  payload(args: string[], key: string) {
    const { status, stdout, stderr } = this.run([...args, "--json"]);
    const text = stdout.trim();

    if (status !== 0) {
      throw new HarnessError(`\`${args[0]}\` failed: ${stderr.trim() || text}`);
    }

    let parsed: JsonValue;

    try {
      parsed = parseJson(text);
    } catch {
      throw new HarnessError(`\`${args[0]} --json\` did not return JSON: ${text.slice(0, 200)}`);
    }

    if (!isJsonObject(parsed)) {
      throw new HarnessError(`unexpected response for \`${args[0]}\`: ${text.slice(0, 200)}`);
    }

    if (parsed.success === false) {
      throw new HarnessError(`\`${args[0]}\` failed: ${JSON.stringify(parsed.error)}`);
    }

    const { data } = parsed;

    if (!isJsonObject(data) || !(key in data)) {
      throw new HarnessError(
        `unexpected agent-browser response for \`${args[0]}\` (no data.${key}): ${text.slice(0, 200)}`,
      );
    }

    return data[key] ?? null;
  }

  evaluate(expression: string) {
    return this.payload(["eval", expression], "result");
  }

  private boot(url: string, headed: boolean, whenAbsent: string) {
    this.run(["console", "--clear"]);
    this.run(["errors", "--clear"]);
    const open = this.run(["open", url, ...(headed ? ["--headed"] : [])]);

    if (open.status !== 0) {
      throw new HarnessError(`couldn't open the game: ${open.stderr.trim() || open.stdout.trim()}`);
    }

    if (this.run(["wait", "--fn", CONTRACT_READY]).status !== 0) {
      this.assertNoPageErrors();
      throw new HarnessError(whenAbsent);
    }
  }

  private applySeed(seed: number, headed: boolean) {
    const probe = this.evaluate(
      "({ hasSeedHook: typeof window.__GAME_TEST_HOOKS__?.seed === 'function', href: location.href })",
    );

    if (isJsonObject(probe) && probe.hasSeedHook === true) {
      return "hook";
    }

    const href = isJsonObject(probe) ? probe.href : undefined;

    if (!isJsonString(href)) {
      throw new HarnessError("couldn't read location.href to apply the seed.");
    }

    const url = new URL(href);
    url.searchParams.set("seed", String(seed));
    this.boot(
      url.toString(),
      headed,
      "the game stopped publishing diagnostics after the seeded reload.",
    );

    return "boot-param";
  }

  /** Open the game, seed it, start a run and wait for the loop to be live. */
  launch({ url, seed, headed }: LaunchOptions) {
    this.boot(
      url,
      headed,
      "the game never published window.__GAME_DIAGNOSTICS__ / window.__GAME_TEST_HOOKS__. It loaded without an uncaught error, so it doesn't implement the diagnostics contract (see the playtest skill's references/diagnostics-contract.md), or publishes it only under ?test=1.",
    );
    const seedApplied = this.applySeed(seed, headed);

    const ack = this.evaluate(
      `(async () => { const h = window.__GAME_TEST_HOOKS__; h.seed?.(${seed}); const ack = await h.setState?.('active-play'); window.__BOT_F0__ = h && window.__GAME_DIAGNOSTICS__.frame; return ack === undefined ? null : ack; })()`,
    );

    if (ack !== null && (!isJsonObject(ack) || ack.state !== "active-play")) {
      throw new HarnessError(
        `setState('active-play') acknowledged ${JSON.stringify(ack)} instead of { state: 'active-play' } — the hook applied a different state or is a no-op.`,
      );
    }

    const live = this.run([
      "wait",
      "--fn",
      "(window.__GAME_DIAGNOSTICS__?.frame ?? 0) > 10 && window.__GAME_DIAGNOSTICS__.frame !== window.__BOT_F0__",
    ]);

    if (live.status !== 0) {
      throw new HarnessError(
        "diagnostics are published but the loop never advanced after seed()/setState('active-play') — check they aren't no-ops.",
      );
    }

    const sample = this.evaluate(`(() => { ${READ_FN} return __botRead(); })()`);

    const before: Sample = isJsonObject(sample)
      ? { complete: sample.complete === true, frame: num(sample.frame), score: num(sample.score) }
      : { complete: false, frame: 0, score: 0 };

    const manifest = this.evaluate(
      "(() => { try { return JSON.parse(JSON.stringify(window.__GAME_PLAYTEST__ ?? null, (key, value) => (key === 'reflex' && typeof value === 'function' ? true : value))); } catch { return null; } })()",
    );

    return { before, manifest, seedApplied } satisfies Launched;
  }

  private assertNoPageErrors() {
    const [first, ...others] = this.pageErrors();

    if (first !== undefined) {
      const text = isJsonObject(first) && isJsonString(first.text) ? first.text : first;
      const shown = isJsonString(text) ? text : JSON.stringify(text);
      const more = others.length > 0 ? ` (and ${others.length} more)` : "";
      throw new BrokenGameError(`the game threw an uncaught error: ${shown}${more}`);
    }
  }

  private assertPlayablePace() {
    const pace = this.evaluate(
      `new Promise((resolve) => {
        const started = performance.now();
        let frames = 0;
        const finish = () => resolve({ frames, ms: performance.now() - started });
        setTimeout(finish, ${PACE_MS});
        const frame = () => {
          frames += 1;
          if (frames >= ${PACE_FRAMES}) { finish(); } else { requestAnimationFrame(frame); }
        };
        requestAnimationFrame(frame);
      })`,
    );

    const frames = isJsonObject(pace) ? num(pace.frames) : 0;

    if (frames < PACE_FRAMES) {
      const seconds = isJsonObject(pace) ? Math.round(num(pace.ms) / 1000) : PACE_MS / 1000;
      this.assertNoPageErrors();
      throw tooSlow(`it drew ${frames} frame${frames === 1 ? "" : "s"} in ${seconds} s`);
    }
  }

  private picture(file: string) {
    const taken = [
      ["screenshot", "canvas", file],
      ["screenshot", file],
    ].some((args) => this.spawn(args).status === 0);

    return taken ? readFileSync(file) : null;
  }

  /**
   * Fail a game that is too broken to play: an uncaught error, or a screen that stays blank. Stop
   * without a verdict when it draws under two frames a second, too few to judge. The screen gets
   * more than one look, because a game can fade in from black. Returns a warning when the picture
   * can't be trusted (a headless browser often captures a WebGPU canvas as black) or can't be taken,
   * because a heavy scene on a machine with no GPU draws too slowly. `out` keeps the picture.
   */
  async assertAlive(out: string | null) {
    this.assertNoPageErrors();
    this.assertPlayablePace();
    const scratch = mkdtempSync(path.join(tmpdir(), "vg-playtest-"));
    const file = path.resolve(out ?? path.join(scratch, "start.png"));

    const look: (looksLeft: number) => Promise<"blank" | "drawn" | "unseen"> = async (
      looksLeft,
    ) => {
      const picture = this.picture(file);

      if (picture === null) {
        return "unseen";
      }

      if (!isBlank(picture)) {
        return "drawn";
      }

      if (looksLeft <= 1) {
        return "blank";
      }

      await delay(BLANK_LOOK_GAP_MS);

      return await look(looksLeft - 1);
    };

    try {
      mkdirSync(path.dirname(file), { recursive: true });

      const seen = await look(BLANK_LOOKS);

      if (seen === "drawn") {
        return null;
      }

      if (seen === "unseen") {
        return "the browser couldn't take a picture of the game, usually because it draws too slowly on this machine, so a blank screen was not ruled out";
      }
    } finally {
      rmSync(scratch, { force: true, recursive: true });
    }

    const webgpu = this.evaluate(
      "(() => { try { const c = document.querySelector('canvas'); return !!c && !c.getContext('2d') && !!c.getContext('webgpu'); } catch { return false; } })()",
    );

    if (webgpu === true) {
      return "the picture of the game is blank, but it draws with WebGPU, which a headless browser often can't capture; look at it with --headed";
    }

    throw new BrokenGameError("the screen is blank: the game loop runs but draws nothing");
  }

  /** Evaluate the injected agent's source in the page, unless an agent is already playing there. */
  inject(source: string) {
    this.evaluate(`window.__PLAYTEST_AGENT__ ? true : (${source}, true)`);
  }

  /** Whether the agent has finished, and why if it stopped early. Null if the page lost it. */
  agentStatus() {
    const status = this.evaluate(
      "(() => { const a = window.__PLAYTEST_AGENT__; return a ? { done: a.done === true, error: a.error ?? null } : null; })()",
    );

    if (!isJsonObject(status)) {
      return null;
    }

    return { done: status.done === true, error: isJsonString(status.error) ? status.error : null };
  }

  /** The agent's published result, as JSON. */
  agentResult() {
    return this.evaluate(
      "(() => { try { return JSON.parse(JSON.stringify(window.__PLAYTEST_AGENT__ ?? null)); } catch { return null; } })()",
    );
  }

  /**
   * Best-effort stop on the failure path: raw spawn, no throw. The agent
   * releases whatever it holds and cancels its frame loop.
   */
  stopAgent() {
    spawnSync(
      this.bin,
      [
        "--session",
        this.session,
        "eval",
        "(() => { window.__PLAYTEST_AGENT__?.stop?.(); return true; })()",
      ],
      { encoding: "utf-8", timeout: 30_000 },
    );
  }

  /** Console messages at error level — `console` returns every level. */
  consoleErrors() {
    const entries = this.payload(["console"], "messages");

    if (!Array.isArray(entries)) {
      throw new HarnessError("`console` returned a non-array `messages`.");
    }

    return entries
      .filter((entry) => isJsonObject(entry) && entry.type === "error")
      .map((entry) =>
        isJsonObject(entry) && isJsonString(entry.text) ? entry.text : JSON.stringify(entry),
      );
  }

  /** Uncaught page errors. */
  pageErrors() {
    const errors = this.payload(["errors"], "errors");

    if (!Array.isArray(errors)) {
      throw new HarnessError("`errors` returned a non-array `errors`.");
    }

    return errors;
  }

  /**
   * Renderer string of the game's own WebGL context, so a SwiftShader run
   * can't pass as performance evidence.
   */
  gpuInfo() {
    const info = this.evaluate(
      `(() => {
        const canvas = document.querySelector("canvas");
        let gl = null;
        try { gl = canvas?.getContext("webgl2") ?? canvas?.getContext("webgl") ?? null; } catch { gl = null; }
        if (!gl) { return null; }
        const debug = gl.getExtension("WEBGL_debug_renderer_info");
        return {
          renderer: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
          vendor: debug ? gl.getParameter(debug.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
        };
      })()`,
    );

    if (!isJsonObject(info) || !isJsonString(info.renderer)) {
      return { renderer: null, softwareRendered: null, vendor: null } satisfies GpuInfo;
    }

    return {
      renderer: info.renderer,
      softwareRendered: /swiftshader|llvmpipe|software|basic render/iu.test(info.renderer),
      vendor: isJsonString(info.vendor) ? info.vendor : null,
    } satisfies GpuInfo;
  }

  close() {
    this.spawn(["close"]);
  }
}

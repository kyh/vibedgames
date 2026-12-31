import type { ChildProcessByStdio } from "node:child_process";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createWriteStream, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import path from "node:path";
import type { Readable } from "node:stream";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

import { poll } from "@repo/smoke";
import type { JsonValue } from "@vibedgames/multiplayer";
import { z } from "zod";
import { inOrder } from "../src/shared/paced.ts";
import { execFileText } from "./exec-file.mts";
import { jsonSchema, probeSchema } from "./page-shapes.mts";
import type { CheckEntry } from "./page-shapes.mts";

if (process.argv.includes("--help")) {
  console.log(
    "node tools/verify-native-soak.mts [dev-url] [output-dir] [seconds=240]\nRequires Appium on PATH with XCUITest installed; inherits APPIUM_HOME. WAYMO_APPIUM_MAIN optionally selects a local Appium module run with Node. WAYMO_APPIUM_HOME optionally overrides the inherited driver home.\nExample for this machine's temporary install:\nWAYMO_APPIUM_MAIN=/private/tmp/crazy-waymo-ios-tools/node_modules/appium/index.js WAYMO_APPIUM_HOME=/private/tmp/crazy-waymo-ios-appium node tools/verify-native-soak.mts\nCreates/deletes one owned simulator; preserves every existing simulator. Run serially.",
  );
  process.exit(0);
}

const url = process.argv[2] ?? "http://localhost:5193/?time=noon&offline=1";
const durationSeconds = Number(process.argv[4] ?? 240);

if (!Number.isFinite(durationSeconds) || durationSeconds < 120 || durationSeconds > 600) {
  throw new Error("Soak duration must be 120..600 seconds");
}

const out = process.argv[3] ?? `/private/tmp/waymo-native-soak-${process.pid}`;
const preserved = new Set<string>();

mkdirSync(out, { recursive: true });

const revisionSource = readFileSync(
  fileURLToPath(new URL("../src/world/world-bin.ts", import.meta.url)),
  "utf-8",
);

const expectedRevision = Number(
  /export const WORLD_REV = (?<revision>\d+);/u.exec(revisionSource)?.groups?.revision,
);

if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 1) {
  throw new Error("Cannot read expected WORLD_REV from source");
}

const pointSchema = z.object({ x: z.number(), y: z.number() });

type Point = z.infer<typeof pointSchema>;

const deviceStateSchema = z.object({ id: z.string(), state: z.string() });

const devicesSchema = z.object({
  devices: z.record(z.string(), z.array(z.object({ state: z.string(), udid: z.string() }))),
});

const runtimesSchema = z.object({
  runtimes: z.array(
    z.object({
      identifier: z.string(),
      isAvailable: z.boolean(),
      name: z.string(),
      version: z.string(),
    }),
  ),
});

const deviceTypesSchema = z.object({
  devicetypes: z.array(z.object({ identifier: z.string(), name: z.string() })),
});

const webDriverSchema = z.object({ value: z.unknown() });

const webDriverErrorSchema = z.object({ error: z.string().min(1) });

const eventSchema = z.object({
  cta: z.boolean(),
  mode: z.string().nullable().default(null),
  phase: z.string(),
  pointer: z.string(),
  pointerId: z.number(),
  tag: z.string().nullable().default(null),
  trusted: z.boolean(),
  type: z.string(),
  x: z.number(),
  y: z.number(),
});

type StartEvent = z.infer<typeof eventSchema>;

const snapshotSchema = z.object({
  banner: z.object({ inert: z.boolean().nullish(), opacity: z.string().nullish() }),
  cta: z.object({
    center: pointSchema.nullish(),
    pointerEvents: z.string().nullish(),
    rect: z.object({ width: z.number() }).nullish(),
  }),
  events: z.array(eventSchema),
  fonts: z.string().nullish(),
  hit: z.object({ cta: z.boolean() }).nullish(),
  mode: z.string().nullish(),
  ready: z.boolean().nullish(),
  visibility: z.string().nullish(),
});

const rectSchema = z.object({
  height: z.number(),
  width: z.number(),
  x: z.number(),
  y: z.number(),
});

const elementsSchema = z.array(
  z.object({ "element-6066-11e4-a52e-4f735466cecf": z.string().optional() }),
);

const metricsSchema = z.object({
  finite: z.boolean(),
  frames: z.number(),
  maxFoamIndices: z.number(),
  maxSteer: z.number(),
  maxThrottle: z.number(),
  movingFraction: z.number(),
  wetFrames: z.number(),
});

const waterProbeSchema = probeSchema.extend({ waterContact: z.object({ kind: z.string() }) });

const consoleEntrySchema = z.object({
  level: jsonSchema.optional(),
  source: jsonSchema.optional(),
  text: z.coerce.string().optional(),
  url: z.coerce.string().optional(),
});

interface StartAttempt {
  [key: string]: JsonValue;
  attempt: number;
  before: JsonValue;
}

interface StageReport {
  [key: string]: JsonValue;
  kind: string;
  legs: JsonValue[];
  loadingMs: number;
  name: string;
  phase: number;
  resourcesBefore: JsonValue;
  samples: JsonValue[];
}

interface NativeReport {
  appiumPid?: number;
  cases: StageReport[];
  checkedAt: string;
  checks: CheckEntry[];
  deleteFailure?: string;
  durationSeconds: number;
  expectedRevision: number;
  failure?: string;
  failureState?: JsonValue;
  finalResources?: JsonValue;
  initialResources?: JsonValue;
  interrupted?: string;
  ownedSimulator?: string;
  ownedSimulatorDeleted?: boolean;
  passed?: boolean;
  preservationFailure?: string;
  preservedBefore?: z.infer<typeof deviceStateSchema>[];
  runtime?: { device: string; name: string; version: string };
  scope: string;
  sessionCleanup?: string;
  sessionId?: string;
  shutdownNote?: string;
  startAttempts?: StartAttempt[];
  url: string;
  world?: JsonValue;
}

const report: NativeReport = {
  cases: [],
  checkedAt: new Date().toISOString(),
  checks: [],
  durationSeconds,
  expectedRevision,
  scope:
    "Native iOS Safari simulator sustained rendering and resource stability. Default-framebuffer render submissions, not display callbacks or GPU timings. Staged routes; trusted native touch drives. No physical-phone, heap, power or thermal claim.",
  url,
};

let ownedId: string | null = null;
let appium: ChildProcessByStdio<null, Readable, Readable> | null = null;
let sessionId: string | null = null;
let endpoint = "";
let cleaned: Promise<void> | null = null;
let touchOffset: Point | null = null;

const save = () => {
  writeFileSync(path.join(out, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
};

const check = (name: string, passed: boolean, evidence: JsonValue) => {
  const entry = { evidence, name, passed };

  report.checks.push(entry);
  console.log(JSON.stringify(entry));
  save();
};

const command = async (name: string, args: readonly string[], timeout = 120_000) => {
  const { stdout } = await execFileText(name, args, { timeout });

  return stdout.trim();
};

const states = async () => {
  const data = devicesSchema.parse(
    JSON.parse(await command("xcrun", ["simctl", "list", "devices", "--json"])),
  );

  return Object.values(data.devices)
    .flat()
    .filter((device) => ownedId === null || device.udid !== ownedId)
    .map((device) => ({ id: device.udid, state: device.state }))
    .toSorted((a, b) => a.id.localeCompare(b.id));
};

const port = async () => {
  const server = createServer();
  const listening = Promise.withResolvers<null>();

  server.once("error", listening.reject);
  server.listen(0, "127.0.0.1", () => {
    listening.resolve(null);
  });
  await listening.promise;

  const address = z.object({ port: z.number().int() }).safeParse(server.address());

  if (!address.success) {
    throw new TypeError("No owned local port");
  }

  const result = address.data.port;
  const closed = Promise.withResolvers<null>();

  server.close(() => {
    closed.resolve(null);
  });
  await closed.promise;

  return result;
};

const http = async (method: string, route: string, body?: JsonValue, timeout = 180_000) => {
  const init: RequestInit = {
    headers: { "content-type": "application/json" },
    method,
    signal: AbortSignal.timeout(timeout),
  };

  if (body !== undefined) {
    init.body = JSON.stringify(body);
  }

  const response = await fetch(`${endpoint}${route}`, init);

  const data = jsonSchema.parse(await response.json());
  const { value } = webDriverSchema.parse(data);

  if (!response.ok || webDriverErrorSchema.safeParse(value).success) {
    throw new Error(`${method} ${route}: ${JSON.stringify(value ?? data)}`);
  }

  return value;
};

const call = async (method: string, route: string, body?: JsonValue) => {
  if (sessionId === null || sessionId === "") {
    throw new Error("Owned Safari session absent");
  }

  return await http(method, `/session/${sessionId}${route}`, body);
};

const evaluate = async (script: string) =>
  await call("POST", "/execute/sync", { args: [], script });

const read = async <T,>(script: string, schema: z.ZodType<T>) =>
  schema.parse(await evaluate(script));

const readBoth = async <T,>(script: string, schema: z.ZodType<T>) => {
  const raw = jsonSchema.parse(await evaluate(script));

  return { raw, value: schema.parse(raw) };
};

const until = async (script: string, timeout = 120_000) => {
  const met = await poll(
    async () => Boolean(await evaluate(script)),
    (value) => value,
    { intervalMs: 500, timeoutMs: timeout },
  );

  if (met === null) {
    throw new Error(`Timeout: ${script}`);
  }
};

const SNAPSHOT = `
    const cta=document.querySelector('#banner-cta'),banner=document.querySelector('#banner');
    const rect=cta?.getBoundingClientRect(),style=cta?getComputedStyle(cta):null,bs=banner?getComputedStyle(banner):null;
    const center=rect?{x:rect.x+rect.width/2,y:rect.y+rect.height/2}:null;
    const describe=element=>element?{id:element.id,tag:element.tagName,cta:!!element.closest('#banner-cta'),ignored:!!element.closest('[data-gamepad-ignore]')}:null;
    return {mode:window.__taxi?.game.mode.kind,ready:window.__taxi?.game.isReady,fonts:document.fonts?.status,focus:document.hasFocus(),visibility:document.visibilityState,
      banner:{classes:banner?.className,inert:banner?.inert,opacity:bs?.opacity,display:bs?.display,visibility:bs?.visibility},
      cta:{rect:rect?.toJSON(),center,pointerEvents:style?.pointerEvents,visibility:style?.visibility,transform:style?.transform,animation:style?.animationName},
      hit:center?describe(document.elementFromPoint(center.x,center.y)):null,
      active:describe(document.activeElement),viewport:{width:innerWidth,height:innerHeight,screenWidth:screen.width,screenHeight:screen.height,dpr:devicePixelRatio,scrollX,scrollY,visual:window.visualViewport?{offsetLeft:visualViewport.offsetLeft,offsetTop:visualViewport.offsetTop,pageTop:visualViewport.pageTop,width:visualViewport.width,height:visualViewport.height,scale:visualViewport.scale}:null},
      events:window.__coastSafari?.events??[],errors:window.__coastSafari?.errors??[]};
  `;

const startSnapshot = async () => await readBoth(SNAPSHOT, snapshotSchema);

const waitForStartTarget = async () => {
  const begin = Date.now();

  const settle: (
    previous: Point | null,
    stable: number,
  ) => Promise<Awaited<ReturnType<typeof startSnapshot>> & { center: Point }> = async (
    previous,
    stable,
  ) => {
    if (Date.now() - begin >= 15_000) {
      throw new Error("Start CTA did not become visible, hit-testable and center-stable");
    }

    const snapshot = await startSnapshot();
    const state = snapshot.value;
    const center = state.cta.center ?? null;

    const visible =
      state.ready === true &&
      state.fonts === "loaded" &&
      state.visibility === "visible" &&
      state.banner.inert !== true &&
      Number(state.banner.opacity) >= 0.99 &&
      state.cta.pointerEvents === "auto" &&
      state.hit?.cta === true &&
      (state.cta.rect?.width ?? 0) > 0;

    const steady =
      visible &&
      center !== null &&
      previous !== null &&
      Math.hypot(center.x - previous.x, center.y - previous.y) < 0.5;

    const count = steady ? stable + 1 : 0;

    if (count >= 2 && center !== null) {
      return { ...snapshot, center };
    }

    await sleep(250);

    return await settle(center, count);
  };

  return await settle(null, 0);
};

const touchActions = (id: string, x: number, y: number, holdMs: number, dragX = 0) => {
  const steps: JsonValue[] = [
    { duration: 0, origin: "viewport", type: "pointerMove", x, y },
    { button: 0, type: "pointerDown" },
  ];

  if (dragX !== 0) {
    steps.push({ duration: 200, origin: "viewport", type: "pointerMove", x: x + dragX, y });
  }

  steps.push({ duration: holdMs, type: "pause" }, { button: 0, type: "pointerUp" });

  return [{ actions: steps, id, parameters: { pointerType: "touch" }, type: "pointer" }];
};

const inNativeContext = async <T,>(step: () => Promise<T>) => {
  const context = z.string().parse(await call("GET", "/context"));

  await call("POST", "/context", { name: "NATIVE_APP" });

  try {
    return await step();
  } finally {
    await call("POST", "/context", { name: context });
  }
};

const directStartTouch = async (webCenter: Point, attempt: number) =>
  await inNativeContext(async () => {
    const elements = elementsSchema.parse(
      await call("POST", "/elements", {
        using: "accessibility id",
        value: "Start driving",
      }),
    );

    if (elements.length !== 1) {
      throw new Error(`Expected one native Start button, found ${elements.length}`);
    }

    const id = elements[0]?.["element-6066-11e4-a52e-4f735466cecf"];

    if (id === undefined || id === "") {
      throw new Error("Native Start accessibility element missing ID");
    }

    const nativeRect = jsonSchema.parse(await call("GET", `/element/${id}/rect`));
    const rect = rectSchema.parse(nativeRect);
    const x = Math.round(rect.x + rect.width / 2);
    const y = Math.round(rect.y + rect.height / 2);
    const offset = { x: x - webCenter.x, y: y - webCenter.y };

    const evidence = {
      duration: 100,
      method: "native-w3c-touch",
      nativeCenter: { x, y },
      nativeRect,
      offset,
      webCenter,
    };

    await call("POST", "/actions", { actions: touchActions(`start-${attempt}`, x, y, 100) });

    return { evidence, offset };
  });

const isTouch = (event: StartEvent, type: string) =>
  event.type === type &&
  event.phase === "capture" &&
  event.trusted &&
  event.cta &&
  event.pointer === "touch";

const activateStart = async () => {
  const before = await waitForStartTarget();
  const eventIndex = before.value.events.length;
  const entry: StartAttempt = { attempt: 1, before: before.raw };

  report.startAttempts = [entry];
  save();

  const gesture = await directStartTouch(before.center, 1);

  touchOffset = gesture.offset;
  entry.gesture = gesture.evidence;
  await sleep(700);

  const after = await startSnapshot();
  const events = after.value.events.slice(eventIndex);

  entry.after = after.raw;
  entry.events = events;

  const down = events.find((event) => isTouch(event, "pointerdown"));

  const up = events.find(
    (event) => isTouch(event, "pointerup") && event.pointerId === down?.pointerId,
  );

  const validTouch =
    down !== undefined &&
    up !== undefined &&
    Math.hypot(up.x - down.x, up.y - down.y) <= 12 &&
    !events.some((event) => event.type === "pointercancel" && event.pointerId === down.pointerId);

  entry.delivery = validTouch ? "trusted-cta-pointerup" : "invalid-first-touch";
  save();

  if (!validTouch) {
    throw new Error("First native Start gesture was not a valid trusted touch release; no retries");
  }

  try {
    await until('return window.__taxi.game.mode.kind === "playing";', 25_000);
  } catch (error) {
    const failure = await startSnapshot();

    entry.failureState = failure.raw;
    save();
    throw new Error(`First native touch did not start play (mode ${failure.value.mode})`, {
      cause: error,
    });
  }

  const completed = await startSnapshot();

  entry.completed = completed.raw;
  save();
  check(
    "First native Start touch reaches play without retry",
    completed.value.mode === "playing" && validTouch,
    { attempts: report.startAttempts },
  );
};

const screenshot = async (name: string) => {
  const png = z.string().parse(await call("GET", "/screenshot"));

  writeFileSync(path.join(out, `${name}.png`), Buffer.from(png, "base64"));
};

const stopAppium = async (child: ChildProcessByStdio<null, Readable, Readable>) => {
  child.kill("SIGTERM");

  try {
    await Promise.race([once(child, "exit"), sleep(3000)]);
  } catch (error) {
    console.warn(`Appium exit wait failed: ${String(error)}`);
  }

  if (child.exitCode === null && child.signalCode === null) {
    child.kill("SIGKILL");
  }
};

const releaseSimulator = async (id: string) => {
  try {
    await command("xcrun", ["simctl", "shutdown", id], 60_000);
  } catch (error) {
    report.shutdownNote = String(error);
  }

  try {
    await command("xcrun", ["simctl", "delete", id], 60_000);
    report.ownedSimulatorDeleted = true;
  } catch (error) {
    report.deleteFailure = String(error);
  }
};

const cleanOnce = async () => {
  if (sessionId !== null && sessionId !== "") {
    try {
      await http("DELETE", `/session/${sessionId}`, undefined, 45_000);
    } catch (error) {
      report.sessionCleanup = String(error);
    }

    sessionId = null;
  }

  if (appium) {
    await stopAppium(appium);
  }

  if (ownedId !== null && !preserved.has(ownedId)) {
    await releaseSimulator(ownedId);
  }

  try {
    const after = await states();

    check(
      "Existing simulator states preserved",
      JSON.stringify(after) === JSON.stringify(report.preservedBefore),
      after,
    );
  } catch (error) {
    report.preservationFailure = String(error);
  }

  save();
};

const cleanup = async () => {
  cleaned ??= cleanOnce();
  await cleaned;
};

const interrupt = async (signal: string) => {
  report.interrupted = signal;
  await cleanup();
  process.exit(1);
};

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, () => {
    void interrupt(signal);
  });
}

const INSTRUMENTATION = `
  const s = window.__coastSafari, renderer = window.__renderer, game = window.__taxi.game;
  const foam = game.scene.getObjectByName('vehicle-water-foam');
  const make = () => ({ bins: new Uint32Array(4001), count: 0, sum: 0, max: 0, over50: 0, over100: 0 });
  const add = (h, ms) => { if (!Number.isFinite(ms) || ms < 0) return; h.bins[Math.min(4000, Math.floor(ms * 4))]++; h.count++; h.sum += ms; h.max = Math.max(h.max, ms); if (ms > 50) h.over50++; if (ms > 100) h.over100++; };
  const summary = h => { const q = f => { let n = 0; const at = Math.ceil(h.count * f); for (let i = 0; i < h.bins.length; i++) { n += h.bins[i]; if (n >= at) return i / 4; } return null; }; return { count: h.count, medianMs: h.count ? q(.5) : null, p95Ms: h.count ? q(.95) : null, maxMs: h.max, meanMs: h.count ? h.sum / h.count : null, over50: h.over50, over100: h.over100, precisionMs: .25, histogramCeilingMs: 1000 }; };
  s.measure = { all: make(), moving: make(), cpu: make(), transition: make(), active: false, previous: null, frames: 0, movingFrames: 0, maxCalls: 0, maxTriangles: 0, callSum: 0, triangleSum: 0, finite: true, wetFrames: 0, maxThrottle: 0, maxSteer: 0, maxFoamIndices: 0, tiers: new Uint32Array(5), totalRenders: 0 };
  s.metrics = () => { const m = s.measure; return { all: summary(m.all), moving: summary(m.moving), renderCpu: summary(m.cpu), transition: summary(m.transition), frames: m.frames, movingFrames: m.movingFrames, movingFraction: m.frames ? m.movingFrames / m.frames : 0, meanCalls: m.frames ? m.callSum / m.frames : 0, maxCalls: m.maxCalls, meanTriangles: m.frames ? m.triangleSum / m.frames : 0, maxTriangles: m.maxTriangles, finite: m.finite, wetFrames: m.wetFrames, maxThrottle: m.maxThrottle, maxSteer: m.maxSteer, maxFoamIndices: m.maxFoamIndices, tiers: Array.from(m.tiers), totalRenders: m.totalRenders }; };
  s.resources = () => ({ at: performance.now(), renderer: { ...renderer.info.memory }, programs: renderer.info.programs?.length ?? 0, parcels: game.city.parcelStreamStats(), tier: window.__perf.tier(), pixelRatio: renderer.getPixelRatio(), buffer: { width: renderer.domElement.width, height: renderer.domElement.height }, mode: game.mode.kind, visibility: document.visibilityState, contextLost: renderer.getContext().isContextLost() });
  const render = renderer.render;
  renderer.render = function(...args) {
    if (this.getRenderTarget() !== null) return render.apply(this, args);
    const m = s.measure, now = performance.now(), dt = m.previous === null ? null : now - m.previous;
    const result = render.apply(this, args), cpu = performance.now() - now;
    m.previous = now; m.totalRenders++;
    if (dt !== null) add(m.active ? m.all : m.transition, dt);
    if (m.active) {
      const car = game.car, input = game.input.carInput(); m.frames++;
      if (Math.abs(car.speed) > 1) { m.movingFrames++; if (dt !== null) add(m.moving, dt); }
      add(m.cpu, cpu); m.callSum += this.info.render.calls; m.triangleSum += this.info.render.triangles;
      m.maxCalls = Math.max(m.maxCalls, this.info.render.calls); m.maxTriangles = Math.max(m.maxTriangles, this.info.render.triangles);
      m.finite &&= [car.position.x, car.position.y, car.position.z, car.speed, car.heading].every(Number.isFinite);
      if (car.waterContact.kind === 'floating') m.wetFrames++;
      m.maxThrottle = Math.max(m.maxThrottle, input.throttle); m.maxSteer = Math.max(m.maxSteer, Math.abs(input.steer));
      if (foam?.visible) m.maxFoamIndices = Math.max(m.maxFoamIndices, foam.geometry.drawRange.count);
      const tier = window.__perf.tier(); if (tier >= 0 && tier < 5) m.tiers[tier]++;
    }
    return result;
  };
  s.resetMetrics = () => { for (const key of ['all','moving','cpu','transition']) { const h = s.measure[key]; h.bins.fill(0); h.count = h.sum = h.max = h.over50 = h.over100 = 0; } Object.assign(s.measure,{ active:false, previous:null, frames:0, movingFrames:0, maxCalls:0, maxTriangles:0, callSum:0, triangleSum:0, finite:true, wetFrames:0, maxThrottle:0, maxSteer:0, maxFoamIndices:0 }); s.measure.tiers.fill(0); };
  return true;
`;

const POINTER_HOOKS = `
    window.__coastSafari={errors:[],events:[]};
    const bounded=(array,value)=>{if(array.length<64)array.push(value);};
    window.addEventListener('error',e=>bounded(window.__coastSafari.errors,String(e.message)));
    window.addEventListener('unhandledrejection',e=>bounded(window.__coastSafari.errors,String(e.reason)));
    const canvas=window.__renderer.domElement;
    canvas.addEventListener('webglcontextlost',()=>bounded(window.__coastSafari.errors,'webglcontextlost'));
    for(const type of ['pointerdown','pointerup','pointercancel']) for(const capture of [true,false]) document.addEventListener(type,e=>{
      const a=window.__coastSafari.events;if(a.length>=64)a.shift();a.push({type,phase:capture?'capture':'bubble',trusted:e.isTrusted,pointer:e.pointerType,pointerId:e.pointerId,mode:window.__taxi.game.mode.kind,cta:!!e.target.closest?.('#banner-cta'),tag:e.target.tagName,x:e.clientX,y:e.clientY});
    },{capture,passive:true});return true;
  `;

const WORLD_SETUP = `
    window.__nativeSetup=null;
    Promise.all([import('/src/world/player-spawn.ts'),import('/src/world/world-bin.ts')]).then(async([spawn,bin])=>{
      const g=window.__taxi.game,c=g.city;
      const world={network:c.network,solids:g.solidIndex,decks:c.getDecks(),heightAt:(x,z)=>c.heightAt(x,z)};
      const target={x:420,z:-450};
      const edges=c.network.edges.filter(e=>e.len>=30).map(e=>({e,p:c.network.sample(e,e.len*.5)})).toSorted((a,b)=>Math.hypot(a.p.x-target.x,a.p.z-target.z)-Math.hypot(b.p.x-target.x,b.p.z-target.z));
      let candidate=null;
      for(const {e} of edges.slice(0,512)) { for(const sign of [-1,1]) { const p=spawn.spawnOnEdge(c.network,e,.5,sign);if(spawn.isPlayerSpawnSafe(world,p)){candidate=p;break;} } if(candidate)break; }
      if(!candidate)throw new Error('No safe dense-district 80u driving corridor');
      window.__coastSafari.denseSpawn=candidate;
      const bytes=await(await fetch('/world/world.bin?v='+bin.WORLD_REV)).arrayBuffer();
      const inflated=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      const installed=bin.deserializeWorldBin(inflated);
      window.__nativeSetup={revision:bin.WORLD_REV,installedRevision:installed.rev,denseSpawn:candidate};
    }).catch(e=>window.__nativeSetup={error:String(e)});return true;
  `;

const RESOURCES = "return window.__coastSafari.resources();";

const TOTAL_RENDERS = "return window.__coastSafari.measure.totalRenders;";

const currentOffset = () => {
  if (touchOffset === null) {
    throw new Error("Native touch offset unknown before the first Start touch");
  }

  return touchOffset;
};

const heldTouch = async (label: string, holdMs: number, dragX: number) => {
  const point = await readBoth(
    `const x=Math.round(innerWidth*.3),y=Math.round(innerHeight*.58),e=document.elementFromPoint(x,y);return {x,y,tag:e?.tagName};`,
    pointSchema.extend({ tag: z.string().nullish() }),
  );

  if (point.value.tag !== "CANVAS") {
    throw new Error(`Drive input covered: ${JSON.stringify(point.raw)}`);
  }

  const offset = currentOffset();
  const x = Math.round(point.value.x + offset.x);
  const y = Math.round(point.value.y + offset.y);

  await inNativeContext(
    async () =>
      await call("POST", "/actions", { actions: touchActions(label, x, y, holdMs, dragX) }),
  );
};

const stage = async (kind: string, phase: number) => {
  await evaluate(`const t=window.__taxi,g=t.game,s=window.__coastSafari;
    s.measure.active=false;s.measure.previous=null;t.setTime(600);t.setPhase(${phase});t.setFreecam(false);g.input.setScripted(null);
    const pose=${kind === "coast" ? "{x:-1510,z:200,yaw:0}" : "s.denseSpawn"};
    g.car.reset(pose.x,pose.z,pose.yaw);g.rig.snapTo(g.car);
    g.traffic.reset({gx:g.city.gridX(pose.x),gz:g.city.gridZ(pose.z)},70);g.traffic.setHoldRecycle(true);return true;`);
  await sleep(1500);
};

const PAUSE_TARGETS = [
  ['.waymo-touch [aria-label="Pause"]', true],
  ["#waymo-pause .pcta", false],
] as const;

const nativePauseResume = async () => {
  for await (const [selector, pause] of inOrder(PAUSE_TARGETS)) {
    const target = await read(
      `const e=document.querySelector(${JSON.stringify(selector)});if(!e)return null;const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};`,
      pointSchema.nullable(),
    );

    if (!target) {
      const unsupported: JsonValue = { unsupportedSelector: selector };

      return { evidence: unsupported, resumed: false };
    }

    const offset = currentOffset();

    await inNativeContext(
      async () =>
        await call("POST", "/actions", {
          actions: touchActions(
            "pause-native",
            Math.round(target.x + offset.x),
            Math.round(target.y + offset.y),
            100,
          ),
        }),
    );
    await until(`return window.__taxi.game.paused === ${pause};`, 5000);

    if (pause) {
      const before = await read(TOTAL_RENDERS, z.number());

      await sleep(1500);

      const after = await read(TOTAL_RENDERS, z.number());

      check("Native pause stops repeated rendering", after - before <= 1, { after, before });
    }
  }

  const before = await read(TOTAL_RENDERS, z.number());

  await sleep(700);

  const after = await read(TOTAL_RENDERS, z.number());

  const renders = after - before;

  const evidence: JsonValue = { renders, resumed: renders > 10 };

  return { evidence, resumed: renders > 10 };
};

const launchAppium = (appiumPort: number) => {
  const log = createWriteStream(path.join(out, "appium.log"));

  const appiumArgs = [
    "--address",
    "127.0.0.1",
    "--port",
    String(appiumPort),
    "--log-level",
    "warn",
    "--log-timestamp",
  ];

  const appiumEnv = { ...process.env };
  const appiumHome = process.env.WAYMO_APPIUM_HOME;

  if (appiumHome !== undefined && appiumHome !== "") {
    appiumEnv.APPIUM_HOME = appiumHome;
  }

  const appiumMain = process.env.WAYMO_APPIUM_MAIN;
  const viaNode = appiumMain !== undefined && appiumMain !== "";

  if (viaNode) {
    appiumArgs.unshift(appiumMain);
  }

  const child = spawn(viaNode ? process.execPath : "appium", appiumArgs, {
    env: appiumEnv,
    stdio: ["ignore", "pipe", "pipe"],
  });

  child.stdout.pipe(log);
  child.stderr.pipe(log);

  return child;
};

const awaitAppium = async (child: ChildProcessByStdio<null, Readable, Readable>) => {
  let failure: Error | null = null;

  child.once("error", (error) => {
    failure = error;
  });

  const attempt: (remaining: number) => Promise<boolean> = async (remaining) => {
    if (failure !== null) {
      throw new Error("Could not launch owned Appium", { cause: failure });
    }

    if (remaining === 0) {
      return false;
    }

    try {
      await http("GET", "/status", undefined, 1000);

      return true;
    } catch {
      await sleep(500);

      return await attempt(remaining - 1);
    }
  };

  if (!(await attempt(60))) {
    throw new Error("Owned Appium server did not become ready");
  }
};

const driveLegs = async (
  phase: { kind: string; name: string; phase: number },
  stageReport: StageReport,
  travels: number[],
  deadline: number,
  nextResource: number,
) => {
  if (Date.now() >= deadline) {
    return;
  }

  await stage(phase.kind, phase.phase);

  const before = await read("return window.__taxi.probe();", waterProbeSchema);

  await evaluate(
    "window.__coastSafari.measure.active=true;window.__coastSafari.measure.previous=null;return true;",
  );

  const holdMs = phase.kind === "coast" ? 8000 : 3000;

  await heldTouch(
    `${phase.name}-${stageReport.legs.length}`,
    holdMs,
    phase.kind === "coast" ? 35 : 0,
  );
  await evaluate(
    "window.__coastSafari.measure.active=false;window.__coastSafari.measure.previous=null;return true;",
  );

  const after = await read("return window.__taxi.probe();", waterProbeSchema);
  const travel = Math.hypot(after.x - before.x, after.z - before.z);

  travels.push(travel);
  stageReport.legs.push({
    endSpeed: after.speed,
    headingChange: after.heading - before.heading,
    holdMs,
    travel,
    water: after.waterContact.kind,
  });

  let next = nextResource;

  if (Date.now() >= nextResource) {
    stageReport.samples.push(await read(RESOURCES, jsonSchema));
    next = Date.now() + 15_000;
  }

  await driveLegs(phase, stageReport, travels, deadline, next);
};

const PHASES = [
  { kind: "dense", name: "dense-day", phase: 0.25 },
  { kind: "coast", name: "coast-day", phase: 0.25 },
  { kind: "dense", name: "dense-night", phase: 0.7 },
  { kind: "coast", name: "coast-night", phase: 0.7 },
] as const;

const soakPhase = async (phase: (typeof PHASES)[number]) => {
  await stage(phase.kind, phase.phase);

  const loadingStart = Date.now();

  await until("return window.__taxi.game.city.parcelStreamStats().pending===0;", 60_000);

  const loadingMs = Date.now() - loadingStart;

  await evaluate("window.__coastSafari.resetMetrics();return true;");

  const stageReport: StageReport = {
    kind: phase.kind,
    legs: [],
    loadingMs,
    name: phase.name,
    phase: phase.phase,
    resourcesBefore: await read(RESOURCES, jsonSchema),
    samples: [],
  };

  const travels: number[] = [];

  await driveLegs(
    phase,
    stageReport,
    travels,
    Date.now() + (durationSeconds * 1000) / PHASES.length,
    0,
  );

  const metrics = await readBoth("return window.__coastSafari.metrics();", metricsSchema);

  stageReport.metrics = metrics.raw;
  stageReport.resourcesAfter = await read(RESOURCES, jsonSchema);
  report.cases.push(stageReport);
  save();

  const m = metrics.value;

  check(
    `Sustained native motion and finite rendering (${phase.name})`,
    m.frames > 60 &&
      m.movingFraction > 0.45 &&
      m.maxThrottle === 1 &&
      m.finite &&
      travels.every((travel) => travel > 8),
    { legs: stageReport.legs.length, metrics: metrics.raw },
  );

  if (phase.kind === "coast") {
    check(
      `Floating steering and foam (${phase.name})`,
      m.wetFrames / m.frames > 0.95 && m.maxSteer > 0.4 && m.maxFoamIndices > 0,
      {
        maxFoamIndices: m.maxFoamIndices,
        maxSteer: m.maxSteer,
        wetFraction: m.wetFrames / m.frames,
      },
    );
  }

  await screenshot(phase.name);
};

const isSevere = (entry: JsonValue) => {
  const parsed = consoleEntrySchema.safeParse(entry);

  if (!parsed.success) {
    return false;
  }

  const { level, source, text } = parsed.data;

  return (
    (level === "error" || level === "SEVERE") &&
    !(
      source === "network" &&
      /\/world\/rest\.bin\?v=\d+$/u.test(parsed.data.url ?? "") &&
      String(text).includes("404")
    )
  );
};

const consoleEntryOf = (entry: { level: JsonValue; message: string }) => {
  try {
    return JSON.parse(entry.message);
  } catch {
    return { level: entry.level, text: entry.message };
  }
};

const recordFailureState = async () => {
  try {
    const { raw } = await startSnapshot();

    report.failureState = raw;
  } catch {
    report.failureState = null;
  }

  try {
    await screenshot("failure");
  } catch (error) {
    console.warn(`Failure screenshot failed: ${String(error)}`);
  }
};

try {
  const before = await states();

  report.preservedBefore = before;

  for (const device of before) {
    preserved.add(device.id);
  }

  const { runtimes } = runtimesSchema.parse(
    JSON.parse(await command("xcrun", ["simctl", "list", "runtimes", "--json"])),
  );

  const [runtime] = runtimes
    .filter((candidate) => candidate.isAvailable && candidate.name.startsWith("iOS"))
    .toSorted((a, b) => b.version.localeCompare(a.version, undefined, { numeric: true }));

  const { devicetypes: types } = deviceTypesSchema.parse(
    JSON.parse(await command("xcrun", ["simctl", "list", "devicetypes", "--json"])),
  );

  const type = types.find((candidate) => candidate.name === "iPhone 17 Pro");

  if (!runtime || !type) {
    throw new Error("Available iOS runtime / iPhone 17 Pro device type missing");
  }

  const created = await command("xcrun", [
    "simctl",
    "create",
    `Crazy Waymo Soak ${Date.now()}`,
    type.identifier,
    runtime.identifier,
  ]);

  ownedId = created;

  if (!/^[0-9A-F-]{36}$/iu.test(created) || preserved.has(created)) {
    throw new Error("Fresh simulator ownership validation failed");
  }

  report.ownedSimulator = created;
  report.runtime = { device: type.name, name: runtime.name, version: runtime.version };
  save();
  console.log("Created owned simulator; booting.");
  await command("xcrun", ["simctl", "boot", created]);
  await command("xcrun", ["simctl", "bootstatus", created, "-b"], 180_000);
  await command("open", ["-a", "Simulator", "--args", "-CurrentDeviceUDID", created]);

  const appiumPort = await port();
  const wdaPort = await port();

  endpoint = `http://127.0.0.1:${appiumPort}`;

  const child = launchAppium(appiumPort);

  appium = child;
  report.appiumPid = child.pid;
  await awaitAppium(child);
  console.log("Creating native Safari session; WDA may compile.");

  const { sessionId: opened } = z.object({ sessionId: z.string() }).parse(
    await http(
      "POST",
      "/session",
      {
        capabilities: {
          alwaysMatch: {
            "appium:automationName": "XCUITest",
            "appium:deviceName": type.name,
            "appium:nativeWebTap": true,
            "appium:newCommandTimeout": 1800,
            "appium:noReset": true,
            "appium:platformVersion": runtime.version,
            "appium:safariInitialUrl": "about:blank",
            "appium:showSafariConsoleLog": true,
            "appium:showSafariNetworkLog": true,
            "appium:showXcodeLog": false,
            "appium:shutdownOtherSimulators": false,
            "appium:udid": created,
            "appium:waitForIdleTimeout": 0,
            "appium:wdaLocalPort": wdaPort,
            browserName: "Safari",
            platformName: "iOS",
          },
          firstMatch: [{}],
        },
      },
      300_000,
    ),
  );

  if (opened === "") {
    throw new Error("Appium did not return owned session ID");
  }

  sessionId = opened;
  report.sessionId = opened;
  save();
  await call("POST", "/orientation", { orientation: "PORTRAIT" });
  await call("POST", "/url", { url });
  await until(
    'return window.__taxi?.game.isReady === true && getComputedStyle(document.querySelector("#loading")).display === "none" && document.querySelector("#banner-cta").getBoundingClientRect().width > 0;',
    150_000,
  );

  const env = await readBoth(
    'return {title:document.title,width:innerWidth,height:innerHeight,dpr:devicePixelRatio,coarse:matchMedia("(pointer:coarse)").matches,post:window.__post !== null,renderer:window.__renderer.getContext().getParameter(window.__renderer.getContext().RENDERER)};',
    z.object({ coarse: z.boolean(), dpr: z.number(), post: z.boolean(), title: z.string() }),
  );

  check(
    "Native Safari initializes the coarse DPR3 phone render path",
    env.value.title === "Crazy Waymo" && env.value.coarse && env.value.dpr === 3 && !env.value.post,
    env.raw,
  );
  await evaluate(POINTER_HOOKS);
  await activateStart();
  await evaluate(INSTRUMENTATION);
  await evaluate(WORLD_SETUP);
  await until("return window.__nativeSetup!==null;", 30_000);

  const world = await readBoth(
    "return window.__nativeSetup;",
    z.object({ installedRevision: z.number().optional(), revision: z.number().optional() }),
  );

  report.world = world.raw;

  const worldMatches =
    world.value.revision === expectedRevision && world.value.installedRevision === expectedRevision;

  check("Source and installed world match", worldMatches, world.raw);

  if (!worldMatches) {
    throw new Error("Native soak world mismatch");
  }

  report.initialResources = await read(RESOURCES, jsonSchema);

  for await (const phase of inOrder(PHASES)) {
    await soakPhase(phase);
  }

  const resumed = await nativePauseResume();

  check("Native resume restores rendering", resumed.resumed, resumed.evidence);
  report.finalResources = await read(RESOURCES, jsonSchema);

  const errors = await read(
    "return {errors:window.__coastSafari.errors,failedPrograms:(window.__renderer.info.programs??[]).filter(p=>p.diagnostics?.runnable===false).length,contextLost:window.__renderer.getContext().isContextLost()};",
    z.object({ contextLost: z.boolean(), errors: z.array(jsonSchema), failedPrograms: z.number() }),
  );

  check(
    "No observed runtime, shader or context-loss failures",
    errors.errors.length === 0 && errors.failedPrograms === 0 && !errors.contextLost,
    errors,
  );

  const logsValue = jsonSchema.parse(await call("POST", "/log", { type: "safariConsole" }));

  writeFileSync(path.join(out, "safari-console.json"), `${JSON.stringify(logsValue, null, 2)}\n`);

  const logs = z.array(z.object({ level: jsonSchema, message: z.string() })).parse(logsValue);
  const severe = logs.map(consoleEntryOf).filter(isSevere);

  check("No Safari console errors", severe.length === 0, severe.slice(0, 64));
} catch (error) {
  report.failure = String(error);
  console.error(String(error));

  if (sessionId !== null && sessionId !== "") {
    await recordFailureState();
  }
} finally {
  await cleanup();
  report.passed =
    report.failure === undefined &&
    report.deleteFailure === undefined &&
    report.preservationFailure === undefined &&
    report.sessionCleanup === undefined &&
    report.cases.length === 4 &&
    report.checks.every((c) => c.passed);
  save();

  if (!report.passed) {
    process.exitCode = 1;
  }

  console.log(
    JSON.stringify({
      checks: report.checks.length,
      ownedSimulatorDeleted: report.ownedSimulatorDeleted ?? null,
      passed: report.passed,
      report: path.join(out, "report.json"),
    }),
  );
}

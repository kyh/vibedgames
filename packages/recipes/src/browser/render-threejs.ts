import { existsSync, mkdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

import type { BrowserType, ConsoleMessage, Page } from "playwright-core";
import type { createServer, searchForWorkspaceRoot, ViteDevServer } from "vite";
import { z } from "zod";

import { RecipeError } from "../recipe.ts";
import { INDEX_HTML, mainTs } from "./harness.ts";

const HARNESS_DIR = ".i2t-render";

type Angle = readonly [azimuth: number, elevation: number];

const VIEWS: ReadonlyMap<string, Angle> = new Map([
  ["three-quarter", [35, 22]],
  ["front", [0, 12]],
  ["side", [90, 12]],
  ["back", [180, 12]],
  ["left", [270, 12]],
  ["top", [35, 65]],
  ["raking", [15, 3]],
]);

const AZIMUTH = /^az(?<deg>-?\d+(?:\.\d+)?)$/u;

const shot = z.string().startsWith("data:image/png;base64,");

const contactRecord = z.record(z.string(), z.json());

/** The camera angles of each named view, or of `az<degrees>` at 12° elevation. */
export const resolveViews = (names: readonly string[], elevation?: number) =>
  new Map(
    names.map((name) => {
      const az = AZIMUTH.exec(name)?.groups?.deg;
      const preset = VIEWS.get(name);

      if (az === undefined && preset === undefined) {
        throw new RecipeError(
          `unknown view '${name}'; choose from ${[...VIEWS.keys()].join(",")} or az<degrees>`,
        );
      }

      const [azimuth, pitch] = preset ?? [Number(az), 12];

      const angle: Angle = [azimuth, elevation ?? pitch];

      return [name, angle] as const;
    }),
  );

export interface RenderFactoryOptions {
  /** The folder served as the page root: the factory path and `/public` URLs resolve from it. */
  project: string;
  /** The factory module, relative to `project`. */
  factory: string;
  exportName: string;
  views: readonly string[];
  size: number;
  mapStripped: boolean;
  transparent: boolean;
  exportMeshes: boolean;
  elevation?: number;
  outDir: string;
  /** A folder `vite`, `playwright` and `three` resolve from: the project itself, or the image's install. */
  modules: string;
  keepHarness?: boolean;
  /** Extra Chromium flags, e.g. software WebGL on a machine with no GPU. */
  chromiumArgs?: readonly string[];
}

const hasChromium = (module: unknown): module is { chromium: BrowserType } =>
  typeof module === "object" && module !== null && "chromium" in module;

const hasDefaultChromium = (module: unknown): module is { default: { chromium: BrowserType } } =>
  typeof module === "object" &&
  module !== null &&
  "default" in module &&
  hasChromium(module.default);

const hasCreateServer = (
  module: unknown,
): module is {
  createServer: typeof createServer;
  searchForWorkspaceRoot: typeof searchForWorkspaceRoot;
} =>
  typeof module === "object" &&
  module !== null &&
  "createServer" in module &&
  typeof module.createServer === "function" &&
  "searchForWorkspaceRoot" in module &&
  typeof module.searchForWorkspaceRoot === "function";

const resolveIn = (modules: string, name: string) => {
  try {
    return createRequire(path.join(path.resolve(modules), "package.json")).resolve(name);
  } catch {
    throw new RecipeError(`${name} is not installed under ${modules}.`);
  }
};

/** Playwright's Chromium, as installed under `modules`. */
export const loadChromium = async (modules: string) => {
  const module: unknown = await import(pathToFileURL(resolveIn(modules, "playwright")).href);

  if (hasChromium(module)) {
    return module.chromium;
  }

  if (hasDefaultChromium(module)) {
    return module.default.chromium;
  }

  throw new RecipeError(`playwright under ${modules} has no chromium.`);
};

const loadVite = async (modules: string) => {
  const module: unknown = await import(pathToFileURL(resolveIn(modules, "vite")).href);

  if (!hasCreateServer(module)) {
    throw new RecipeError(`vite under ${modules} has no createServer.`);
  }

  return module;
};

const servable = (modules: string, workspaceRoot: string) => {
  const installed = path.join(path.resolve(modules), "node_modules");

  return [workspaceRoot, ...(existsSync(installed) ? [realpathSync(installed)] : [])];
};

const startVite = async (project: string, modules: string, harness: string) => {
  const vite = await loadVite(modules);
  const allow = servable(modules, vite.searchForWorkspaceRoot(project));

  const server: ViteDevServer = await vite.createServer({
    cacheDir: path.join(harness, ".vite"),
    clearScreen: false,
    configFile: false,
    logLevel: "error",
    root: project,
    server: { fs: { allow, strict: true }, hmr: false, host: "127.0.0.1", port: 0, watch: null },
  });

  await server.listen();

  const base = server.resolvedUrls?.local[0];

  if (base === undefined) {
    await server.close();
    throw new RecipeError("vite started but reported no local URL.");
  }

  return { server, url: new URL(`${HARNESS_DIR}/`, base).href };
};

const shootAll = async (page: Page, views: ReadonlyMap<string, Angle>) => {
  const shots: [string, string][] = [];

  for (const [name, [az, el]] of views) {
    // oxlint-disable-next-line no-await-in-loop -- one page renders one camera at a time
    const data = shot.parse(await page.evaluate(`window.__render.shoot(${az}, ${el})`));
    shots.push([name, data]);
  }

  return shots;
};

const writeJson = (file: string, value: z.core.util.JSONType) => {
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
};

const writeHarness = (harness: string, factory: string, options: RenderFactoryOptions) => {
  const relative = path.relative(harness, factory).split(path.sep).join("/");

  mkdirSync(harness, { recursive: true });
  writeFileSync(path.join(harness, "index.html"), INDEX_HTML);
  writeFileSync(
    path.join(harness, "main.ts"),
    mainTs({
      exportName: options.exportName,
      factoryImport: relative.startsWith(".") ? relative : `./${relative}`,
      mapStripped: options.mapStripped,
      size: options.size,
      transparent: options.transparent,
    }),
  );
};

const mount = async (page: Page, url: string, problems: string[]) => {
  page.on("pageerror", (error: Error) => {
    problems.push(error.message.split("\n")[0] ?? "");
  });
  page.on("console", (message: ConsoleMessage) => {
    if (message.type() === "error") {
      problems.push(`console: ${message.text()}`);
    }
  });

  await page.goto(url, { waitUntil: "load" });

  try {
    await page.waitForFunction("Boolean(window.__render)", null, { timeout: 45_000 });
  } catch {
    throw new RecipeError(
      `the factory never finished mounting: ${problems.join("; ") || "no page error was reported"}`,
    );
  }
};

const capture = async (
  chromium: BrowserType,
  url: string,
  views: ReadonlyMap<string, Angle>,
  options: RenderFactoryOptions,
) => {
  const outDir = path.resolve(options.outDir);
  const suffix = options.mapStripped ? "-stripped" : "";
  const problems: string[] = [];
  const browser = await chromium.launch({ args: [...(options.chromiumArgs ?? [])] });

  try {
    const page = await browser.newPage({ viewport: { height: options.size, width: options.size } });

    await mount(page, url, problems);

    for (const [name, data] of await shootAll(page, views)) {
      writeFileSync(
        path.join(outDir, `${name}${suffix}.png`),
        Buffer.from(data.slice(data.indexOf(",") + 1), "base64"),
      );
    }

    const contact = contactRecord.parse(await page.evaluate("window.__render.contact"));

    writeJson(path.join(outDir, `contact${suffix}.json`), { ...contact, problems });
    writeJson(
      path.join(outDir, `parts${suffix}.json`),
      z.json().parse(await page.evaluate("window.__render.parts")),
    );

    if (options.exportMeshes) {
      const meshes = z.json().parse(await page.evaluate("window.__render.exportMeshes()"));
      writeFileSync(path.join(outDir, "meshes.json"), JSON.stringify({ meshes }));
    }

    return { contact, problems, views: [...views.keys()] };
  } finally {
    await browser.close();
  }
};

/**
 * Mounts a generated three.js factory in a throwaway Vite page, frames it by its own bounds and
 * shoots fixed camera angles in Chromium. Writes `<view>.png`, `contact.json` (counts, sockets,
 * pivots, bounds, page errors) and `parts.json` (the runtime part manifest), `-stripped` suffixed
 * for a map-stripped run, plus `meshes.json` when asked.
 */
export const renderFactory = async (options: RenderFactoryOptions) => {
  const project = path.resolve(options.project);
  const views = resolveViews(options.views, options.elevation);
  const harness = path.join(project, HARNESS_DIR);

  mkdirSync(path.resolve(options.outDir), { recursive: true });

  try {
    writeHarness(harness, path.resolve(project, options.factory), options);

    const chromium = await loadChromium(options.modules);
    const { server, url } = await startVite(project, options.modules, harness);

    try {
      return await capture(chromium, url, views, options);
    } finally {
      await server.close();
    }
  } finally {
    if (options.keepHarness !== true) {
      rmSync(harness, { force: true, recursive: true });
    }
  }
};

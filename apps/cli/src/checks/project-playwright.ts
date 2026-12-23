import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

import type { BrowserType } from "playwright-core";
import { z } from "zod";

import { vgRenderModules } from "../env.ts";

const hasChromium = (module: unknown): module is { chromium: BrowserType } =>
  typeof module === "object" && module !== null && "chromium" in module;

const chromiumFrom = async (dir: string) => {
  try {
    const resolved = createRequire(path.join(dir, "package.json")).resolve("playwright");
    const module: unknown = await import(pathToFileURL(resolved).href);

    if (hasChromium(module)) {
      return module.chromium;
    }

    const commonJs = z.object({ default: z.unknown() }).safeParse(module).data?.default;

    return hasChromium(commonJs) ? commonJs.chromium : null;
  } catch {
    return null;
  }
};

/**
 * Playwright's Chromium from the project in the working directory, else from
 * `VG_RENDER_MODULES` (set where Vibedgames runs checks). The CLI ships as one
 * bundle without it, so a check uses a copy installed beside it.
 */
export const loadProjectChromium = async () => {
  const fallback = vgRenderModules();

  return (
    (await chromiumFrom(process.cwd())) ??
    (fallback === undefined ? null : await chromiumFrom(fallback))
  );
};

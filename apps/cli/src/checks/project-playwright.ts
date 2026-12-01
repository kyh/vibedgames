import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

import type { BrowserType } from "playwright-core";

const hasChromium = (module: unknown): module is { chromium: BrowserType } =>
  typeof module === "object" && module !== null && "chromium" in module;

/**
 * Playwright's Chromium from the project in the working directory. The CLI
 * ships as one bundle without it, so a check uses the copy the game installed.
 */
export const loadProjectChromium = async () => {
  try {
    const resolved = createRequire(path.join(process.cwd(), "package.json")).resolve("playwright");
    const module: unknown = await import(pathToFileURL(resolved).href);

    return hasChromium(module) ? module.chromium : null;
  } catch {
    return null;
  }
};

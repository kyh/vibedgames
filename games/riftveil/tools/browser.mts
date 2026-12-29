import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import type { Browser } from "playwright-core";
import type { RiftDiagnostics } from "../src/main.ts";

declare global {
  interface Window {
    __GAME_DIAGNOSTICS__: RiftDiagnostics;
  }
}

export const baseURL = process.env.TEST_URL ?? "http://localhost:5198/";

export const run = async (exercise: (browser: Browser) => Promise<void>) => {
  const browser = await chromium.launch({
    executablePath: "/usr/bin/chromium",
    args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--disable-dev-shm-usage"],
  });

  const errors: string[] = [];
  browser.on("context", (context) => {
    context.on("weberror", (event) => {
      errors.push(event.error().message);
      console.error(event.error().message);
    });
  });

  try {
    await exercise(browser);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
};

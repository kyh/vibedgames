import { existsSync } from "node:fs";
import path from "node:path";

const ENV_FILE = path.join(import.meta.dirname, "../.env");

const text = (value: string | undefined) => {
  const trimmed = value?.trim();

  return trimmed === "" ? undefined : trimmed;
};

/** The app a script drives: SMOKE_URL, else the local dev Worker. */
export const appUrl = () =>
  (text(process.env.SMOKE_URL) ?? "http://localhost:5173").replace(/\/$/u, "");

/** A Chromium for `pnpm e2e` other than the one playwright-core installed, such as a system one. */
export const e2eChromium = () => text(process.env.E2E_CHROMIUM);

/** A Chromium for `node scripts/visual-benchmark.ts` other than playwright-core's. */
export const benchmarkChromium = () => text(process.env.CHROMIUM_PATH);

/** The secret the dev Worker signs with, from the root `.env` unless already set, or blank when unset. */
export const betterAuthSecret = () => {
  if (existsSync(ENV_FILE)) {
    process.loadEnvFile(ENV_FILE);
  }

  return process.env.BETTER_AUTH_SECRET ?? "";
};

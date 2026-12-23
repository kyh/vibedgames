import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { parseEnv } from "node:util";

const DOTENV = path.resolve(import.meta.dirname, "../.env");

const text = (value: string | undefined) => {
  const trimmed = value?.trim();

  return trimmed === "" ? undefined : trimmed;
};

/** The web app a script drives: `SMOKE_URL`, else the dev Worker's default address. */
export const webAppUrl = () =>
  (text(process.env.SMOKE_URL) ?? "http://localhost:5173").replace(/\/$/u, "");

/** The Chromium `pnpm eval:visual` renders with instead of Playwright's own. */
export const chromiumPath = () => text(process.env.CHROMIUM_PATH);

/** The Chromium `pnpm prove` drives instead of Playwright's own. */
export const proveChromium = () => text(process.env.PROVE_CHROMIUM);

/** The port `pnpm prove` starts a game on instead of any free one. */
export const proveGamePort = () => {
  const port = text(process.env.PROVE_GAME_PORT);

  return port === undefined ? undefined : Number(port);
};

/** This process's whole environment, for a child it starts. */
export const inheritedEnv = () => process.env;

/** Whether the dev Worker sends mail through Resend, from the shell's key or `.env`'s, rather than logging it. */
export const sendsRealEmail = () => {
  const fromFile = existsSync(DOTENV) ? parseEnv(readFileSync(DOTENV, "utf-8")) : {};

  return text(process.env.RESEND_API_KEY ?? fromFile.RESEND_API_KEY) !== undefined;
};

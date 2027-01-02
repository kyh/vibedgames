import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";

import { chromium } from "playwright-core";
import type { Browser } from "playwright-core";

import { signIn } from "../app-session.ts";
import { appUrl, e2eChromium } from "../env.ts";
import { FLOWS } from "./flows.ts";
import type { Flow, FlowName } from "./flows.ts";

const EVIDENCE_DIR = path.resolve(import.meta.dirname, "../../.evidence");

const BASE_URL = appUrl();

const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost"]);

const USAGE = `node scripts/e2e/run.ts --list          the feature map: every flow, its route and its files
node scripts/e2e/run.ts <flow> [flow...]  drive those flows in Chromium
node scripts/e2e/run.ts --all            drive every flow

Evidence lands in .evidence/<flow>/: before.png, after.png, a11y.txt, result.json.
Needs the dev server (pnpm dev:web) on a bootstrapped local D1 (node scripts/bootstrap.ts --yes).`;

const isFlowName = (name: string): name is FlowName => Object.hasOwn(FLOWS, name);

const printMap = () => {
  const rows = Object.entries(FLOWS).map(([name, flow]) =>
    [
      `${name} — ${flow.summary}`,
      `  route: ${flow.route}`,
      ...flow.files.map((file) => `  file:  ${file}`),
    ].join("\n"),
  );

  process.stdout.write(`${rows.join("\n\n")}\n`);
};

const VIEWPORT = { height: 900, width: 1280 };

const launch = async () => {
  try {
    return await chromium.launch({ executablePath: e2eChromium() });
  } catch (error) {
    const reason = error instanceof Error ? error.message.split("\n")[0] : String(error);

    throw new Error(
      `could not launch Chromium (${reason}). ` +
        "Run `pnpm exec playwright-core install chromium-headless-shell`, " +
        "or point E2E_CHROMIUM at a Chromium binary.",
      { cause: error },
    );
  }
};

const cookiesFor = (cookie: string) => {
  const { hostname } = new URL(BASE_URL);

  return cookie.split("; ").map((pair) => {
    const [name = "", ...rest] = pair.split("=");

    return { domain: hostname, name, path: "/", value: rest.join("=") };
  });
};

interface Result {
  readonly consoleErrors: readonly string[];
  readonly durationMs: number;
  readonly error: string | null;
  readonly flow: FlowName;
  readonly passed: boolean;
  readonly seen: readonly string[];
  readonly url: string;
}

const rateLimitAddressOfFlow = (index: number) => `198.51.100.${(index % 254) + 1}`;

const runOne = async (
  browser: Browser,
  name: FlowName,
  flow: Flow,
  cookie: string,
  clientIp: string,
) => {
  const dir = path.join(EVIDENCE_DIR, name);
  const consoleErrors: string[] = [];
  const startedAt = performance.now();

  await rm(dir, { force: true, recursive: true });
  await mkdir(dir, { recursive: true });

  const context = await browser.newContext({ viewport: VIEWPORT });

  // WARNING: only local sign-in requests may get this header; Cloudflare answers 403 to it, live game covers included.
  await context.route(`${new URL(BASE_URL).origin}/api/auth/**`, async (route) => {
    await route.continue({
      headers: { ...route.request().headers(), "cf-connecting-ip": clientIp },
    });
  });

  if (!flow.signsInItself) {
    await context.addCookies(cookiesFor(cookie));
  }

  const page = await context.newPage();

  page.on("console", (message) => {
    if (message.type() === "error") {
      consoleErrors.push(message.text());
    }
  });
  page.on("pageerror", (error) => consoleErrors.push(error.message));

  const settle = async () => {
    try {
      await page.goto(`${BASE_URL}${flow.route}`, { waitUntil: "networkidle" });
      await page.screenshot({ caret: "initial", path: path.join(dir, "before.png") });

      const seen = await flow.run({ baseUrl: BASE_URL, page, stamp: Date.now().toString(36) });

      return { error: null, seen };
    } catch (error) {
      return { error: error instanceof Error ? error.message : String(error), seen: [] };
    }
  };

  const outcome = await settle();

  await page.screenshot({ caret: "initial", fullPage: true, path: path.join(dir, "after.png") });
  await writeFile(path.join(dir, "a11y.txt"), await page.locator("body").ariaSnapshot());

  const result = {
    consoleErrors,
    durationMs: Math.round(performance.now() - startedAt),
    error: outcome.error,
    flow: name,
    passed: outcome.error === null,
    seen: outcome.seen,
    url: page.url(),
  } satisfies Result;

  await writeFile(path.join(dir, "result.json"), `${JSON.stringify(result, null, 2)}\n`);
  await context.close();

  return result;
};

const runAll = async (
  browser: Browser,
  names: readonly FlowName[],
  cookie: string,
  done: readonly Result[] = [],
) => {
  const [name, ...rest] = names;

  if (name === undefined) {
    return done;
  }

  const result = await runOne(
    browser,
    name,
    FLOWS[name],
    cookie,
    rateLimitAddressOfFlow(done.length),
  );

  const mark = result.passed ? "✓" : "✗";

  process.stdout.write(`${mark} ${name} (${result.durationMs} ms) → .evidence/${name}/\n`);

  if (!result.passed) {
    process.stdout.write(`  ${String(result.error)}\n`);
  }

  if (result.consoleErrors.length > 0) {
    process.stdout.write(`  console errors: ${result.consoleErrors.length} (see result.json)\n`);
  }

  return await runAll(browser, rest, cookie, [...done, result]);
};

const main = async () => {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { all: { type: "boolean" }, help: { type: "boolean" }, list: { type: "boolean" } },
  });

  if (values.list === true) {
    printMap();

    return 0;
  }

  const names = values.all === true ? Object.keys(FLOWS) : positionals;
  const unknown = names.filter((name) => !isFlowName(name));

  if (values.help === true || names.length === 0 || unknown.length > 0) {
    const problem = unknown.length > 0 ? `unknown flow: ${unknown.join(", ")}\n\n` : "";

    process.stderr.write(`${problem}${USAGE}\n`);

    return values.help === true ? 0 : 2;
  }

  if (!LOCAL_HOSTS.has(new URL(BASE_URL).hostname)) {
    process.stderr.write(
      `${BASE_URL} is not this machine: flows write to the app they drive, so e2e drives only a local one\n`,
    );

    return 2;
  }

  const browser = await launch();

  try {
    const cookie = await signIn(BASE_URL);
    const results = await runAll(browser, names.filter(isFlowName), cookie);

    return results.every((result) => result.passed) ? 0 : 1;
  } finally {
    await browser.close();
  }
};

process.exitCode = await main();

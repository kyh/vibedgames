import { randomBytes, randomInt } from "node:crypto";
import { once } from "node:events";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import path from "node:path";
import { parseArgs } from "node:util";

import { runInOrder } from "@repo/contract/run-in-order";
import { startVite } from "@repo/smoke";
import type { Browser, Page } from "playwright-core";
import { z } from "zod";

import { apiClient, cookiesOf, signInWithCode } from "../app-session.ts";
import { proveGamePort, webAppUrl } from "../env.ts";
import { confineTo, launchBrowser, loopbackOrigin } from "./browser.ts";
import { createCleanup, deleteAccount, runOnLocalD1 } from "./cleanup.ts";
import type { Defer } from "./cleanup.ts";
import { FLOWS } from "./flows.ts";
import type { Flow, FlowName } from "./flows.ts";

const ROOT = path.resolve(import.meta.dirname, "../..");

const EVIDENCE_DIR = path.join(ROOT, ".evidence");

const USAGE = `pnpm prove --list            the feature map: every flow, its route and its files
pnpm prove <flow> [flow...]  drive those flows
pnpm prove --all             drive every flow

Evidence lands in .evidence/<flow>/: before.png, after.png, a11y.txt, result.json.
Web flows need pnpm dev:web on a pushed local D1 (pnpm bootstrap), at SMOKE_URL or
http://localhost:5173. A game flow starts its own dev server, on PROVE_GAME_PORT or a free port.
Chromium is Playwright's own, or the one at PROVE_CHROMIUM.`;

const isFlowName = (name: string): name is FlowName => Object.hasOwn(FLOWS, name);

const printMap = () => {
  const rows = Object.entries(FLOWS).map(([name, flow]) =>
    [
      `${name}: ${flow.summary}`,
      `  on:    ${flow.surface}`,
      `  route: ${flow.route}`,
      ...flow.files.map((file) => `  file:  ${file}`),
    ].join("\n"),
  );

  process.stdout.write(`${rows.join("\n\n")}\n`);
};

const freePort = async () => {
  const server = createServer().listen(0, "localhost");

  await once(server, "listening");

  const { port } = z.object({ port: z.number() }).parse(server.address());

  server.close();
  await once(server, "close");

  return port;
};

const startGame = async (game: string, defer: Defer) => {
  const port = proveGamePort() ?? (await freePort());

  const vite = await startVite({
    args: ["--host", "localhost"],
    gameDir: path.join(ROOT, "games", game),
    port,
    timeoutMs: 60_000,
  });

  defer(`stop the ${game} dev server`, async () => {
    if (vite.exitCode !== null || vite.signalCode !== null) {
      return;
    }

    const exited = once(vite, "exit");

    vite.kill();
    await exited;
  });

  return `http://localhost:${port}`;
};

const reachWebApp = async () => {
  const origin = loopbackOrigin(webAppUrl());

  try {
    await fetch(`${origin}/api/health`, { signal: AbortSignal.timeout(30_000) });
  } catch (error) {
    throw new Error(`nothing answers at ${origin}: start pnpm dev:web, or set SMOKE_URL`, {
      cause: error,
    });
  }

  return origin;
};

const signUp = async (
  baseUrl: string,
  stamp: string,
  headers: Readonly<Record<string, string>>,
  defer: Defer,
) => {
  const email = `prove-${stamp}@vibedgames.test`;

  defer(`delete ${email}`, async () => {
    await deleteAccount(email);
  });

  const response = await signInWithCode(baseUrl, email, { ...headers, origin: baseUrl });
  const cookie = cookiesOf(response);

  if (!response.ok || cookie === "") {
    throw new Error(`signing up ${email} answered HTTP ${response.status}`);
  }

  return {
    api: apiClient(baseUrl, () => ({ ...headers, cookie, origin: baseUrl })),
    cookie,
    email,
  };
};

const cookiesFor = (baseUrl: string, cookie: string) =>
  cookie.split("; ").map((pair) => {
    const [name = "", ...rest] = pair.split("=");

    return { name, url: baseUrl, value: rest.join("=") };
  });

interface Evidence {
  readonly blocked: readonly string[];
  readonly consoleErrors: readonly string[];
  readonly problems: readonly string[];
  readonly seen: readonly string[];
  readonly url: string | null;
}

const capture = async (page: Page, dir: string) => {
  await page.screenshot({ animations: "disabled", path: path.join(dir, "after.png") });
  await writeFile(path.join(dir, "a11y.txt"), await page.locator("body").ariaSnapshot());
};

const drive = async (
  browser: Browser,
  flow: Flow,
  { defer, dir }: { readonly defer: Defer; readonly dir: string },
) => {
  const stamp = randomBytes(5).toString("hex");
  const baseUrl = flow.surface === "game" ? await startGame(flow.game, defer) : await reachWebApp();
  const clientIp = `198.18.${randomInt(256)}.${randomInt(1, 255)}`;

  const headers: Record<string, string> =
    flow.surface === "game" ? {} : { "cf-connecting-ip": clientIp };

  if (flow.surface !== "game") {
    defer("delete the run's rate-limit rows", async () => {
      await runOnLocalD1([
        { params: [`${clientIp}|`], sql: "DELETE FROM rate_limit WHERE instr(key, ?) = 1" },
      ]);
    });
  }

  const context = await browser.newContext({
    extraHTTPHeaders: headers,
    serviceWorkers: "block",
    viewport: { height: 800, width: 1280 },
  });

  defer("close the page", async () => {
    await context.close();
  });

  const blocked = await confineTo(context, baseUrl);
  const consoleErrors: string[] = [];
  const page = await context.newPage();

  page.setDefaultTimeout(30_000);
  page.on("console", (message) => {
    const { url } = message.location();

    if (message.type() === "error" && (!URL.canParse(url) || new URL(url).origin === baseUrl)) {
      consoleErrors.push(message.text());
    }
  });
  page.on("pageerror", (error) => consoleErrors.push(error.message));

  const act = async () => {
    const run = { baseUrl, defer, page, stamp };

    if (flow.surface !== "web signed in") {
      await page.goto(`${baseUrl}${flow.route}`);
      await page.screenshot({ animations: "disabled", path: path.join(dir, "before.png") });

      return await flow.run(run);
    }

    const { cookie, ...account } = await signUp(baseUrl, stamp, headers, defer);

    await context.addCookies(cookiesFor(baseUrl, cookie));
    await page.goto(`${baseUrl}${flow.route.replace(/\?.*$/u, "")}`);
    await page.screenshot({ animations: "disabled", path: path.join(dir, "before.png") });

    return await flow.run({ ...run, ...account });
  };

  const problems: string[] = [];
  const seen: string[] = [];

  try {
    seen.push(...(await act()));
  } catch (error) {
    problems.push(error instanceof Error ? error.message : String(error));
  }

  try {
    await capture(page, dir);
  } catch (error) {
    problems.push(
      `could not capture the page: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  return { blocked: [...blocked], consoleErrors, problems, seen, url: page.url() };
};

const proveOne = async (browser: Browser, name: FlowName) => {
  const dir = path.join(EVIDENCE_DIR, name);
  const startedAt = performance.now();
  const cleanup = createCleanup();
  await rm(dir, { force: true, recursive: true });
  await mkdir(dir, { recursive: true });

  const attempt: () => Promise<Evidence> = async () => {
    try {
      return await drive(browser, FLOWS[name], { defer: cleanup.defer, dir });
    } catch (error) {
      const problem = error instanceof Error ? error.message : String(error);

      return { blocked: [], consoleErrors: [], problems: [problem], seen: [], url: null };
    }
  };

  const evidence = await attempt();
  const problems = [...evidence.problems, ...(await cleanup.run())];

  const result = {
    ...evidence,
    durationMs: Math.round(performance.now() - startedAt),
    flow: name,
    passed: problems.length === 0,
    problems,
    surface: FLOWS[name].surface,
  };

  await writeFile(path.join(dir, "result.json"), `${JSON.stringify(result, null, 2)}\n`);

  return result;
};

const proveAll = async (names: readonly FlowName[]) => {
  const browser = await launchBrowser();
  let stopped = false;

  const stop = () => {
    stopped = true;
    void browser.close();
  };

  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);

  try {
    const passed = await runInOrder(names, async (name) => {
      if (stopped) {
        return false;
      }

      const result = await proveOne(browser, name);

      process.stdout.write(
        `${result.passed ? "PASS" : "FAIL"} ${name} (${result.durationMs} ms), .evidence/${name}/\n`,
      );

      for (const line of [
        ...result.problems,
        ...result.consoleErrors.map((e) => `console: ${e}`),
      ]) {
        process.stdout.write(`  ${line}\n`);
      }

      return result.passed;
    });

    return passed.every(Boolean);
  } finally {
    await browser.close();
  }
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

  const flows = names.filter(isFlowName);

  if (flows.some((name) => FLOWS[name].surface !== "game")) {
    await reachWebApp();
  }

  return (await proveAll(flows)) ? 0 : 1;
};

try {
  process.exitCode = await main();
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}

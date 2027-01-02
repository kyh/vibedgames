import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs, styleText } from "node:util";

import { CASES } from "./cases.ts";
import type { EvalCase } from "./cases.ts";
import { HOSTS } from "./hosts.ts";
import type { HostName, HostRun, Mode } from "./hosts.ts";
import { startMockMcp } from "./mock-mcp.ts";
import { createWorkspace, ensureCli } from "./workspace.ts";

const USAGE = `Usage: node packages/evals/src/run.ts [options]

Runs each eval case through your local Claude Code and Codex, on your own
logins, against a mock Vibedgames MCP server: listings and skills come from
--upstream, generation and deploys are recorded and never billed.

  --host <claude|codex>   repeatable; default both
  --case <id>             repeatable; default every case without the long tag
  --mode <shell|mcp>      repeatable; default each case's modes
  --all                   include long cases (a whole game per run)
  --runs <n>              runs per case (default 1)
  --budget <usd>          Claude spend cap per run (default 1)
  --timeout <minutes>     per run (default 10)
  --upstream <url>        real /mcp to list tools and skills from
                          (default http://localhost:5173/mcp, i.e. pnpm dev:web)
`;

const { values } = parseArgs({
  options: {
    all: { default: false, type: "boolean" },
    budget: { default: "1", type: "string" },
    case: { multiple: true, type: "string" },
    help: { default: false, type: "boolean" },
    host: { multiple: true, type: "string" },
    mode: { multiple: true, type: "string" },
    runs: { default: "1", type: "string" },
    timeout: { default: "10", type: "string" },
    upstream: { default: "http://localhost:5173/mcp", type: "string" },
  },
});

if (values.help) {
  console.log(USAGE);
  process.exit(0);
}

const isHost = (value: string): value is HostName => Object.hasOwn(HOSTS, value);
const isMode = (value: string): value is Mode => value === "mcp" || value === "shell";

const hosts = (values.host ?? ["claude", "codex"]).filter(isHost);
const modes = new Set((values.mode ?? ["mcp", "shell"]).filter(isMode));

const selected = CASES.filter((evalCase) =>
  values.case === undefined
    ? values.all || !evalCase.tags.includes("long")
    : values.case.includes(evalCase.id),
);

if (hosts.length === 0 || selected.length === 0) {
  console.error(USAGE);
  process.exit(2);
}

interface Result {
  case: string;
  failures: string[];
  host: HostName;
  mode: Mode;
  project: string;
  run: HostRun;
}

const runOne = async (evalCase: EvalCase, host: HostName, mode: Mode) => {
  const mock = await startMockMcp(values.upstream);
  const workspace = createWorkspace(`${evalCase.id}-${host}-${mode}`, mock.base);

  try {
    if (mode === "shell") {
      workspace.installSkills();
    }

    evalCase.scaffold?.(workspace.project);

    const run = await HOSTS[host]({
      budgetUsd: Number(values.budget),
      mcpUrl: mock.url,
      mode,
      prompt: evalCase.prompt,
      timeoutMs: Number(values.timeout) * 60_000,
      workspace,
    });

    const trace = {
      finalText: run.finalText,
      mcp: mock.calls,
      project: workspace.project,
      vg: workspace.vgCalls(),
    };

    const failures = evalCase.checks
      .map((check) => check(trace))
      .filter((failure) => failure !== null);

    if (run.exitCode !== 0) {
      failures.push(`${host} exited ${run.exitCode}`);
    }

    return {
      case: evalCase.id,
      failures,
      host,
      mode,
      project: workspace.root,
      run,
    } satisfies Result;
  } finally {
    await mock.close();
  }
};

ensureCli();

const plan = selected.flatMap((evalCase) =>
  evalCase.modes
    .filter((mode) => modes.has(mode))
    .flatMap((mode) =>
      hosts
        .filter((host) => evalCase.hosts?.includes(host) ?? true)
        .flatMap((host) =>
          Array.from({ length: Number(values.runs) }, () => ({ evalCase, host, mode })),
        ),
    ),
);

const results: Result[] = [];

for (const [index, { evalCase, host, mode }] of plan.entries()) {
  const label = `[${index + 1}/${plan.length}] ${evalCase.id} · ${host} · ${mode}`;
  console.log(styleText("dim", `${label} …`));

  // oxlint-disable-next-line no-await-in-loop -- one agent at a time: runs share one login's rate limit
  const result = await runOne(evalCase, host, mode);
  results.push(result);

  const cost = result.run.costUsd === null ? "" : ` $${result.run.costUsd.toFixed(3)}`;
  const time = ` ${Math.round(result.run.durationMs / 1000)}s`;

  console.log(
    result.failures.length === 0
      ? styleText("green", `✔ ${label}${time}${cost}`)
      : styleText(
          "red",
          `✖ ${label}${time}${cost}\n    ${result.failures.join("\n    ")}\n    ${result.project}`,
        ),
  );
}

const passed = results.filter(({ failures }) => failures.length === 0).length;
const spent = results.reduce((sum, { run }) => sum + (run.costUsd ?? 0), 0);

const resultsDir = path.join(import.meta.dirname, "..", "results");

mkdirSync(resultsDir, { recursive: true });

const file = path.join(resultsDir, `${new Date().toISOString().replaceAll(":", "-")}.json`);

writeFileSync(file, `${JSON.stringify(results, null, 2)}\n`);

console.log(`\n${passed}/${results.length} passed · Claude spend $${spent.toFixed(2)} · ${file}`);

process.exit(passed === results.length ? 0 : 1);

import { spawn } from "node:child_process";
import { once } from "node:events";
import { text } from "node:stream/consumers";
import { styleText } from "node:util";
import { z } from "zod";

const MCPJAM = "@mcpjam/cli@6.5.0";

const PROTOCOL_VERSIONS = ["2026-07-28", "2025-11-25"];

const SUITES = ["protocol", "apps"];

const TIMEOUT_MS = 180_000;

const checkCase = z.object({
  error: z
    .union([z.string(), z.object({ message: z.string() }).transform(({ message }) => message)])
    .optional(),
  id: z.string(),
  status: z.string(),
});

const suiteReport = z.object({
  groups: z.array(z.object({ cases: z.array(checkCase), summary: z.string() })),
  incompleteReason: z.string().optional(),
  outcome: z.string(),
});

const runReport = z.object({
  outcome: z.string(),
  reports: z.record(z.string(), suiteReport),
  score: z.object({ score: z.number() }),
});

const parseReport = (stdout: string) => {
  try {
    return runReport.safeParse(JSON.parse(stdout));
  } catch {
    return runReport.safeParse(null);
  }
};

const runningGroups = new Set<number>();

const goneGroup = z.object({ code: z.literal("ESRCH") });

const killGroup = (pid: number) => {
  try {
    process.kill(-pid, "SIGKILL");
  } catch (error) {
    if (!goneGroup.safeParse(error).success) {
      throw error;
    }
  }
};

const stopGroups = () => {
  for (const pid of runningGroups) {
    killGroup(pid);
  }

  runningGroups.clear();
};

const interrupted = () => {
  stopGroups();
  process.exit(130);
};

const runMcpjam = async (args: readonly string[]) => {
  const child = spawn("pnpm", ["--silent", "dlx", MCPJAM, ...args], { detached: true });
  const { pid } = child;

  if (pid !== undefined) {
    runningGroups.add(pid);
  }

  const deadline = setTimeout(stopGroups, TIMEOUT_MS);

  const [stdout, stderr] = await Promise.all([
    text(child.stdout),
    text(child.stderr),
    once(child, "close"),
  ]).finally(() => {
    clearTimeout(deadline);

    if (pid !== undefined) {
      runningGroups.delete(pid);
    }
  });

  return { status: child.exitCode ?? child.signalCode, stderr, stdout };
};

const runConformance = async (url: string, accessToken: string, protocolVersion: string) => {
  const run = await runMcpjam([
    "--no-telemetry",
    "--quiet",
    "--format",
    "json",
    "conformance",
    "run",
    "--url",
    url,
    "--access-token",
    accessToken,
    "--protocol-version",
    protocolVersion,
    ...SUITES.flatMap((suite) => ["--suite", suite]),
  ]);

  const parsed = parseReport(run.stdout);

  if (!parsed.success) {
    console.error(run.stderr);
    console.error(run.stdout.slice(0, 2000));
    console.error(parsed.error.message);
    throw new Error(`MCPJam exited ${String(run.status)} on ${protocolVersion} without a report`);
  }

  return { protocolVersion, report: parsed.data };
};

const printReport = (report: z.infer<typeof runReport>) => {
  for (const [suite, { groups, incompleteReason, outcome }] of Object.entries(report.reports)) {
    const mark = outcome === "passed" ? styleText("green", "✓") : styleText("red", "✗");

    console.log(`        ${mark} ${suite}: ${groups.map(({ summary }) => summary).join("; ")}`);

    for (const { error, id } of groups
      .flatMap(({ cases }) => cases)
      .filter(({ status }) => status === "failed")) {
      console.log(`            ${styleText("red", id)}: ${error ?? ""}`);
    }

    if (incompleteReason !== undefined) {
      console.log(`            ${styleText("yellow", "incomplete")}: ${incompleteReason}`);
    }
  }
};

/**
 * Runs MCPJam's protocol and MCP Apps suites against `url` on each protocol era hosts speak, and
 * returns the eras whose run did not pass. Not its Tasks suite: only a generation makes a task,
 * and a generation spends real model credit that a local smoke has no key for.
 */
export const mcpConformance = async (url: string, accessToken: string) => {
  process.once("SIGINT", interrupted);
  process.once("SIGTERM", interrupted);

  const runs = await Promise.all(
    PROTOCOL_VERSIONS.map(
      async (protocolVersion) => await runConformance(url, accessToken, protocolVersion),
    ),
  ).finally(() => {
    stopGroups();
    process.off("SIGINT", interrupted);
    process.off("SIGTERM", interrupted);
  });

  for (const { protocolVersion, report } of runs) {
    console.log(
      `      ${MCPJAM} on ${protocolVersion}: ${report.outcome}, ${String(report.score.score)}/100`,
    );
    printReport(report);
  }

  return runs
    .filter(({ report }) => report.outcome !== "passed")
    .map(({ protocolVersion }) => protocolVersion);
};

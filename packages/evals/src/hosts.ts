import { spawn } from "node:child_process";
import { once } from "node:events";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { z } from "zod";

import { parseJson } from "./json.ts";
import type { Workspace } from "./workspace.ts";

/**
 * How the agent meets Vibedgames. `shell` is Claude Code or Codex in a project
 * after `vg init --skills`: skills on disk, a shell with `vg`, and the MCP server.
 * `mcp` is a chat host like ChatGPT or claude.ai: the MCP server and nothing
 * else, so skills come from the `skills` tool.
 */
export type Mode = "mcp" | "shell";

export type HostName = "claude" | "codex";

export interface HostRun {
  costUsd: number | null;
  durationMs: number;
  exitCode: number | null;
  finalText: string;
  tokens: number | null;
}

interface HostRequest {
  budgetUsd: number;
  mcpUrl: string;
  mode: Mode;
  prompt: string;
  timeoutMs: number;
  workspace: Workspace;
}

const exec = async (
  command: string,
  args: readonly string[],
  workspace: Workspace,
  timeoutMs: number,
) => {
  const child = spawn(command, args, {
    cwd: workspace.project,
    env: workspace.env,
    stdio: ["ignore", "pipe", "pipe"],
  });

  let stdout = "";
  let stderr = "";
  child.stdout.on("data", (chunk: Buffer) => {
    stdout += chunk.toString("utf-8");
  });
  child.stderr.on("data", (chunk: Buffer) => {
    stderr += chunk.toString("utf-8");
  });

  const timer = setTimeout(() => {
    child.kill("SIGTERM");
  }, timeoutMs);

  await once(child, "close");

  const { exitCode } = child;

  clearTimeout(timer);
  writeFileSync(path.join(workspace.root, "transcript.jsonl"), stdout);
  writeFileSync(path.join(workspace.root, "stderr.log"), stderr);

  return { exitCode, stdout };
};

const jsonLines = (text: string) =>
  text
    .split("\n")
    .filter((line) => line.startsWith("{"))
    .flatMap((line) => {
      try {
        return [parseJson(line)];
      } catch {
        return [];
      }
    });

const claudeResult = z
  .object({
    result: z.string().catch(""),
    total_cost_usd: z.number().nullable().catch(null),
    type: z.literal("result"),
  })
  .loose();

const codexUsage = z
  .object({
    usage: z
      .object({ input_tokens: z.number().catch(0), output_tokens: z.number().catch(0) })
      .loose(),
  })
  .loose();

const SHELL_TOOLS = "Bash,Read,Write,Edit,Glob,Grep,Skill,mcp__vibedgames";

const runClaude = async (request: HostRequest) => {
  const config = path.join(request.workspace.root, "mcp.json");
  writeFileSync(
    config,
    JSON.stringify({ mcpServers: { vibedgames: { type: "http", url: request.mcpUrl } } }),
  );

  const started = Date.now();

  const { exitCode, stdout } = await exec(
    "claude",
    [
      "-p",
      request.prompt,
      "--output-format",
      "stream-json",
      "--verbose",
      "--mcp-config",
      config,
      "--strict-mcp-config",
      "--setting-sources",
      "project",
      "--max-budget-usd",
      String(request.budgetUsd),
      ...(request.mode === "mcp"
        ? ["--tools", "", "--allowedTools", "mcp__vibedgames"]
        : ["--allowedTools", SHELL_TOOLS, "--permission-mode", "acceptEdits"]),
    ],
    request.workspace,
    request.timeoutMs,
  );

  const result = jsonLines(stdout)
    .map((line) => claudeResult.safeParse(line).data)
    .findLast((event) => event !== undefined);

  return {
    costUsd: result?.total_cost_usd ?? null,
    durationMs: Date.now() - started,
    exitCode,
    finalText: result?.result ?? "",
    tokens: null,
  } satisfies HostRun;
};

const usageTokens = (stdout: string) => {
  let total = 0;

  for (const line of jsonLines(stdout)) {
    const usage = codexUsage.safeParse(line).data?.usage;
    total += (usage?.input_tokens ?? 0) + (usage?.output_tokens ?? 0);
  }

  return total;
};

const runCodex = async (request: HostRequest) => {
  const lastMessage = path.join(request.workspace.root, "last-message.txt");
  writeFileSync(lastMessage, "");

  const started = Date.now();

  const { exitCode, stdout } = await exec(
    "codex",
    [
      "exec",
      "--json",
      "--ephemeral",
      "--ignore-user-config",
      "--skip-git-repo-check",
      "--sandbox",
      request.mode === "mcp" ? "read-only" : "workspace-write",
      "-c",
      `mcp_servers.vibedgames.url=${JSON.stringify(request.mcpUrl)}`,
      "-c",
      'mcp_servers.vibedgames.default_tools_approval_mode="approve"',
      "-c",
      'approval_policy="never"',
      "--output-last-message",
      lastMessage,
      request.prompt,
    ],
    request.workspace,
    request.timeoutMs,
  );

  return {
    costUsd: null,
    durationMs: Date.now() - started,
    exitCode,
    finalText: readFileSync(lastMessage, "utf-8"),
    tokens: usageTokens(stdout),
  } satisfies HostRun;
};

export const HOSTS = { claude: runClaude, codex: runCodex } as const satisfies Record<
  HostName,
  (request: HostRequest) => Promise<HostRun>
>;

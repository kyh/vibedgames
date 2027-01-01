const text = (value: string | undefined) => {
  const trimmed = value?.trim();

  return trimmed === "" ? undefined : trimmed;
};

/** This process's whole environment, for a child process that inherits it. */
export const inheritedEnv = () => process.env;

/** Path to the `claude` CLI. Override with CLAUDE_BIN for non-PATH installs. */
export const claudeBin = () => text(process.env.CLAUDE_BIN) ?? "claude";

/** Path to the `codex` CLI. Override with CODEX_BIN for non-PATH installs. */
export const codexBin = () => text(process.env.CODEX_BIN) ?? "codex";

/** Codex's folder, where it is not `~/.codex`. */
export const codexHome = () => text(process.env.CODEX_HOME);

/** The command that notifies the operator, in place of the system's notification. */
export const notifyCommand = () => text(process.env.ZERO_NOTIFY);

/** The base directory for caches, where it is not `~/.cache`. */
export const xdgCacheHome = () => text(process.env.XDG_CACHE_HOME);

/** Whether the operator already declared this machine a sandbox. */
export const inSandbox = () => process.env.IS_SANDBOX === "1";

/** The game folder an agent's `vgz` command is for. Zero sets it for every agent it starts. */
export const zeroHome = () => text(process.env.ZERO_HOME);

/** Which agent runs a `vgz` command: a thread's number, or 0 for the orchestrator. */
export const zeroThread = () => Number(text(process.env.ZERO_THREAD) ?? Number.NaN);

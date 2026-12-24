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

/** The command that notifies the operator, in place of the system's notification. */
export const notifyCommand = () => text(process.env.FACTORY_NOTIFY);

/** The base directory for saved settings, where it is not `~/.config`. */
export const xdgConfigHome = () => text(process.env.XDG_CONFIG_HOME);

/** Whether the operator already declared this machine a sandbox. */
export const inSandbox = () => process.env.IS_SANDBOX === "1";

const text = (value: string | undefined) => {
  const trimmed = value?.trim();

  return trimmed === "" ? undefined : trimmed;
};

/** A copy of this process's whole environment, for a child it starts. */
export const inheritedEnv = () => ({ ...process.env });

/** The `claude` CLI to run instead of the one on PATH. */
export const claudeBinOverride = () => text(process.env.CLAUDE_BIN);

/** The `codex` CLI to run instead of the one on PATH. */
export const codexBinOverride = () => text(process.env.CODEX_BIN);

/** The shell command that delivers operator notifications. */
export const notifyCommand = () => text(process.env.FACTORY_NOTIFY);

/** Whether the machine already says it is a sandbox. */
export const isSandbox = () => text(process.env.IS_SANDBOX) === "1";

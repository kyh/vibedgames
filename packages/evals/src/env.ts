const text = (value: string | undefined) => {
  const trimmed = value?.trim();

  return trimmed === "" ? undefined : trimmed;
};

/** This process's whole environment, for a child process that inherits it. */
export const inheritedEnv = () => process.env;

/** One of the variables `makeWorkspace` hands the `vg` shim, or undefined when unset or blank. */
export const shimVariable = (name: string) => text(process.env[name]);

/** Codex's own directory, where it is not `~/.codex`. */
export const codexHomeOverride = () => text(process.env.CODEX_HOME);

/** The directories a shell would look for a program in. */
export const searchPath = () => process.env.PATH ?? "";

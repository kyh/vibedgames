const text = (value: string | undefined) => {
  const trimmed = value?.trim();

  return trimmed === "" ? undefined : trimmed;
};

/** This process's whole environment, for a child it starts. */
export const inheritedEnv = () => process.env;

/** A variable the shim cannot run without, or undefined when unset or blank. */
export const shimVariable = (name: "VG_EVAL_CLI" | "VG_EVAL_LOG") => text(process.env[name]);

/** The maintainer's own Codex home, when moved. */
export const codexHomeOverride = () => text(process.env.CODEX_HOME);

/** `dir` searched ahead of the shell's own `PATH`. */
export const pathStartingWith = (dir: string) => `${dir}:${process.env.PATH ?? ""}`;

const text = (value: string | undefined) => {
  const trimmed = value?.trim();

  return trimmed === "" ? undefined : trimmed;
};

/** This process's whole environment, for a child it starts. */
export const inheritedEnv = () => process.env;

/** The folders the shell looks for programs in, as `PATH` lists them. */
export const searchPath = () => process.env.PATH ?? "";

/** The Blender to use instead of the installed one. */
export const blenderPath = () => text(process.env.BLENDER_PATH);

/** The agent-browser binary to use instead of the installed one. */
export const vgAgentBrowserBin = () => text(process.env.VG_AGENT_BROWSER_BIN);

/** A folder `vite`, `playwright` and `three` resolve from. */
export const vgRenderModules = () => text(process.env.VG_RENDER_MODULES);

/** The `vg` CLI's entry script. */
export const vgCli = () => text(process.env.VG_CLI);

/** The decision endpoint a playtest calls instead of production's. */
export const playtestDecideUrl = () => text(process.env.VG_PLAYTEST_DECIDE_URL);

const text = (value: string | undefined) => {
  const trimmed = value?.trim();

  return trimmed === "" ? undefined : trimmed;
};

/** This process's whole environment, for a child process that inherits it. */
export const inheritedEnv = () => process.env;

/** The directories a shell would look for a program in. */
export const searchPath = () => process.env.PATH ?? "";

/** Blender's program, where it is neither on PATH nor in its usual place. */
export const blenderPath = () => text(process.env.BLENDER_PATH);

/** An agent-browser to use instead of the one on PATH. */
export const agentBrowserOverride = () => text(process.env.VG_AGENT_BROWSER_BIN);

/** Where Playwright is installed when a game has none. */
export const renderModules = () => text(process.env.VG_RENDER_MODULES);

/** The `vg` build a hosted recipe runs. */
export const vgCli = () => text(process.env.VG_CLI);

/** The decision endpoint a playtest is pointed at instead of the cloud's. */
export const decideUrlOverride = () => text(process.env.VG_PLAYTEST_DECIDE_URL);

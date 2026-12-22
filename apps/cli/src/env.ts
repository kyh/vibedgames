const text = (value: string | undefined) => {
  const trimmed = value?.trim();

  return trimmed === "" ? undefined : trimmed;
};

/** This process's whole environment, for a child process that inherits it. */
export const inheritedEnv = () => process.env;

/**
 * Turns colour off when stdout is a pipe, unless FORCE_COLOR is set. citty reads the variable when
 * it is imported, so this runs first.
 */
export const plainOutputInPipes = () => {
  if (!process.stdout.isTTY && process.env.FORCE_COLOR === undefined) {
    process.env.NO_COLOR = "1";
  }
};

/** Whether this runs in CI, where nothing updates itself. */
export const inCi = () => text(process.env.CI) !== undefined;

/** The API to call instead of the saved login's. */
export const apiUrl = () => text(process.env.VG_API_URL);

// WARNING: a blank VG_TOKEN stays blank, which signs the command out; as unset it would send the saved login to whatever VG_API_URL names.
/** A credential that stands in for the saved login. */
export const apiToken = () => process.env.VG_TOKEN?.trim();

/** Whether every command prints JSON without being asked. */
export const wantsJson = () => process.env.VG_JSON_OUTPUT === "1";

/** The person's config directory, where XDG names one. */
export const xdgConfigHome = () => text(process.env.XDG_CONFIG_HOME);

/** Codex's own directory, where it is not `~/.codex`. */
export const codexHomeOverride = () => text(process.env.CODEX_HOME);

/** The npm registry to ask for the latest version. */
export const registryUrl = () => text(process.env.VG_REGISTRY_URL) ?? "https://registry.npmjs.org";

/** The home directory as a shell knows it. */
export const shellHome = () => text(process.env.HOME) ?? text(process.env.USERPROFILE);

/** Which Python runs the bundled scripts: `bundled`, `uv`, or whichever is there. */
export const pythonChoice = () => text(process.env.VG_PYTHON);

/** An agent-browser to use instead of the global install. */
export const agentBrowserOverride = () => text(process.env.VG_AGENT_BROWSER_BIN);

/** The browser session the caller already chose. */
export const agentBrowserSession = () => text(process.env.AGENT_BROWSER_SESSION);

/** The decision endpoint a hosted playtest is handed. */
export const hostedDecideUrl = () => text(process.env.VG_PLAYTEST_DECIDE_URL);

/** Where Playwright is installed when the project has none. */
export const renderModules = () => text(process.env.VG_RENDER_MODULES);

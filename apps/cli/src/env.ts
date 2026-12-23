const text = (value: string | undefined) => {
  const trimmed = value?.trim();

  return trimmed === "" ? undefined : trimmed;
};

/** The variables a command takes as an argument, so a test passes its own; blank counts as unset. */
export type CommandEnv = Readonly<{
  ANDROID_HOME?: string | undefined;
  ANDROID_SDK_ROOT?: string | undefined;
  CLAUDE_CONFIG_DIR?: string | undefined;
  JAVA_HOME?: string | undefined;
  VG_SKILLS_SOURCE?: string | undefined;
  XDG_CONFIG_HOME?: string | undefined;
  npm_config_user_agent?: string | undefined;
}>;

/** This process's variables, as a command reads them. */
export const commandEnv = () =>
  ({
    ANDROID_HOME: text(process.env.ANDROID_HOME),
    ANDROID_SDK_ROOT: text(process.env.ANDROID_SDK_ROOT),
    CLAUDE_CONFIG_DIR: text(process.env.CLAUDE_CONFIG_DIR),
    JAVA_HOME: text(process.env.JAVA_HOME),
    VG_SKILLS_SOURCE: text(process.env.VG_SKILLS_SOURCE),
    XDG_CONFIG_HOME: text(process.env.XDG_CONFIG_HOME),
    npm_config_user_agent: text(process.env.npm_config_user_agent),
  }) satisfies CommandEnv;

/** The variables that stand in for a saved `vg config` setting. */
export type SettingVariable = "VG_CODEX_BIN" | "VG_GENERATE_PROVIDER" | "VG_NO_AUTO_UPDATE";

/** A setting's variable, or undefined when unset or blank. */
export const settingVariable = (name: SettingVariable) => text(process.env[name]);

/** This process's whole environment, for a child it starts. */
export const inheritedEnv = () => process.env;

/**
 * The API key in `VG_TOKEN`. Blank is not unset here: a blank one signs a run out of the saved
 * login, which `pnpm eval` counts on.
 */
export const vgToken = () => process.env.VG_TOKEN?.trim();

/** The API to call instead of the saved login's. */
export const vgApiUrl = () => text(process.env.VG_API_URL);

/** Where the vg config dir sits instead of `~/.config`. */
export const xdgConfigHome = () => text(process.env.XDG_CONFIG_HOME);

/** The npm registry an update asks instead of the public one. */
export const vgRegistryUrl = () => text(process.env.VG_REGISTRY_URL);

/** Whether every command answers in JSON without the flag. */
export const wantsJsonOutput = () => text(process.env.VG_JSON_OUTPUT) === "1";

/** `uv` or `bundled`: the Python that runs the CLI's scripts, when forced. */
export const vgPython = () => text(process.env.VG_PYTHON);

/** A folder Playwright resolves from, set where Vibedgames runs checks. */
export const vgRenderModules = () => text(process.env.VG_RENDER_MODULES);

/** The agent-browser binary to run instead of the installed one. */
export const vgAgentBrowserBin = () => text(process.env.VG_AGENT_BROWSER_BIN);

/** The browser session the caller already chose. */
export const agentBrowserSession = () => text(process.env.AGENT_BROWSER_SESSION);

/** The decision endpoint a hosted playtest calls, with no login. */
export const hostedDecideUrl = () => text(process.env.VG_PLAYTEST_DECIDE_URL);

/** Codex's own home, when moved. */
export const codexHomeOverride = () => text(process.env.CODEX_HOME);

/** The home directory the shell names, on any platform. */
export const shellHome = () => text(process.env.HOME) ?? text(process.env.USERPROFILE);

/** Whether this is a CI run. */
export const runsInCi = () => text(process.env.CI) !== undefined;

/** Whether the caller forces colour; Node reads a blank `FORCE_COLOR` as yes. */
export const forcesColor = () => process.env.FORCE_COLOR !== undefined;

/** Turns colour off for this process and what it imports after the call. */
export const disableColor = () => {
  process.env.NO_COLOR = "1";
};

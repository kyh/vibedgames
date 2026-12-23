const text = (value: string | undefined) => {
  const trimmed = value?.trim();

  return trimmed === "" ? undefined : trimmed;
};

/** The agent-browser session the mobile checks share. */
export const browserSession = () => text(process.env.WAYMO_BROWSER_SESSION);

/** The agent-browser session the studio review shares. */
export const reviewSession = () => text(process.env.WAYMO_REVIEW_SESSION);

/** The browser that bakes the world instead of the installed Chrome. */
export const bakeBrowser = () => text(process.env.BAKE_BROWSER);

/** Whether the geometry audit runs as a report rather than being imported. */
export const wantsAuditReport = () => text(process.env.AUDIT_REPORT) === "1";

/** Appium's entry script, run with Node instead of the `appium` on PATH. */
export const appiumMain = () => text(process.env.WAYMO_APPIUM_MAIN);

/** The environment Appium starts in, with its own home when one is set. */
export const appiumEnv = () => {
  const home = text(process.env.WAYMO_APPIUM_HOME);

  return home === undefined ? process.env : { ...process.env, APPIUM_HOME: home };
};

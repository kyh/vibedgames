const text = (value: string | undefined) => {
  const trimmed = value?.trim();

  return trimmed === "" ? undefined : trimmed;
};

/** The Chromium the smokes drive instead of Playwright's own. */
export const smokeBrowser = () => text(process.env.SMOKE_BROWSER);

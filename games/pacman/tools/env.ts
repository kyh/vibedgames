const text = (value: string | undefined) => {
  const trimmed = value?.trim();

  return trimmed === "" ? undefined : trimmed;
};

/** The Chromium the smokes drive instead of the installed Chrome. */
export const smokeBrowser = () => text(process.env.SMOKE_BROWSER);

/** Whether the smoke leaves the scene undrawn, for a machine with no GPU. */
export const skipsRender = () => text(process.env.SMOKE_NO_RENDER) !== undefined;

const text = (value: string | undefined) => {
  const trimmed = value?.trim();

  return trimmed === "" ? undefined : trimmed;
};

/** The Chromium the smoke drives instead of Playwright's own. */
export const chromePath = () => text(process.env.CHROME_PATH);

/** The port a local party server listens on. */
export const partyPort = () => text(process.env.PARTY_PORT) ?? "8787";

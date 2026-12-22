const text = (value: string | undefined) => {
  const trimmed = value?.trim();

  return trimmed === "" ? undefined : trimmed;
};

/** The app a script drives: SMOKE_URL, else the local dev Worker. */
export const appUrl = () =>
  (text(process.env.SMOKE_URL) ?? "http://localhost:5173").replace(/\/$/u, "");

/** A Chromium for `pnpm prove` other than the one playwright-core installed, such as a system one. */
export const proveChromium = () => text(process.env.PROVE_CHROMIUM);

/** A Chromium for `pnpm eval:visual` other than playwright-core's. */
export const benchmarkChromium = () => text(process.env.CHROMIUM_PATH);

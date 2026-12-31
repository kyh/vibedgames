const text = (value: string | undefined) => {
  const trimmed = value?.trim();

  return trimmed === "" ? undefined : trimmed;
};

/** The app a script drives: SMOKE_URL, else the local dev Worker. */
export const appUrl = () =>
  (text(process.env.SMOKE_URL) ?? "http://localhost:5173").replace(/\/$/u, "");

/** A Chromium for `pnpm e2e` other than the one playwright-core installed, such as a system one. */
export const e2eChromium = () => text(process.env.E2E_CHROMIUM);

/** A Chromium for `pnpm eval:visual` other than playwright-core's. */
export const benchmarkChromium = () => text(process.env.CHROMIUM_PATH);

/** The key pair `pnpm blob` signs its uploads with, scoped to the `vibedgames-assets` bucket. */
export const assetsKey = () => ({
  accessKeyId: text(process.env.VG_ASSETS_ACCESS_KEY_ID),
  secretAccessKey: text(process.env.VG_ASSETS_SECRET_ACCESS_KEY),
});

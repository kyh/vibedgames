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

/** The credential `vg` and `pnpm blob` act with on the live site. Unset where a cloud session's proxy adds it. */
export const vgToken = () => text(process.env.VG_TOKEN);

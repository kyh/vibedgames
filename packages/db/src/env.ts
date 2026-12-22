const text = (value: string | undefined) => value?.trim() ?? "";

/** The remote D1 a remote push reaches, each part blank when unset. */
export const remoteD1 = () => ({
  accountId: text(process.env.CLOUDFLARE_ACCOUNT_ID),
  databaseId: text(process.env.CLOUDFLARE_DATABASE_ID),
  token: text(process.env.CLOUDFLARE_D1_TOKEN),
});

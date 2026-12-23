const text = (value: string | undefined) => {
  const trimmed = value?.trim();

  return trimmed === "" ? undefined : trimmed;
};

/** The account, database and token a remote push reaches, each blank when unset. */
export const remoteD1Credentials = () => ({
  accountId: text(process.env.CLOUDFLARE_ACCOUNT_ID) ?? "",
  databaseId: text(process.env.CLOUDFLARE_DATABASE_ID) ?? "",
  token: text(process.env.CLOUDFLARE_D1_TOKEN) ?? "",
});

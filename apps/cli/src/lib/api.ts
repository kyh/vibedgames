import type { ContractClient } from "@repo/contract";
import { CLI_VERSION_HEADER } from "@repo/contract/cli";
import { createORPCClient, ORPCError } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";

import { getBaseUrl, getToken, notLoggedIn } from "./config.ts";
import { getAccessToken } from "./oauth.ts";
import { PACKAGE_VERSION } from "./package-root.ts";

const makeClient: (
  baseUrl: string,
  tokenFor?: (baseUrl: string) => Promise<string | null>,
) => ContractClient = (baseUrl, tokenFor = getAccessToken) =>
  createORPCClient(
    new RPCLink({
      headers: async () => {
        const token = await tokenFor(baseUrl);

        return token !== null && token !== ""
          ? { Authorization: `Bearer ${token}`, [CLI_VERSION_HEADER]: PACKAGE_VERSION }
          : { [CLI_VERSION_HEADER]: PACKAGE_VERSION };
      },
      origin: baseUrl,
      url: "/api/orpc",
    }),
  );

/** Authenticated client — requires a saved login or `VG_TOKEN`. */
export const createClient: () => ContractClient = () => {
  if ((getToken() ?? "") === "") {
    throw new Error(notLoggedIn());
  }

  return makeClient(getBaseUrl());
};

const tokenIfWorking = async (baseUrl: string) => {
  try {
    return await getAccessToken(baseUrl);
  } catch {
    return null;
  }
};

/**
 * Client for the public procedures (`games.browse`, `report.issue`): sends the
 * login when there is one that works, so a broken sign-in never stops them.
 */
export const createPublicClient: () => ContractClient = () =>
  makeClient(getBaseUrl(), tokenIfWorking);

/** The oRPC error code on a failed call, or null for non-oRPC failures. */
export const authErrorCode: (cause: unknown) => string | null = (cause) =>
  cause instanceof ORPCError ? String(cause.code) : null;

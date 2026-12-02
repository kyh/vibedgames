import type { ContractClient } from "@repo/contract";
import { CLI_VERSION_HEADER } from "@repo/contract/cli";
import { createORPCClient, ORPCError } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";

import { getBaseUrl, getToken } from "./config.ts";
import { getAccessToken } from "./oauth.ts";
import { PACKAGE_VERSION } from "./package-root.ts";

const makeClient: (baseUrl: string) => ContractClient = (baseUrl) =>
  createORPCClient(
    new RPCLink({
      headers: async () => {
        const token = await getAccessToken();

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
    throw new Error("Not logged in. Run `vg login` to authenticate.");
  }

  return makeClient(getBaseUrl());
};

/** Client for the public procedures (`games.browse`): sends the login when there is one, works without. */
export const createPublicClient: () => ContractClient = () => makeClient(getBaseUrl());

/** The oRPC error code on a failed call, or null for non-oRPC failures. */
export const authErrorCode: (cause: unknown) => string | null = (cause) =>
  cause instanceof ORPCError ? String(cause.code) : null;

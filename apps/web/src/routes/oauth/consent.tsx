import { z } from "zod";
import { createFileRoute } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { isAPIError } from "better-auth/api";

import { getServerContext } from "#/auth/server.ts";
import { leaveFor } from "#/lib/leave-for.ts";
import { AuthScreen } from "#/components/auth/auth-screen.tsx";
import { ConnectFailed } from "#/components/oauth/connect-failed.tsx";
import { OAuthConsent } from "#/components/oauth/oauth-consent.tsx";

const consentSearchSchema = z.looseObject({
  client_id: z.string().optional(),
  redirect_uri: z.string().optional(),
  scope: z.string().optional(),
});

const fetchConsent = createServerFn({ method: "GET" })
  .validator(z.object({ search: z.string() }))
  .handler(async ({ data: { search } }) => {
    const clientId = new URLSearchParams(search).get("client_id");
    const { auth } = getServerContext();
    const headers = new Headers(getRequestHeaders());
    const session = await auth.api.getSession({ headers });

    if (!session) {
      leaveFor(`/auth/login${search}`);
    }

    if (clientId === null || clientId === "") {
      return { failed: "invalid_client" as const };
    }

    try {
      const client = await auth.api.getOAuthClientPublic({
        headers,
        query: { client_id: clientId },
      });

      return {
        account: session.user.email,
        clientName: client.client_name ?? null,
        clientUri: client.client_uri ?? null,
        failed: null,
      };
    } catch (error) {
      if (isAPIError(error) && error.statusCode === 404) {
        return { failed: "invalid_client" as const };
      }

      console.error("could not look up the app asking to connect", error);

      return { failed: "server_error" as const };
    }
  });

const redirectHost = (uri?: string) => {
  if (uri === undefined || uri === "") {
    return null;
  }

  try {
    return new URL(uri).host;
  } catch {
    return null;
  }
};

const ConsentPage = () => {
  const consent = Route.useLoaderData();
  const search = Route.useSearch();

  return (
    <AuthScreen>
      {consent.failed === null ? (
        <OAuthConsent
          clientName={consent.clientName}
          clientUri={consent.clientUri}
          redirectHost={redirectHost(search.redirect_uri)}
          scopes={search.scope?.split(" ").filter(Boolean) ?? []}
          account={consent.account}
        />
      ) : (
        <ConnectFailed code={consent.failed} />
      )}
    </AuthScreen>
  );
};

export const Route = createFileRoute("/oauth/consent")({
  component: ConsentPage,
  head: () => ({
    meta: [{ title: "Connect an app" }, { content: "noindex, nofollow", name: "robots" }],
  }),
  loader: async ({ location }) => await fetchConsent({ data: { search: location.searchStr } }),
  validateSearch: consentSearchSchema,
});

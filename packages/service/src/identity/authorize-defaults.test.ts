import assert from "node:assert/strict";
import { test } from "node:test";

import { CONNECTOR_OAUTH_SCOPES } from "@repo/contract/auth/oauth-scopes";
import { z } from "zod";

import { ORIGIN, accessTokenOf, audiencesOf, withSignedInAuth } from "./oauth-flow.test-utils.ts";

const REDIRECT_URI = "https://client.example/callback";

const registered = z.object({ client_id: z.string() });

test("an authorization that names no resource or scope yields a connector token for /mcp", async () => {
  await withSignedInAuth(async ({ authorize, call }) => {
    const registration = await call("/api/auth/oauth2/register", {
      body: JSON.stringify({
        client_name: "connector",
        redirect_uris: [REDIRECT_URI],
        token_endpoint_auth_method: "none",
      }),
      headers: { "content-type": "application/json" },
      method: "POST",
    });

    const { client_id: clientId } = registered.parse(await registration.json());

    const { code, consentPage, verifier } = await authorize({
      clientId,
      redirectUri: REDIRECT_URI,
    });

    assert.equal(consentPage.searchParams.get("resource"), `${ORIGIN}/mcp`);
    const scopes = consentPage.searchParams.get("scope")?.split(" ") ?? [];
    assert.ok(CONNECTOR_OAUTH_SCOPES.every((scope) => scopes.includes(scope)));
    assert.ok(!scopes.includes("credits:write"));

    const token = await call("/api/auth/oauth2/token", {
      body: new URLSearchParams({
        client_id: clientId,
        code,
        code_verifier: verifier,
        grant_type: "authorization_code",
        redirect_uri: REDIRECT_URI,
      }),
      method: "POST",
    });

    assert.ok(audiencesOf(await accessTokenOf(token)).includes(`${ORIGIN}/mcp`));
  });
});

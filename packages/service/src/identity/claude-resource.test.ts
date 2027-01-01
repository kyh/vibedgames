import assert from "node:assert/strict";
import { test } from "node:test";

import { z } from "zod";

import { ORIGIN, accessTokenOf, audiencesOf, withSignedInAuth } from "./oauth-flow.test-utils.ts";
import { metadataForResource, oauthResources } from "./oauth-resources.ts";

const REDIRECT_URI = "https://claude.ai/api/mcp/auth_callback";
const CLAUDE = `${ORIGIN}/mcp/claude`;

const registered = z.object({ client_id: z.string() });

test("a client that asks for /mcp/claude gets a token for it, and none for /mcp", async () => {
  await withSignedInAuth(async ({ authorize, call }) => {
    const registration = await call("/api/auth/oauth2/register", {
      body: JSON.stringify({
        client_name: "Claude",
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
      resource: CLAUDE,
    });

    assert.equal(consentPage.searchParams.get("resource"), CLAUDE);

    const token = await call("/api/auth/oauth2/token", {
      body: new URLSearchParams({
        client_id: clientId,
        code,
        code_verifier: verifier,
        grant_type: "authorization_code",
        redirect_uri: REDIRECT_URI,
        resource: CLAUDE,
      }),
      method: "POST",
    });

    const audiences = audiencesOf(await accessTokenOf(token));
    assert.ok(audiences.includes(CLAUDE));
    assert.ok(!audiences.includes(`${ORIGIN}/mcp`));
    assert.ok(!audiences.includes(`${ORIGIN}/api`));
  });
});

test("the metadata for /mcp/claude is /mcp's with its own exact resource", async () => {
  await withSignedInAuth(async ({ call }) => {
    const path = "/.well-known/oauth-protected-resource/mcp";
    const served = await call(path);
    const mcp = z.looseObject({}).parse(await served.json());
    assert.equal(mcp.resource, oauthResources(ORIGIN).mcp);

    const response = await metadataForResource(await call(path), oauthResources(ORIGIN).claude);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ...mcp, resource: CLAUDE });
  });
});

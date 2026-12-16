import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { describe, test } from "node:test";

import { betterAuth } from "better-auth";
import type { GenericOAuthUserInfo } from "better-auth/plugins";
import { genericOAuth } from "better-auth/plugins";

import {
  CLAUDE_ISSUER,
  CLAUDE_PROVIDER_ID,
  claudeEmailVerifiedOf,
  claudeSignInOf,
  requireClaudeIssuer,
} from "./claude-sign-in.ts";

const BASE_URL = "http://localhost:3000";

const profileOf = (claims: { email?: string; email_verified?: boolean | string }) =>
  ({ emailVerified: false, ...claims }) satisfies GenericOAuthUserInfo;

const authWithClaude = () =>
  betterAuth({
    baseURL: BASE_URL,
    hooks: { before: requireClaudeIssuer },
    plugins: [
      genericOAuth({
        config: [
          {
            authorizationUrl: "https://auth.claude.com/oauth/authorize",
            clientId: "clid_test",
            clientSecret: "secret",
            providerId: CLAUDE_PROVIDER_ID,
            tokenUrl: "https://auth.claude.com/v1/oauth/token",
          },
        ],
      }),
    ],
    secret: randomBytes(32).toString("base64"),
  });

const returnFromClaude = async (query: string) =>
  await authWithClaude().handler(
    new Request(`${BASE_URL}/api/auth/callback/${CLAUDE_PROVIDER_ID}?${query}`),
  );

describe("sign-in with Claude", () => {
  test("asks Claude for an ID token by PKCE, with the secret in the body and a fixed issuer", () => {
    const config = claudeSignInOf({ clientId: "clid_test", clientSecret: "secret" });

    assert.equal(config.discoveryUrl, `${CLAUDE_ISSUER}/.well-known/openid-configuration`);
    assert.equal(config.accountIssuer, CLAUDE_ISSUER);
    assert.equal(config.pkce, true);
    assert.deepEqual(config.tokenEndpointAuth, { method: "client_secret_post" });
    assert.deepEqual(config.scopes, ["openid", "email", "profile"]);
  });

  test("trusts an address only when Claude verified it and it folds case one way", () => {
    assert.equal(
      claudeEmailVerifiedOf(profileOf({ email: "Kai@Example.com", email_verified: true })),
      true,
    );
    assert.equal(claudeEmailVerifiedOf(profileOf({ email: "kai@example.com" })), false);
    assert.equal(
      claudeEmailVerifiedOf(profileOf({ email: "kai@example.com", email_verified: "true" })),
      false,
    );
    assert.equal(
      claudeEmailVerifiedOf(profileOf({ email: "Kai@example.com", email_verified: true })),
      false,
    );
    assert.equal(claudeEmailVerifiedOf(profileOf({ email_verified: true })), false);
  });

  test("refuses a callback that doesn't name Claude's issuer, before it spends the code", async () => {
    for (const query of [
      "code=abc&state=xyz",
      `code=abc&state=xyz&iss=${encodeURIComponent("https://evil.example")}`,
    ]) {
      // oxlint-disable-next-line no-await-in-loop -- each case is one request, read in turn
      const response = await returnFromClaude(query);

      assert.equal(response.status, 302);
      assert.equal(
        response.headers.get("location"),
        `${BASE_URL}/api/auth/error?error=issuer_mismatch`,
      );
    }
  });

  test("lets a callback with Claude's issuer through to better-auth's own checks", async () => {
    const response = await returnFromClaude(
      `code=abc&state=xyz&iss=${encodeURIComponent(CLAUDE_ISSUER)}`,
    );

    assert.equal(
      response.headers.get("location"),
      `${BASE_URL}/api/auth/error?error=state_mismatch`,
    );
  });
});

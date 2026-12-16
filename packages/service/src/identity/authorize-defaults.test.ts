import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { test } from "node:test";

import { CONNECTOR_OAUTH_SCOPES } from "@repo/contract/auth/oauth-scopes";
import { z } from "zod";

import type { Email } from "../email/mailer.ts";
import { startD1 } from "../d1.test-utils.ts";
import { createAuth } from "./auth.ts";

const ORIGIN = "https://vibedgames.com";
const REDIRECT_URI = "https://client.example/callback";

const registered = z.object({ client_id: z.string() });
const consented = z.object({ url: z.string() });
const issued = z.object({ access_token: z.string() });
const claims = z.object({ aud: z.union([z.string(), z.array(z.string())]) });

const audienceOf = (token: string) =>
  claims.parse(JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString())).aud;

test("an authorization that names no resource or scope yields a connector token for /mcp", async () => {
  const d1 = await startD1();
  const sent: Email[] = [];

  try {
    const auth = createAuth({
      baseURL: ORIGIN,
      db: d1.db,
      mailer: async (email) => {
        sent.push(email);
        await Promise.resolve();
      },
      secret: "test-secret-test-secret-test-secret",
    });

    const call = async (path: string, init: RequestInit = {}) =>
      await auth.handler(new Request(`${ORIGIN}${path}`, init));

    const json = async (path: string, init: RequestInit) => {
      const response = await call(path, init);

      return await response.json();
    };

    const { client_id: clientId } = registered.parse(
      await json("/api/auth/oauth2/register", {
        body: JSON.stringify({
          client_name: "connector",
          redirect_uris: [REDIRECT_URI],
          token_endpoint_auth_method: "none",
        }),
        headers: { "content-type": "application/json" },
        method: "POST",
      }),
    );

    await auth.api.sendVerificationOTP({ body: { email: "p@example.com", type: "sign-in" } });
    const otp = /\b(?<code>\d{6})\b/u.exec(sent[0]?.text ?? "")?.groups?.code ?? "";

    const signIn = await call("/api/auth/sign-in/email-otp", {
      body: JSON.stringify({ email: "p@example.com", otp }),
      headers: { "content-type": "application/json", origin: ORIGIN },
      method: "POST",
    });

    const cookie = signIn.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ");

    const verifier = randomBytes(32).toString("base64url");

    const authorize = new URLSearchParams({
      client_id: clientId,
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
      code_challenge_method: "S256",
      redirect_uri: REDIRECT_URI,
      response_type: "code",
      state: "state",
    });

    const toConsent = await call(`/api/auth/oauth2/authorize?${authorize.toString()}`, {
      headers: { cookie },
    });

    const consentPage = new URL(toConsent.headers.get("location") ?? "", ORIGIN);
    assert.equal(consentPage.searchParams.get("resource"), `${ORIGIN}/mcp`);
    const scopes = consentPage.searchParams.get("scope")?.split(" ") ?? [];
    assert.ok(CONNECTOR_OAUTH_SCOPES.every((scope) => scopes.includes(scope)));
    assert.ok(!scopes.includes("credits:write"));

    const { url } = consented.parse(
      await json("/api/auth/oauth2/consent", {
        body: JSON.stringify({ accept: true, oauth_query: consentPage.search.slice(1) }),
        headers: { "content-type": "application/json", cookie, origin: ORIGIN },
        method: "POST",
      }),
    );

    const code = new URL(url).searchParams.get("code") ?? "";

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

    const { access_token: accessToken } = issued.parse(await token.json());

    assert.ok([audienceOf(accessToken)].flat().includes(`${ORIGIN}/mcp`));
  } finally {
    await d1.close();
  }
});

import assert from "node:assert/strict";
import { generateKeyPairSync, randomBytes, sign } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { after, before, describe, test } from "node:test";
import { betterAuth } from "better-auth";
import { genericOAuth } from "better-auth/plugins";
import { z } from "zod";

import {
  CHATGPT_ISSUER,
  CHATGPT_PROVIDER_ID,
  chatgptSignInOf,
  requireChatGPTIssuer,
} from "./chatgpt-sign-in.ts";

const BASE_URL = "http://localhost:3000";
const CLIENT_ID = "oaiapp_test";
const CLIENT_SECRET = "secret";

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: "jwk" }), alg: "RS256", kid: "stub", use: "sig" };

interface Claims {
  email?: string;
  email_verified?: boolean;
}

interface Exchange {
  authorization: string | undefined;
  body: string;
  claims: Claims;
  nonce: string | null;
}

const exchange: Exchange = { authorization: undefined, body: "", claims: {}, nonce: null };

const encode = (json: string) => Buffer.from(json).toString("base64url");

const idTokenOf = () => {
  const now = Math.floor(Date.now() / 1000);
  const header = encode(JSON.stringify({ alg: "RS256", kid: "stub", typ: "JWT" }));

  const payload = encode(
    JSON.stringify({
      ...exchange.claims,
      aud: CLIENT_ID,
      exp: now + 300,
      iat: now,
      iss: CHATGPT_ISSUER,
      name: "Kai",
      nonce: exchange.nonce,
      sub: "user-1",
    }),
  );

  const signature = sign("sha256", Buffer.from(`${header}.${payload}`), privateKey);

  return `${header}.${payload}.${signature.toString("base64url")}`;
};

const openai = createServer((request, response) => {
  const origin = `http://${request.headers.host ?? ""}`;

  const send = (json: string) => {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(json);
  };

  switch (request.url ?? "") {
    case "/.well-known/openid-configuration": {
      send(
        JSON.stringify({
          authorization_endpoint: `${origin}/authorize`,
          id_token_signing_alg_values_supported: ["RS256"],
          issuer: CHATGPT_ISSUER,
          jwks_uri: `${origin}/jwks`,
          token_endpoint: `${origin}/token`,
        }),
      );
      break;
    }

    case "/jwks": {
      send(JSON.stringify({ keys: [jwk] }));
      break;
    }

    case "/token": {
      exchange.authorization = request.headers.authorization;
      exchange.body = "";
      request.setEncoding("utf-8");
      request.on("data", (chunk: string) => {
        exchange.body += chunk;
      });
      request.on("end", () => {
        send(
          JSON.stringify({
            access_token: "stub-access-token",
            expires_in: 3600,
            id_token: idTokenOf(),
            token_type: "Bearer",
          }),
        );
      });
      break;
    }

    default: {
      response.writeHead(404).end();
    }
  }
});

const CONFIG = chatgptSignInOf({ clientId: CLIENT_ID, clientSecret: CLIENT_SECRET });

const authWith = (origin: string) =>
  betterAuth({
    baseURL: BASE_URL,
    hooks: { before: requireChatGPTIssuer },
    plugins: [
      genericOAuth({
        config: [
          {
            ...CONFIG,
            authorizationUrl: undefined,
            tokenUrl: undefined,
            userInfoUrl: undefined,
            discoveryUrl: `${origin}/.well-known/openid-configuration`,
          },
        ],
      }),
    ],
    secret: randomBytes(32).toString("base64"),
  });

const signIn = async (claims: Claims, issuer: string | null = CHATGPT_ISSUER) => {
  const { port } = z.object({ port: z.number() }).parse(openai.address());
  const auth = authWith(`http://127.0.0.1:${port}`);

  const started = await auth.handler(
    new Request(`${BASE_URL}/api/auth/sign-in/social`, {
      body: JSON.stringify({
        callbackURL: "/signed-in",
        errorCallbackURL: "/refused",
        provider: CHATGPT_PROVIDER_ID,
      }),
      headers: { "content-type": "application/json", origin: BASE_URL },
      method: "POST",
    }),
  );

  const { searchParams } = new URL(z.object({ url: z.url() }).parse(await started.json()).url);

  exchange.authorization = undefined;
  exchange.claims = claims;
  exchange.nonce = searchParams.get("nonce");

  const query = new URLSearchParams({ code: "stub-code", state: searchParams.get("state") ?? "" });

  if (issuer !== null) {
    query.set("iss", issuer);
  }

  const back = await auth.handler(
    new Request(`${BASE_URL}/api/auth/callback/${CHATGPT_PROVIDER_ID}?${query.toString()}`, {
      headers: {
        cookie: started.headers
          .getSetCookie()
          .map((cookie) => cookie.split(";")[0])
          .join("; "),
      },
    }),
  );

  assert.equal(back.status, 302);

  const { internalAdapter } = await auth.$context;

  return {
    asked: searchParams,
    landed: new URL(back.headers.get("location") ?? "", BASE_URL),
    user: await internalAdapter.findUserByEmail("kai@example.com"),
  };
};

describe("sign-in with ChatGPT", () => {
  before(async () => {
    await once(openai.listen(0, "127.0.0.1"), "listening");
  });

  after(() => {
    openai.close();
  });

  test("signs in on an address OpenAI verified, by PKCE, with the secret in the header alone", async () => {
    const { asked, landed, user } = await signIn({
      email: "kai@example.com",
      email_verified: true,
    });

    assert.equal(landed.pathname, "/signed-in");
    assert.equal(user?.user.emailVerified, true);
    assert.equal(asked.get("scope"), "openid email profile");
    assert.equal(asked.get("code_challenge_method"), "S256");
    assert.equal(
      exchange.authorization,
      `Basic ${Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`).toString("base64")}`,
    );
    assert.equal(new URLSearchParams(exchange.body).has("client_secret"), false);
    assert.equal(new URLSearchParams(exchange.body).has("code_verifier"), true);
  });

  for (const [why, claims, error] of [
    ["unverified", { email: "kai@example.com", email_verified: false }, "email_not_found"],
    ["with no verification claim", { email: "kai@example.com" }, "email_not_found"],
    [
      "verified but not ASCII",
      { email: "\u212Aai@example.com", email_verified: true },
      "email_not_found",
    ],
    ["that is missing", { email_verified: true }, "unable_to_get_user_info"],
  ] satisfies [string, Claims, string][]) {
    test(`refuses an address ${why}, and makes no account`, async () => {
      const { landed, user } = await signIn(claims);

      assert.equal(landed.pathname, "/refused");
      assert.equal(landed.searchParams.get("error"), error);
      assert.equal(user, null);
    });
  }

  test("refuses a callback that doesn't name OpenAI's issuer, before it spends the code", async () => {
    for (const issuer of [null, "https://evil.example"]) {
      // oxlint-disable-next-line no-await-in-loop -- each case is one sign-in, read in turn
      const { landed } = await signIn({ email: "kai@example.com", email_verified: true }, issuer);

      assert.equal(landed.searchParams.get("error"), "issuer_mismatch");
      assert.equal(exchange.authorization, undefined);
    }
  });

  test("keeps every other sign-in up when OpenAI's discovery document can't be read", async () => {
    const response = await authWith("http://127.0.0.1:9").handler(
      new Request(`${BASE_URL}/api/auth/ok`),
    );

    assert.equal(response.status, 200);
  });
});

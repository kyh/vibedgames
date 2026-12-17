import assert from "node:assert/strict";
import { generateKeyPairSync, randomUUID, sign } from "node:crypto";
import type { KeyObject } from "node:crypto";
import { after, afterEach, before, describe, test } from "node:test";
import { http } from "msw";
import { setupServer } from "msw/node";

import { TOKEN_ENDPOINT, accessTokenOf, withSignedInAuth } from "./oauth-flow.test-utils.ts";

const CLIENT_ID = "https://chatgpt.com/oauth/app/client.json";
const JWKS_URI = "https://chatgpt.com/oauth/jwks.json";
const REDIRECT_URI = "https://chatgpt.com/connector/oauth/app";
const KID = "key-1";

const network = setupServer();

before(() => {
  network.listen({ onUnhandledFrame: "error" });
});

afterEach(() => {
  network.resetHandlers();
});

after(() => {
  network.close();
});

const servesClient = (publicKey: KeyObject) => {
  network.use(
    http.get(CLIENT_ID, () =>
      Response.json({
        client_id: CLIENT_ID,
        client_name: "Connector",
        grant_types: ["authorization_code", "refresh_token"],
        jwks_uri: JWKS_URI,
        redirect_uris: [REDIRECT_URI],
        response_types: ["code"],
        token_endpoint_auth_method: "private_key_jwt",
        token_endpoint_auth_methods_supported: ["none", "private_key_jwt"],
      }),
    ),
    http.get(JWKS_URI, () =>
      Response.json({
        keys: [{ ...publicKey.export({ format: "jwk" }), alg: "RS256", kid: KID, use: "sig" }],
      }),
    ),
  );
};

type JwtPart = Record<string, number | string>;

const segment = (value: JwtPart) => Buffer.from(JSON.stringify(value)).toString("base64url");

const clientAssertion = (privateKey: KeyObject) => {
  const now = Math.floor(Date.now() / 1000);

  const signingInput = `${segment({ alg: "RS256", kid: KID, typ: "JWT" })}.${segment({
    aud: TOKEN_ENDPOINT,
    exp: now + 60,
    iat: now,
    iss: CLIENT_ID,
    jti: randomUUID(),
    sub: CLIENT_ID,
  })}`;

  return `${signingInput}.${sign("sha256", Buffer.from(signingInput), privateKey).toString("base64url")}`;
};

const keyPair = () => generateKeyPairSync("rsa", { modulusLength: 2048 });

describe("a metadata-document client that lists none and private_key_jwt", () => {
  test("redeems a code with either method, and never with a key it does not publish", async () => {
    const published = keyPair();
    servesClient(published.publicKey);

    await withSignedInAuth(async ({ authorize, call }) => {
      const redeem = async (credentials: Record<string, string>) => {
        const { code, verifier } = await authorize({
          clientId: CLIENT_ID,
          redirectUri: REDIRECT_URI,
        });

        return await call("/api/auth/oauth2/token", {
          body: new URLSearchParams({
            client_id: CLIENT_ID,
            code,
            code_verifier: verifier,
            grant_type: "authorization_code",
            redirect_uri: REDIRECT_URI,
            ...credentials,
          }),
          method: "POST",
        });
      };

      const asPublic = await redeem({});

      assert.equal(asPublic.status, 200);
      assert.ok(await accessTokenOf(asPublic));

      const assertionType = "urn:ietf:params:oauth:client-assertion-type:jwt-bearer";

      const signed = await redeem({
        client_assertion: clientAssertion(published.privateKey),
        client_assertion_type: assertionType,
      });

      assert.equal(signed.status, 200);

      const forged = await redeem({
        client_assertion: clientAssertion(keyPair().privateKey),
        client_assertion_type: assertionType,
      });

      assert.notEqual(forged.status, 200);
    });
  });
});

import { createHash, randomBytes } from "node:crypto";

import { z } from "zod";

import type { Email } from "../email/mailer.ts";
import { startD1 } from "../d1.test-utils.ts";
import { createAuth } from "./auth.ts";

export const ORIGIN = "https://vibedgames.com";

export const TOKEN_ENDPOINT = `${ORIGIN}/api/auth/oauth2/token`;

const consented = z.object({ url: z.string() });

const issued = z.object({ access_token: z.string() });

const claims = z.object({ aud: z.union([z.string(), z.array(z.string())]) });

/** The `aud` values of a signed access token. */
export const audiencesOf = (token: string) =>
  [
    claims.parse(JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString())).aud,
  ].flat();

export const accessTokenOf = async (response: Response) =>
  issued.parse(await response.json()).access_token;

export interface Authorization {
  clientId: string;
  redirectUri: string;
  /** The RFC 8707 resource to ask for; none leaves the default. */
  resource?: string;
}

/**
 * Runs `run` against a real auth over a local D1, with a person signed in:
 * `call` reaches its handler, `authorize` takes a client through authorize
 * and consent and returns the code and its PKCE verifier.
 */
export const withSignedInAuth = async (
  run: (flow: {
    authorize: (
      client: Authorization,
    ) => Promise<{ code: string; consentPage: URL; verifier: string }>;
    call: (path: string, init?: RequestInit) => Promise<Response>;
  }) => Promise<void>,
) => {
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

    const authorize = async ({ clientId, redirectUri, resource }: Authorization) => {
      const verifier = randomBytes(32).toString("base64url");

      const query = new URLSearchParams({
        client_id: clientId,
        code_challenge: createHash("sha256").update(verifier).digest("base64url"),
        code_challenge_method: "S256",
        redirect_uri: redirectUri,
        response_type: "code",
        state: "state",
      });

      if (resource !== undefined) {
        query.set("resource", resource);
      }

      const toConsent = await call(`/api/auth/oauth2/authorize?${query.toString()}`, {
        headers: { cookie },
      });

      const consentPage = new URL(toConsent.headers.get("location") ?? "", ORIGIN);

      if (consentPage.href.startsWith(redirectUri)) {
        return { code: consentPage.searchParams.get("code") ?? "", consentPage, verifier };
      }

      const consent = await call("/api/auth/oauth2/consent", {
        body: JSON.stringify({ accept: true, oauth_query: consentPage.search.slice(1) }),
        headers: { "content-type": "application/json", cookie, origin: ORIGIN },
        method: "POST",
      });

      const { url } = consented.parse(await consent.json());

      return { code: new URL(url).searchParams.get("code") ?? "", consentPage, verifier };
    };

    await run({ authorize, call });
  } finally {
    await d1.close();
  }
};

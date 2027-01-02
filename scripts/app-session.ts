import { execFileSync } from "node:child_process";
import path from "node:path";

const SIGN_IN_CODE = path.join(import.meta.dirname, "../packages/service/scripts/sign-in-code.ts");

/** The regular account `pnpm db:seed-local` creates. */
export const SEEDED_EMAIL = "user@vibedgames.com";

const deadline = () => AbortSignal.timeout(30_000);

/** What a failed response said, for an error that names the step that broke. */
export const describeResponse = async (response: Response) => {
  const body = await response.text().catch(() => "<unreadable body>");
  const trimmed = body.replaceAll(/\s+/gu, " ").trim();

  return `HTTP ${response.status} — ${trimmed.slice(0, 400) || "<empty body>"}`;
};

/** A fresh sign-in code for `email`, minted by the real auth in the local D1. */
export const mintSignInCode = (email = SEEDED_EMAIL) =>
  execFileSync(process.execPath, [SIGN_IN_CODE, email], { encoding: "utf-8" }).trim();

/** Exchanges a fresh code for the seeded account at the email-code endpoint, as a page on `origin` would. */
export const postSignInCode = async (baseUrl: string, origin = baseUrl) =>
  await fetch(`${baseUrl}/api/auth/sign-in/email-otp`, {
    body: JSON.stringify({ email: SEEDED_EMAIL, otp: mintSignInCode() }),
    headers: { "content-type": "application/json", origin },
    method: "POST",
    signal: deadline(),
  });

/** Signs the seeded account in and returns its session cookie header. */
export const signIn = async (baseUrl: string) => {
  const response = await postSignInCode(baseUrl);

  if (!response.ok) {
    throw new Error(
      `sign-in as ${SEEDED_EMAIL} failed: ${await describeResponse(response)}. ` +
        "Is the local D1 seeded? (node scripts/bootstrap.ts --yes)",
    );
  }

  const cookies = response.headers.getSetCookie();

  if (cookies.length === 0) {
    throw new Error("sign-in succeeded but set no session cookie");
  }

  return cookies.map((value) => value.split(";")[0]).join("; ");
};

import { execFileSync } from "node:child_process";
import path from "node:path";

import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { ContractClient } from "@repo/contract";

const ROOT = path.resolve(import.meta.dirname, "..");

const deadline = () => AbortSignal.timeout(30_000);

/** A typed client for the web app at `baseUrl`, whose requests carry `headers()`. */
export const apiClient = (baseUrl: string, headers: () => Record<string, string>) =>
  createORPCClient<ContractClient>(
    new RPCLink({
      fetch: async (request, init) => await fetch(request, { ...init, signal: deadline() }),
      headers,
      origin: baseUrl,
      url: "/api/orpc",
    }),
  );

/** A fresh sign-in code for `email`, minted in this checkout's local D1. */
export const mintSignInCode = (email: string) =>
  execFileSync("pnpm", ["--silent", "sign-in-code", email], {
    cwd: ROOT,
    encoding: "utf-8",
  }).trim();

/** Signs `email` in with a fresh code, as a browser on `headers.origin` would; a new address signs up. */
export const signInWithCode = async (
  baseUrl: string,
  email: string,
  headers: Readonly<Record<string, string>> & { readonly origin: string },
) =>
  await fetch(`${baseUrl}/api/auth/sign-in/email-otp`, {
    body: JSON.stringify({ email, otp: mintSignInCode(email) }),
    headers: { "content-type": "application/json", ...headers },
    method: "POST",
    signal: deadline(),
  });

/** The cookies a response set, as a `cookie` header sends them back; blank when it set none. */
export const cookiesOf = (response: Response) =>
  response.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");

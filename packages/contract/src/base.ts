import { defineMeta, oc } from "@orpc/contract";

import type { RequiredScope } from "./auth/oauth-scopes.ts";
import {
  protectedProcedureSpec,
  publicProcedureSpec,
  sessionOnlyProcedureSpec,
} from "./openapi.ts";

/**
 * Who may call a procedure: anyone, any credential (session cookie, session
 * token or API key), any credential of an admin's, a real session, or an
 * admin's real session. The OpenAPI security says which credential; it has no
 * way to say admin.
 */
export type Credential = "none" | "any" | "anyAdmin" | "session" | "admin";

const [requires, getRequiredCredential] = defineMeta(
  "credential",
  (incoming: Credential) => incoming,
);

/** The credential a procedure's base declares; read by nothing at runtime. */
export { getRequiredCredential };

const [requiresScope, getRequiredScope] = defineMeta(
  "scope",
  (incoming: RequiredScope) => incoming,
);

/**
 * The scope an OAuth access token needs to call a procedure
 * (`auth/oauth-scopes.ts`). Every procedure an access token can reach, those
 * on `protectedBase`, declares one; @repo/service's `requireSession` refuses a
 * token without it.
 */
export { getRequiredScope, requiresScope };

/** No credentials. Implementations use `os.<feature>.<proc>` directly. */
export const publicBase = oc.meta(publicProcedureSpec, requires("none"));

/** Any of the three credentials. Implementers apply `os.<feature>.use(requireSession)`. */
export const protectedBase = publicBase.meta(protectedProcedureSpec, requires("any"));

/**
 * An admin's credential of any kind, so their API key and CLI login work too:
 * for what an admin does from a shell and nobody sees until an `adminBase`
 * procedure approves it. Implementers add `.use(requireAdmin)` after `requireSession`.
 */
export const anyAdminBase = protectedBase.meta(requires("anyAdmin"));

/** A real session; an API key is refused. Implementers add `.use(rejectApiKey)` after `requireSession`. */
export const sessionOnlyBase = protectedBase.meta(sessionOnlyProcedureSpec, requires("session"));

/**
 * The admin role on a real session. It adds no OpenAPI metadata: the role
 * check answers with the 403 `sessionOnlyBase` already declares. Implementers
 * add `.use(requireAdmin)` after `rejectApiKey`.
 */
export const adminBase = sessionOnlyBase.meta(requires("admin"));

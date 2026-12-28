import { createHmac } from "node:crypto";
import { rateLimit } from "@repo/db/drizzle-schema-auth";
import { getIP } from "better-auth/api";
import { sql } from "drizzle-orm";

import type { ORPCContext } from "../orpc.ts";

const HOUR_MS = 60 * 60 * 1000;

/** Reports one client may file per clock hour. */
export const REPORTS_PER_HOUR = 5;

/**
 * Counts one report against its client's hour and says whether it was within
 * the allowance. The client is the account or, signed out, the address
 * better-auth's own limits key on, kept only as an HMAC under the auth secret.
 * The count is one atomic upsert, so parallel calls cannot pass it. It lives
 * in better-auth's `rate_limit` table with the end of its hour as
 * `lastRequest`: better-auth prunes the rows whose `lastRequest` is past.
 */
export const spendReportAllowance = async ({
  auth,
  db,
  headers,
  session,
}: Pick<ORPCContext, "auth" | "db" | "headers" | "session">) => {
  const { options, secret } = await auth.$context;
  const client = session?.user.id ?? getIP(headers, options) ?? "unknown";
  const id = createHmac("sha256", `report:${secret}`).update(client).digest("base64url");
  const hourEnd = (Math.floor(Date.now() / HOUR_MS) + 1) * HOUR_MS;

  const [row] = await db
    .insert(rateLimit)
    .values({
      count: 1,
      id: crypto.randomUUID(),
      key: `report:${id}:${hourEnd}`,
      lastRequest: hourEnd,
    })
    .onConflictDoUpdate({
      set: { count: sql`${rateLimit.count} + 1` },
      target: rateLimit.key,
    })
    .returning({ count: rateLimit.count });

  return row !== undefined && row.count <= REPORTS_PER_HOUR;
};

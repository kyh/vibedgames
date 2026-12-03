import { createDb } from "@repo/db/drizzle-client";
import { D1_DATABASE_ID, LOCAL_D1_PERSIST } from "@repo/db/local-d1";
import { Miniflare } from "miniflare";

import type { Email } from "../src/email/mailer.ts";
import { createAuth } from "../src/identity/auth.ts";

const email = (process.argv[2] ?? "user@vibedgames.com").toLowerCase();

const miniflare = new Miniflare({
  d1Databases: { DB: D1_DATABASE_ID },
  d1Persist: LOCAL_D1_PERSIST,
  modules: true,
  script: "export default { fetch: () => new Response(null, { status: 404 }) };",
});

try {
  const sent: Email[] = [];

  const auth = createAuth({
    baseURL: "http://localhost:5173",
    // oxlint-disable-next-line typescript/no-unsafe-class-instance-assignment -- Miniflare hands back the runtime's own D1 binding, typed from its copy of workers-types
    db: createDb(await miniflare.getD1Database("DB")),
    mailer: async (message) => {
      sent.push(message);
      await Promise.resolve();
    },
    secret: process.env.BETTER_AUTH_SECRET ?? "",
  });

  await auth.api.sendVerificationOTP({ body: { email, type: "sign-in" } });

  const code = /\b(?<code>\d{6})\b/u.exec(sent[0]?.text ?? "")?.groups?.code;

  if (code === undefined) {
    throw new Error(`No sign-in code was issued for ${email}.`);
  }

  console.log(code);
} finally {
  await miniflare.dispose();
}

import { createDb } from "@repo/db/drizzle-client";
import { D1_DATABASE_ID, LOCAL_STATE } from "@repo/db/local-d1";
import { Miniflare } from "miniflare";

import type { Email } from "../src/email/mailer.ts";
import { createAuth } from "../src/identity/auth.ts";
import { betterAuthSecret } from "./env.ts";

const email = (process.argv[2] ?? "user@vibedgames.com").toLowerCase();

const miniflare = new Miniflare({
  resourcePersistencePath: LOCAL_STATE,
  workers: [
    {
      config: {
        compatibilityDate: "2026-12-16",
        env: { DB: { id: D1_DATABASE_ID, type: "d1" } },
        manifest: {
          mainModule: "index.js",
          modules: {
            "index.js": {
              contents: "export default { fetch: () => new Response(null, { status: 404 }) };",
              type: "esm",
            },
          },
        },
        name: "sign-in-code",
      },
    },
  ],
});

try {
  const sent: Email[] = [];
  const { DB } = await miniflare.getBindings<{ DB: D1Database }>();

  const auth = createAuth({
    baseURL: "http://localhost:5173",
    db: createDb(DB),
    mailer: async (message) => {
      sent.push(message);
      await Promise.resolve();
    },
    secret: betterAuthSecret(),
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

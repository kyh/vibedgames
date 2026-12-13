import type { Config } from "drizzle-kit";

import { localD1File } from "./local-d1.ts";

export default {
  dbCredentials: {
    // WARNING: keep this a getter; a tool that only imports the config (knip) must not need the local D1 to exist.
    get url() {
      return `file:${localD1File()}`;
    },
  },
  dialect: "sqlite",
  schema: ["./src/drizzle-schema-auth.ts", "./src/drizzle-schema.ts"],
} satisfies Config;

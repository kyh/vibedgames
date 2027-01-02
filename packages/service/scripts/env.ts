import { existsSync } from "node:fs";
import path from "node:path";

const ENV_FILE = path.join(import.meta.dirname, "../../../.env");

if (existsSync(ENV_FILE)) {
  process.loadEnvFile(ENV_FILE);
}

/** The secret the dev Worker signs with, or blank when unset. */
export const betterAuthSecret = () => process.env.BETTER_AUTH_SECRET ?? "";

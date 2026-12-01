import path from "node:path";

import { consola } from "consola";
import spawn from "cross-spawn";

import { ASSETS_DIR } from "../../lib/package-root.ts";

/** A runner for one of the Python scripts the CLI ships in `assets/`, through uv. */
export const pythonScript = (file: string) => (argv: readonly string[]) => {
  const result = spawn.sync(
    "uv",
    ["run", "--python", "3.12", "--no-project", path.join(ASSETS_DIR, file), ...argv],
    { env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1" }, stdio: "inherit" },
  );

  if (result.error !== undefined && result.error !== null) {
    consola.error(
      `Couldn't start uv (${result.error.message}). Install it: https://docs.astral.sh/uv/getting-started/installation/`,
    );
    process.exit(1);
  }

  process.exit(result.status ?? 1);
};

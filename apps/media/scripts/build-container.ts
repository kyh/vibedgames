import { existsSync } from "node:fs";
import { cp } from "node:fs/promises";
import path from "node:path";

import { build } from "esbuild";

const cli = path.resolve(import.meta.dirname, "../../cli");
const vg = path.resolve(import.meta.dirname, "../container/dist/vg");

await build({
  banner: {
    js: 'import { createRequire as bannerRequire } from "node:module"; const require = bannerRequire(import.meta.url);',
  },
  bundle: true,
  entryPoints: ["container/server.ts"],
  format: "esm",
  loader: { ".py": "text" },
  outfile: "container/dist/server.mjs",
  platform: "node",
  target: "node22",
});

// WARNING: the tools image runs the built vg CLI for the `tool` recipe; turbo builds it first because media depends on it.
if (!existsSync(path.join(cli, "dist/index.js"))) {
  throw new Error(
    "apps/cli/dist is missing: build the CLI first (pnpm turbo run build --filter=@repo/media...).",
  );
}

await Promise.all(
  ["dist", "assets", "package.json"].map(async (entry) => {
    await cp(path.join(cli, entry), path.join(vg, entry), { recursive: true });
  }),
);

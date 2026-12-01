import { build } from "esbuild";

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

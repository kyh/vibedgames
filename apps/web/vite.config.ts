import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import { cloudflare } from "@cloudflare/vite-plugin";
import viteReact from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

import { mcpApps } from "./mcp-apps/vite-plugin.ts";
import { meshoptWasm } from "./vite/meshopt-wasm.ts";

export default defineConfig({
  plugins: [
    meshoptWasm(),
    cloudflare({
      experimental: { newConfig: { cfBuildOutput: true } },
      viteEnvironment: { name: "ssr" },
    }),
    tanstackStart(),
    viteReact(),
    tailwindcss(),
    mcpApps(),
  ],
  resolve: {
    alias: [
      {
        find: /^ndarray-pixels$/u,
        replacement: fileURLToPath(
          new URL("../../packages/recipes/src/gltf/no-pixels.ts", import.meta.url),
        ),
      },
    ],
  },
});

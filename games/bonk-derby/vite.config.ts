import { defineConfig } from "vite";
import wasm from "vite-plugin-wasm";

export default defineConfig({
  base: "./",
  build: { target: "esnext" },
  optimizeDeps: { exclude: ["@dimforge/rapier3d"] },
  plugins: [wasm()],
  server: { port: 5197 },
});

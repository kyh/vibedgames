import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  server: { port: 5202 },
  build: { rolldownOptions: { input: { rift: "index.html", classic: "classic.html" } } },
  plugins: [
    {
      name: "local-party",
      apply: "serve",
      transformIndexHtml(html) {
        return html.replace("connect-src", "connect-src http://localhost:8787 ws://localhost:8787");
      },
    },
  ],
});

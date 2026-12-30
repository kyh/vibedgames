import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  plugins: [
    {
      name: "paper-rush-animation-lab",
      apply: "serve",
      transformIndexHtml: {
        order: "pre",
        handler(html, { originalUrl }) {
          const url = new URL(originalUrl ?? "/", "http://localhost");

          return url.searchParams.get("viewer") === "1"
            ? html.replace("./src/main.ts", "./src/viewer.ts")
            : html;
        },
      },
    },
  ],
  server: { port: 5199 },
});

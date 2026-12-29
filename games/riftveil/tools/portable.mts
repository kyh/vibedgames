import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const read = (path: string) => readFileSync(`dist/${path}`, "utf-8");
const files = readdirSync("dist/assets");

const find = (prefix: string, ext: string) => {
  const file = files.find((f) => f.startsWith(`${prefix}-`) && f.endsWith(ext));

  if (file === undefined) {
    throw new Error(`Missing ${prefix} chunk (${ext})`);
  }

  return file;
};

const data = (path: string, mime: string) =>
  `data:${mime};base64,${readFileSync(`dist/${path}`).toString("base64")}`;

const resources: Record<string, string> = {};

for (const file of readdirSync("public")) {
  if (file === "cover.png") {
    continue;
  }

  if (file.endsWith("-OFL.txt")) {
    resources[file] = read(file);
  } else if (file.endsWith(".png")) {
    resources[file] = data(file, "image/png");
  } else if (file.endsWith(".webp")) {
    resources[file] = data(file, "image/webp");
  } else if (file.endsWith(".bin")) {
    resources[file] = data(file, "application/octet-stream");
  } else if (file.endsWith(".mp3")) {
    resources[file] = data(file, "audio/mpeg");
  } else {
    throw new Error(`Unexpected public resource ${file}`);
  }
}

const entry = find("index", ".js");

const chunks = files.filter(
  (file) => file.endsWith(".js") && file !== entry && !file.startsWith("viewer"),
);

const embedChunks: (text: string) => string = (text) => {
  let code = text;

  for (const chunk of chunks) {
    if (code.includes(`./${chunk}`)) {
      const embedded = Buffer.from(embedChunks(read(`assets/${chunk}`))).toString("base64");
      code = code.replaceAll(`./${chunk}`, `data:text/javascript;base64,${embedded}`);
    }
  }

  return code;
};

const js = embedChunks(read(`assets/${entry}`)).replaceAll(
  /__vite__mapDeps\(\[[0-9,]+\]\)/gu,
  "[]",
);

let css = read(`assets/${find("index", ".css")}`).replaceAll(
  "/cover.png",
  data("cover.png", "image/png"),
);

for (const font of files.filter((file) => file.endsWith(".woff2"))) {
  css = css.replaceAll(`/assets/${font}`, data(`assets/${font}`, "font/woff2"));
}

const html = read("index.html")
  .replaceAll(/<link rel="modulepreload".*?>/gu, "")
  .replace(
    /<script type="module".*<\/script>/u,
    () =>
      `<script>window.riftFiles=${JSON.stringify(resources)}</script><script type="module">${
        js
      }</script>`,
  )
  .replace(/<link rel="stylesheet".*?>/u, () => `<style>${css}</style>`);

writeFileSync(process.argv[2] ?? "dist/Riftveil.html", html);

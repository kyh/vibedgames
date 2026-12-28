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

  if (file.endsWith(".png")) {
    resources[file] = data(file, "image/png");
  } else if (file.endsWith(".bin")) {
    resources[file] = data(file, "application/octet-stream");
  } else if (file.endsWith(".mp3")) {
    resources[file] = data(file, "audio/mpeg");
  } else {
    throw new Error(`Unexpected public resource ${file}`);
  }
}

const view = find("view", ".js");
const entry = find("index", ".js");
const helpers = files.filter((file) => file.endsWith(".js") && file !== view && file !== entry);

const embedHelper = (text: string) => {
  let code = text;

  for (const helper of helpers) {
    code = code.replaceAll(`./${helper}`, data(`assets/${helper}`, "text/javascript"));
  }

  return code;
};

const moduleUrl = `data:text/javascript;base64,${Buffer.from(
  embedHelper(read(`assets/${view}`)),
).toString("base64")}`;

const js = embedHelper(read(`assets/${entry}`))
  .replace(`./${view}`, moduleUrl)
  .replaceAll(/__vite__mapDeps\(\[[0-9,]+\]\)/gu, "[]");

const css = read(`assets/${find("index", ".css")}`).replaceAll(
  "/cover.png",
  data("cover.png", "image/png"),
);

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

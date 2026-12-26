// Run after vite build. Both module chunks and all runtime media stay local.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
const read = (path) => readFileSync("dist/" + path, "utf8");
const files = readdirSync("dist/assets");
const find = (prefix, ext) => files.find((f) => f.startsWith(prefix + "-") && f.endsWith(ext));
const data = (path, mime) =>
  "data:" + mime + ";base64," + readFileSync("dist/" + path).toString("base64");
const resources = {};
for (let f of readdirSync("public")) {
  resources[f] = data(
    f,
    { png: "image/png", mp3: "audio/mpeg", glb: "model/gltf-binary" }[f.split(".").pop()],
  );
}
const view = find("view", ".js");
const helper = find("asset", ".js");
const embedHelper = (text) =>
  text.replaceAll("./" + helper, data("assets/" + helper, "text/javascript"));
const moduleUrl =
  "data:text/javascript;base64," +
  Buffer.from(embedHelper(read("assets/" + view))).toString("base64");
const js = embedHelper(read("assets/" + find("index", ".js")))
  .replace("./" + view, moduleUrl)
  .replace(/__vite__mapDeps\(\[[0-9,]+\]\)/g, "[]");
const css = read("assets/" + find("index", ".css")).replaceAll(
  "/cover.png",
  resources["cover.png"],
);
delete resources["cover.png"];
const html = read("index.html")
  .replace(/<link rel="modulepreload".*?>/g, "")
  .replace(
    /<script type="module".*<\/script>/,
    () =>
      "<script>window.riftFiles=" +
      JSON.stringify(resources) +
      '</script><script type="module">' +
      js +
      "</script>",
  )
  .replace(/<link rel="stylesheet".*?>/, () => "<style>" + css + "</style>");
writeFileSync(process.argv[2] || "dist/Riftveil.html", html);

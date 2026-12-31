import { randomUUID } from "node:crypto";
import { lstatSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { path } from "./node-path.ts";

import { asJsonArray, asJsonObject, asString, parseJson } from "./json.ts";
import type { JsonValue } from "./json.ts";
import type { Blackboard } from "./state.ts";

const label = (value: JsonValue | undefined) => {
  const text = asString(value)?.trim();

  if (text === undefined || text === "") {
    throw new Error("Board requires title, pitch, source and lesson text.");
  }

  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
};

const renderBoard = (dir: string) => {
  const board = asJsonObject(parseJson(readFileSync(path.join(dir, "board.json"), "utf-8")));

  const samples = asJsonArray(board?.samples) ?? [];

  if (!board || samples.length === 0) {
    throw new Error("board.json needs a nonempty samples array.");
  }

  const cards = samples.map((entry) => {
    const sample = asJsonObject(entry);
    const file = asString(sample?.file) ?? "";

    if (!/^[a-z0-9_-]+\.(?:png|jpe?g|webp|gif|mp4|webm)$/iu.test(file)) {
      throw new Error("Use simple local image or video filenames in board.json.");
    }

    const stat = lstatSync(path.join(dir, file));

    if (!stat.isFile() || !stat.size) {
      throw new Error(`Invalid media file: ${file}`);
    }

    const media = /\.(?:mp4|webm)$/iu.test(file)
      ? `<video controls preload="metadata" src="${file}"></video>`
      : `<img src="${file}" alt="Reference frame">`;

    return `<figure>${media}<figcaption><small>${label(sample?.source)}</small><p>${label(sample?.lesson)}</p></figcaption></figure>`;
  });

  const title = label(board.title);

  const html = `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,interactive-widget=resizes-content">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src file: 'self'; media-src file: 'self'">
<title>${title}</title><style>
body{background:#101418;color:#f0f3ef;font:18px/1.5 system-ui;max-width:1160px;margin:auto;padding:5vw}
small{color:#b2eac7;overflow-wrap:anywhere}h1{font-size:clamp(2rem,6vw,5rem);line-height:1;margin:.4em 0}
main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,360px),1fr));gap:24px;margin-top:3rem}
figure{margin:0;background:#1c2329;border-radius:14px;overflow:hidden}figcaption{padding:20px}
img,video{width:100%;aspect-ratio:16/9;object-fit:contain;background:#090b0d}
</style><small>VIBEDGAMES / CREATIVE DIRECTION</small><h1>${title}</h1>
<p>${label(board.pitch)}</p><main>${cards.join("")}</main></html>`;

  const temp = path.join(dir, `preview-${randomUUID()}.tmp`);
  writeFileSync(temp, html, { flag: "wx" });
  renameSync(temp, path.join(dir, "preview.html"));
};

/**
 * What is missing from the creative director's concept and reference board, or null. Renders the
 * board for the operator to look at.
 */
export const boardProblem = (bb: Blackboard) => {
  try {
    if (!readFileSync(path.join(bb.dir, "concept.md"), "utf-8").trim()) {
      return "concept.md is empty.";
    }

    renderBoard(bb.dir);

    return null;
  } catch (error) {
    return `The concept is incomplete: ${error instanceof Error ? error.message : String(error)}`;
  }
};

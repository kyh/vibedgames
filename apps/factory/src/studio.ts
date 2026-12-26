import { randomUUID } from "node:crypto";
import { lstatSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { path } from "./node-path.ts";

import { z } from "zod";

import type { RoleName } from "./agents.ts";
import { asJsonArray, asJsonObject, asString, parseJson } from "./json.ts";
import type { JsonValue } from "./json.ts";
import type { Blackboard, Phase } from "./state.ts";

export interface StudioSession {
  phase: Phase;
  role: RoleName;
  sessionId: string;
  startedAt: number;
}

export const assignmentForTurn = (
  phase: Phase,
  role: RoleName,
  startedAt: number,
  previous?: StudioSession,
) =>
  previous?.phase === phase && previous.role === role
    ? previous
    : { phase, role, startedAt, sessionId: undefined };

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

const verdictSchema = z.object({ reason: z.string().default(""), release: z.boolean() });

/** What the last playtest decided about releasing the build, or null when it left no readable verdict. */
export const readVerdict = (bb: Blackboard) => {
  try {
    return verdictSchema.parse(JSON.parse(readFileSync(bb.verdict, "utf-8")));
  } catch {
    return null;
  }
};

const isFresh = (file: string, startedAt: number) => {
  const stat = lstatSync(file, { throwIfNoEntry: false });

  return stat !== undefined && stat.isFile() && stat.mtimeMs >= startedAt;
};

export const verifyHandoff = (bb: Blackboard, role: RoleName, startedAt = 0) => {
  const files: Partial<Record<RoleName, string>> = {
    creative: "concept.md",
    designer: "spec.md",
    qa: "playtest.md",
    visual: "visual.md",
  };

  const file = files[role];

  if (file === undefined) {
    return null;
  }

  try {
    const report = path.join(bb.dir, file);
    const stat = lstatSync(report);

    if (!stat.isFile() || stat.mtimeMs < startedAt) {
      return `Expected a new or updated ${file} for this turn.`;
    }

    if (!readFileSync(report, "utf-8").trim()) {
      return `Empty ${file}`;
    }

    if (role === "creative") {
      renderBoard(bb.dir);
    }

    if (role === "qa" && (!isFresh(bb.verdict, startedAt) || readVerdict(bb) === null)) {
      return 'Expected a new verdict.json for this turn: {"release": true or false, "reason": "one sentence"}.';
    }

    return null;
  } catch (error) {
    return `Incomplete ${role} handoff: ${String(error)}`;
  }
};

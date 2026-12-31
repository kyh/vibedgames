import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";

import { slugify } from "../config.ts";
import { path } from "../node-path.ts";

const folder = (dir: string) => path.join(dir, "memory");

const firstLine = (file: string) =>
  readFileSync(file, "utf-8")
    .split("\n")
    .map((line) => line.replace(/^#+\s*/u, "").trim())
    .find((line) => line !== "") ?? "";

/** Adds one fact to a topic's file, which starts with the topic as its heading. */
export const remember = (dir: string, topic: string, fact: string) => {
  const name = slugify(topic);

  if (name === null) {
    return null;
  }

  const file = path.join(folder(dir), `${name}.md`);

  mkdirSync(folder(dir), { recursive: true });

  if (!existsSync(file)) {
    appendFileSync(file, `# ${topic.trim()}\n\n`);
  }

  appendFileSync(file, `- ${fact.replaceAll(/\s*\n\s*/gu, " ").trim()}\n`);

  return `.vgzero/memory/${name}.md`;
};

/** The memory files and what each is about, one line each, or empty when there are none. */
export const memoryIndex = (dir: string) => {
  if (!existsSync(folder(dir))) {
    return "";
  }

  return readdirSync(folder(dir))
    .filter((name) => name.endsWith(".md"))
    .toSorted()
    .map((name) => `- .vgzero/memory/${name}: ${firstLine(path.join(folder(dir), name))}`)
    .join("\n");
};

/** What a role has learned on this game, or empty. */
export const roleMemory = (dir: string, role: string) => {
  const file = path.join(folder(dir), `${role}.md`);

  return existsSync(file) ? readFileSync(file, "utf-8").trim() : "";
};

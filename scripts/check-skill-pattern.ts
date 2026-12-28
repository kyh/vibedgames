import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { SkillRefIssue } from "./check-skill-refs.ts";

const VERBS = new Set([
  "add",
  "animate",
  "ask",
  "balance",
  "critique",
  "deploy",
  "design",
  "direct",
  "distribute",
  "draw",
  "finish",
  "fork",
  "generate",
  "make",
  "pick",
  "playtest",
  "prepare",
  "prompt",
  "read",
  "review",
  "rig",
  "run",
  "set",
  "snap",
  "teach",
  "tell",
  "test",
  "tune",
  "use",
  "write",
]);

const SHARED_SECTIONS = [
  { name: "References", other: /^(?:pointers|reference files|resources|bundled resources)$/iu },
  { name: "Anti-patterns", other: /^anti-?patterns\b/iu },
  {
    name: "Done means",
    other:
      /^(?:quality bar|release gate|when you're done|(?:audit|review|ship|shipping) checklist)\b/iu,
  },
  { name: "Related skills", other: /^(?:see also|related skills|deep modules)\b/iu },
];

const CONTENTS = new Set(["SKILL.md", "modules", "references"]);

const headings = (body: string) => {
  const found: { level: number; text: string }[] = [];
  let fenced = false;

  for (const line of body.split("\n")) {
    if (line.startsWith("```")) {
      fenced = !fenced;
    }

    const groups = fenced ? undefined : /^(?<marks>#{1,2}) (?<text>.+)$/u.exec(line)?.groups;

    if (groups !== undefined) {
      found.push({ level: groups.marks?.length ?? 0, text: groups.text ?? "" });
    }
  }

  return found;
};

const sectionProblems = (sections: string[]) => {
  const problems: string[] = [];

  for (const section of sections) {
    const shared = SHARED_SECTIONS.find(({ other }) => other.test(section));

    if (shared !== undefined && shared.name !== section) {
      problems.push(`section "${section}" is called "${shared.name}"`);
    }
  }

  const ending = ["Done means", "Related skills"].filter((name) => sections.includes(name));

  if (sections.slice(sections.length - ending.length).join(",") !== ending.join(",")) {
    problems.push(`ends with ${ending.map((name) => `"${name}"`).join(", then ")}`);
  }

  return problems;
};

const skillProblems = (name: string, text: string) => {
  const groups = /^---\n(?<front>.*?)\n---\n(?<body>.*)$/su.exec(text)?.groups;

  if (groups === undefined) {
    return ["no frontmatter"];
  }

  const { body = "", front = "" } = groups;
  const keys = [...front.matchAll(/^(?<key>[\w-]+):/gmu)].map((match) => match.groups?.key);
  const all = headings(body);
  const problems: string[] = [];

  if (!VERBS.has(name.split("-")[0] ?? "")) {
    problems.push("name starts with a verb");
  }

  if (keys.join(",") !== "name,description" || !front.startsWith(`name: ${name}\n`)) {
    problems.push("frontmatter is the folder's name, then a description");
  }

  if (!/\bUse (?:for|when)\b/u.test(front)) {
    problems.push('description says "Use when …"');
  }

  if (!body.trimStart().startsWith("# ") || all.filter(({ level }) => level === 1).length !== 1) {
    problems.push("opens with its one # title");
  }

  problems.push(...sectionProblems(all.filter(({ level }) => level === 2).map(({ text: t }) => t)));

  return problems;
};

/** Holds every skill to "The pattern" in skills/README.md. */
export const checkSkillPattern = (root: string) => {
  const skillsRoot = path.join(root, "skills");
  const issues: SkillRefIssue[] = [];

  for (const entry of readdirSync(skillsRoot, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      const dir = path.join(skillsRoot, entry.name);
      const file = path.join(dir, "SKILL.md");

      const problems = existsSync(file)
        ? skillProblems(entry.name, readFileSync(file, "utf-8"))
        : ["no SKILL.md"];

      for (const item of readdirSync(dir)) {
        if (!CONTENTS.has(item)) {
          problems.push(`${item} belongs in references/ or modules/`);
        }
      }

      issues.push(...problems.map((why) => ({ file, ref: entry.name, why })));
    }
  }

  return issues;
};

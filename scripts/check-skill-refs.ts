import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

export interface SkillRefIssue {
  file: string;
  ref: string;
  why: string;
}

export interface SkillRefReport {
  issues: SkillRefIssue[];
  fileCount: number;
}

const DEFAULT_ROOT = path.resolve(import.meta.dirname, "..");

const fileExists = (p: string) => existsSync(p) && statSync(p).isFile();

const linkIssues = (root: string, file: string, text: string) => {
  const dir = path.dirname(file);
  const issues: SkillRefIssue[] = [];

  for (const m of text.matchAll(/\]\((?<link>[^)]+)\)/gu)) {
    const [beforeHash = ""] = (m.groups?.link ?? "").split("#");
    const raw = beforeHash.trim();

    if (!raw || /^(?:https?:|mailto:)/u.test(raw)) {
      continue;
    }

    if (!/\.(?:md|py|ts|js|mjs|json|png|sh)$/u.test(raw)) {
      continue;
    }

    const target = raw.startsWith(".claude/skills/")
      ? path.join(root, raw)
      : path.resolve(dir, raw);

    if (!fileExists(target)) {
      issues.push({ file, ref: raw, why: "link target missing" });
    }
  }

  return issues;
};

const headingsOf = (skillFile: string) =>
  readFileSync(skillFile, "utf-8")
    .split("\n")
    .filter((line) => /^#{2,} /u.test(line))
    .map((line) => line.replace(/^#+ /u, ""));

const sectionIssues = (skillsRoot: string, skills: Set<string>, file: string, text: string) => {
  const issues: SkillRefIssue[] = [];

  for (const [, name = "", cited = ""] of text.matchAll(
    /`(?<name>[a-z0-9-]+)`\s*→\s*(?<cited>"[^"]+"(?:,\s*"[^"]+")*)/gu,
  )) {
    const headings = skills.has(name) ? headingsOf(path.join(skillsRoot, name, "SKILL.md")) : [];

    for (const [ref, section = ""] of cited.matchAll(/"(?<section>[^"]+)"/gu)) {
      const wanted = section.replaceAll(/\s+/gu, " ");

      if (!headings.some((heading) => heading.startsWith(wanted))) {
        issues.push({ file, ref: `${name} → ${ref}`, why: "no section starts with that" });
      }
    }
  }

  return issues;
};

const skillPathIssues = (root: string, skills: Set<string>, file: string, text: string) => {
  const issues: SkillRefIssue[] = [];

  for (const m of text.matchAll(/\.claude\/skills\/(?<name>[a-z0-9-]+)(?<rest>\/[^\s`"')]+)?/gu)) {
    const name = m.groups?.name ?? "";

    if (!skills.has(name)) {
      issues.push({ file, ref: m[0], why: `no such skill "${name}"` });
      continue;
    }

    if (
      m.groups !== undefined &&
      m.groups.rest !== undefined &&
      m.groups.rest !== "" &&
      !existsSync(path.join(root, m[0]))
    ) {
      issues.push({ file, ref: m[0], why: "path under skill missing" });
    }
  }

  return issues;
};

export const checkSkillRefs = (root: string = DEFAULT_ROOT) => {
  const skillsRoot = path.join(root, "skills");

  const skills = new Set(
    readdirSync(skillsRoot, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name),
  );

  const mdFiles: string[] = [];

  const walk = (d: string) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);

      if (e.isDirectory()) {
        walk(p);
      } else if (e.name.endsWith(".md")) {
        mdFiles.push(p);
      }
    }
  };

  walk(skillsRoot);

  const issues: SkillRefIssue[] = [];

  const index = path.join(skillsRoot, "README.md");
  const indexed = new Set<string>();

  for (const file of mdFiles) {
    const text = readFileSync(file, "utf-8");

    if (file === index) {
      for (const row of text.split("\n").filter((line) => line.startsWith("|"))) {
        for (const [ref, name] of row.matchAll(/`(?<name>[a-z0-9-]+)`/gu)) {
          if (name !== undefined) {
            if (!skills.has(name) || indexed.has(name)) {
              issues.push({ file, ref, why: "unknown or duplicate skill in index" });
            }

            indexed.add(name);
          }
        }
      }
    }

    for (const [ref, name, target] of text.matchAll(
      /`(?<name>[a-z0-9-]+)`\s*→\s*`(?<target>references\/[\w.-]+\.md)`/gu,
    )) {
      if (
        name !== undefined &&
        target !== undefined &&
        !fileExists(path.join(skillsRoot, name, target))
      ) {
        issues.push({ file, ref, why: "cross-skill reference missing" });
      }
    }

    issues.push(
      ...linkIssues(root, file, text),
      ...sectionIssues(skillsRoot, skills, file, text),
      ...skillPathIssues(root, skills, file, text),
    );
  }

  for (const ref of skills) {
    if (!indexed.has(ref)) {
      issues.push({ file: index, ref, why: "skill missing from index" });
    }
  }

  return { fileCount: mdFiles.length, issues };
};

/** Pretty-print issues relative to `root`. Returns true when clean. */
export const reportSkillRefs = (result: SkillRefReport, root: string = DEFAULT_ROOT) => {
  if (result.issues.length === 0) {
    console.log(`✓ skill references and pattern OK (${result.fileCount} markdown files checked)`);

    return true;
  }

  console.error(`✗ ${result.issues.length} skill problem(s):\n`);

  for (const i of result.issues) {
    console.error(`  ${i.file.replace(`${root}/`, "")}`);
    console.error(`    ${i.ref}  — ${i.why}`);
  }

  return false;
};

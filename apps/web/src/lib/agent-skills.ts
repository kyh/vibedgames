import { sourceArchive } from "@repo/service/games/source-archive";
import { z } from "zod";

const modules = import.meta.glob<string>("../../../../plugins/*/skills/*/**/*", {
  eager: true,
  import: "default",
  query: "?raw",
});

/** A skill's file other than `SKILL.md`, by its path inside the skill. */
interface AgentSkillFile {
  content: string;
  path: string;
}

/** A YAML frontmatter value as the skills write them: a scalar, or one level of `key: value`. */
type FrontmatterValue = string | { [key: string]: string };

/** A SKILL.md's frontmatter as JSON, as the Skills extension lists it. */
interface Frontmatter {
  [key: string]: FrontmatterValue;
}

export interface AgentSkill {
  name: string;
  description: string;
  content: string;
  files: AgentSkillFile[];
  frontmatter: Frontmatter;
}

const unquote = (raw: string) => {
  const value = raw.trim();

  if (
    value.length >= 2 &&
    ((value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'")))
  ) {
    return value.slice(1, -1);
  }

  return value;
};

const parseFrontmatter = (block: string) => {
  const result: Frontmatter = {};
  let nested: { [key: string]: string } | null = null;

  for (const line of block.split(/\r?\n/u)) {
    const match = /^(?<indent>\s*)(?<key>[\w-]+):(?<value>.*)$/u.exec(line);

    if (!match?.groups) {
      continue;
    }

    const { indent = "", key = "", value = "" } = match.groups;

    if (indent.length > 0) {
      if (nested) {
        nested[key] = unquote(value);
      }

      continue;
    }

    if (value.trim().length === 0) {
      nested = {};
      result[key] = nested;
    } else {
      nested = null;
      result[key] = unquote(value);
    }
  }

  return result;
};

const parseSkill = (content: string) => {
  const match = /^---\r?\n(?<frontmatter>[\s\S]*?)\r?\n---/u.exec(content);
  const block = match?.groups?.frontmatter;

  if (block === undefined) {
    return null;
  }

  const frontmatter = parseFrontmatter(block);

  const required = z
    .looseObject({ description: z.string().min(1), name: z.string().min(1) })
    .safeParse(frontmatter);

  if (!required.success) {
    return null;
  }

  const { description, name } = required.data;

  return { content, description, frontmatter, name };
};

const SKILL_FILE = /\/skills\/(?<dir>[^/]+)\/(?<path>.+)$/u;

const byDir = new Map<string, { content?: string; files: AgentSkillFile[] }>();

for (const [key, content] of Object.entries(modules)) {
  const { dir, path } = SKILL_FILE.exec(key)?.groups ?? {};

  if (dir === undefined || path === undefined) {
    continue;
  }

  const entry = byDir.get(dir) ?? { files: [] };

  if (path === "SKILL.md") {
    entry.content = content;
  } else {
    entry.files.push({ content, path });
  }

  byDir.set(dir, entry);
}

const skillsByName = new Map<string, AgentSkill>();

for (const { content, files } of byDir.values()) {
  const skill = content === undefined ? null : parseSkill(content);

  if (skill) {
    files.sort((a, b) => a.path.localeCompare(b.path));
    skillsByName.set(skill.name, { ...skill, files });
  }
}

export const agentSkills: AgentSkill[] = [...skillsByName.values()].toSorted((a, b) =>
  a.name.localeCompare(b.name),
);

export const getAgentSkill = (name: string) => skillsByName.get(name);

const skillPath = (name: string) => `/.well-known/agent-skills/${encodeURIComponent(name)}`;

interface SkillIndexEntry {
  name: string;
  type: "skill-md" | "archive";
  description: string;
  url: string;
  digest: string;
}

const encodeText = (text: string) => new TextEncoder().encode(text);

const sha256 = async (bytes: Uint8Array<ArrayBuffer>) => {
  const digest = await crypto.subtle.digest("SHA-256", bytes);

  return `sha256:${[...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
};

const archives = new Map<string, Promise<Uint8Array<ArrayBuffer>>>();

/**
 * A multi-file skill's directory as a gzipped tar, `SKILL.md` at its root;
 * null for an unknown skill or one that is `SKILL.md` alone. Dated the epoch
 * so every isolate builds the same bytes the index's digest names.
 */
export const getSkillArchive = async (name: string) => {
  const skill = skillsByName.get(name);

  if (!skill || skill.files.length === 0) {
    return null;
  }

  const cached = archives.get(name);

  if (cached) {
    return await cached;
  }

  const entries = [{ content: skill.content, path: "SKILL.md" }, ...skill.files].map((file) => ({
    path: file.path,
    read: async () => await Promise.resolve(encodeText(file.content)),
  }));

  const archive = sourceArchive(entries, 0);
  archives.set(name, archive);

  return await archive;
};

let indexCache: Promise<SkillIndexEntry[]> | null = null;

/** Build (and memoize) the discovery index entries, with each artifact's digest. */
export const getSkillIndex = async () => {
  indexCache ??= Promise.all(
    agentSkills.map(async (skill) => {
      const archive = await getSkillArchive(skill.name);
      const base = { description: skill.description, name: skill.name };

      return archive
        ? {
            ...base,
            digest: await sha256(archive),
            type: "archive" as const,
            url: `${skillPath(skill.name)}/skill.tar.gz`,
          }
        : {
            ...base,
            digest: await sha256(encodeText(skill.content)),
            type: "skill-md" as const,
            url: `${skillPath(skill.name)}/SKILL.md`,
          };
    }),
  );

  return await indexCache;
};

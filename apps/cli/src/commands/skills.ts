import { parseJson } from "@repo/contract/json";
import { defineCommand } from "citty";
import { consola } from "consola";

import { getBaseUrl } from "../lib/config.ts";
import { isJsonOutput, outputArgs, writeStructured } from "../lib/output.ts";
import { assertKnownFlags } from "../lib/strict-args.ts";
import { isJsonObject, isJsonString } from "../lib/types.ts";
import type { JsonValue } from "../lib/types.ts";

const skillsArgs = {
  file: {
    description:
      "Read a reference, e.g. vg skills use-threejs --file references/gameplay-systems.md.",
    type: "string",
  },
  name: {
    description: "A skill's name; omit to list every skill and what it is for.",
    required: false,
    type: "positional",
  },
  ...outputArgs,
} as const;

const discoveryUrl = (path: string) => new URL(`/.well-known/agent-skills/${path}`, getBaseUrl());

const fetchOrExit = async (url: URL, doing: string) => {
  try {
    return await fetch(url);
  } catch (error) {
    consola.error(`${doing}: ${error instanceof Error ? error.message : String(error)}`);

    return process.exit(1);
  }
};

const summaries = (index: JsonValue) => {
  const skills = isJsonObject(index) ? index.skills : undefined;

  if (!Array.isArray(skills)) {
    return [];
  }

  return skills.flatMap((entry) => {
    if (!isJsonObject(entry) || !isJsonString(entry.name) || !isJsonString(entry.description)) {
      return [];
    }

    return [{ description: entry.description, name: entry.name }];
  });
};

const listSkills = async () => {
  const res = await fetchOrExit(discoveryUrl("index.json"), "Could not list the skills");

  if (!res.ok) {
    consola.error(`Could not list the skills: ${res.status} ${res.statusText}`);
    process.exit(1);
  }

  const index: JsonValue = parseJson(await res.text());

  return summaries(index);
};

export const skillsCommand = defineCommand({
  args: skillsArgs,
  meta: {
    description:
      "List the game-studio skills, or print one's SKILL.md. Same as the skills MCP tool.",
    name: "skills",
  },
  run: async ({ args, rawArgs }) => {
    assertKnownFlags(rawArgs, skillsArgs);

    if (args.name === undefined || args.name === "") {
      if (args.file !== undefined) {
        throw new Error("--file requires a skill name.");
      }

      const skills = await listSkills();

      if (writeStructured({ skills }, args)) {
        return;
      }

      for (const skill of skills) {
        consola.log(`${skill.name}  ${skill.description}`);
      }

      return;
    }

    const name = args.name.trim();

    if (args.file !== undefined && args.file !== "SKILL.md") {
      const { readSkillReference } = await import("../lib/skills-install.ts");
      const content = await readSkillReference(name, args.file);

      if (!writeStructured({ content, file: args.file, name }, args)) {
        process.stdout.write(content);
      }

      return;
    }

    const res = await fetchOrExit(
      discoveryUrl(`${encodeURIComponent(name)}/SKILL.md`),
      `Could not fetch ${name}`,
    );

    if (res.status === 404) {
      consola.error(`No skill "${name}". Run \`vg skills\` to list them.`);
      process.exit(1);
    }

    if (!res.ok) {
      consola.error(`Could not fetch ${name}: ${res.status} ${res.statusText}`);
      process.exit(1);
    }

    const content = await res.text();

    if (isJsonOutput(args) || (args.field !== undefined && args.field !== "")) {
      const listed = await listSkills();
      const summary = listed.find((skill) => skill.name === name);
      writeStructured({ content, description: summary?.description ?? "", name }, args);

      return;
    }

    process.stdout.write(content.endsWith("\n") ? content : `${content}\n`);
  },
});

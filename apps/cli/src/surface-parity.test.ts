import assert from "node:assert/strict";
import { existsSync, globSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import type { CommandDef, Resolvable } from "citty";
import { IMAGE_TOOL_NAMES, IMAGE_TOOLS } from "@repo/contract/asset/image-tools";
import { runInOrder } from "@repo/contract/run-in-order";
import {
  CAPABILITIES,
  inputFields,
  LOCAL_COMMANDS,
  POLLED_FIELDS,
  SHARED_FLAGS,
  toolName,
} from "@repo/contract/surface-parity";

import { OPTIONS as RENDER_THREEJS_OPTIONS } from "./commands/asset/render-threejs.ts";
import { PACKAGE_ROOT } from "./lib/package-root.ts";
import { mainCommand } from "./main-command.ts";

const isLazy = <T>(value: Resolvable<T>): value is (() => T) | (() => Promise<T>) =>
  Object.prototype.toString.call(value).endsWith("Function]");

const resolved = async <T>(value: Resolvable<T>) => await (isLazy(value) ? value() : value);

interface Command {
  name: string;
  flags: string[];
  typed: string[];
}

const commandsIn: (command: CommandDef, words?: readonly string[]) => Promise<Command[]> = async (
  command,
  words = [],
) => {
  const args = await resolved(command.args ?? {});
  const fallback = await resolved(command.default ?? "");
  const subCommands = Object.entries(await resolved(command.subCommands ?? {}));

  const below = await runInOrder(
    subCommands.filter(([word]) => word !== fallback),
    async ([word, sub]) => await commandsIn(await resolved(sub), [...words, word]),
  );

  const own =
    subCommands.length === 0 || fallback !== ""
      ? [
          {
            flags: Object.keys(args),
            name: words.join(" "),
            typed: Object.entries(args).flatMap(([flag, { type }]) =>
              type === "positional" ? [] : [flag],
            ),
          },
        ]
      : [];

  return [...own, ...below.flat()];
};

const commands = await commandsIn(mainCommand);

const names = commands.map(({ name }) => name);

const isUnder = (group: string) => (name: string) => name === group || name.startsWith(`${group} `);

test("every command is a capability `/mcp` is held to, or is local for a written reason", () => {
  const local = Object.keys(LOCAL_COMMANDS);

  assert.deepEqual(
    names.filter(
      (name) => !Object.hasOwn(CAPABILITIES, name) && !local.some((group) => isUnder(group)(name)),
    ),
    [],
    "add each to CAPABILITIES in @repo/contract/surface-parity, or to LOCAL_COMMANDS with the reason",
  );
});

test("every command the surfaces name exists", () => {
  assert.deepEqual(
    Object.keys(CAPABILITIES).filter((name) => !names.includes(name)),
    [],
    "CAPABILITIES names commands vg does not have",
  );
  assert.deepEqual(
    Object.keys(LOCAL_COMMANDS).filter((group) => !names.some(isUnder(group))),
    [],
    "LOCAL_COMMANDS names commands vg does not have",
  );
});

test("the README lists every command beside its tool, and nothing else", () => {
  const readme = readFileSync(path.join(PACKAGE_ROOT, "README.md"), "utf-8");

  const listed = [
    ...readme.matchAll(/^\| `vg (?<command>[^`]+)` +\| (?:`(?<tool>[^`]+)`|—) +\|/gmu),
  ].map(({ groups }) => `${groups?.command} → ${groups?.tool ?? "no tool"}`);

  const expected = [
    ...Object.entries(CAPABILITIES).map(
      ([name, { noTool }]) => `${name} → ${noTool === undefined ? toolName(name) : "no tool"}`,
    ),
    ...Object.keys(LOCAL_COMMANDS).map((name) => `${name} → no tool`),
  ];

  assert.deepEqual(listed.toSorted(), expected.toSorted());
});

const PARSED_FLAGS = new Map([["asset render-threejs", Object.keys(RENDER_THREEJS_OPTIONS)]]);

const SKILLS_ROOT = path.join(PACKAGE_ROOT, "../../skills");

const skillTexts = globSync("**/*.md", { cwd: SKILLS_ROOT }).map((file) => ({
  file,
  text: readFileSync(path.join(SKILLS_ROOT, file), "utf-8").replaceAll(/\\\n\s*/gu, " "),
}));

const codeIn = (text: string) => [
  ...[...text.matchAll(/^ *```[^\n]*\n(?<code>.*?)^ *```/gmsu)].flatMap(
    ({ groups }) => groups?.code?.split("\n") ?? [],
  ),
  ...[...text.replaceAll(/^ *```.*?^ *```/gmsu, "").matchAll(/`(?<code>[^`]+)`/gu)].map(
    ({ groups }) => groups?.code?.replaceAll(/\s+/gu, " ") ?? "",
  ),
];

const vgCallsBarBrowserSteps = (text: string) =>
  codeIn(text)
    .flatMap((code) =>
      [...code.matchAll(/(?<![\w./@-])vg (?<call>[a-z][^|;&#)]*)/gu)].map(
        ({ groups }) => groups?.call?.trim() ?? "",
      ),
    )
    .filter((call) => !/^playtest(?! run\b)/u.test(call));

const commandOf = (call: string) =>
  commands
    .filter(({ name }) => call === name || new RegExp(`^${name}(?![\\w-])`, "u").test(call))
    .toSorted((a, b) => b.name.length - a.name.length)
    .at(0);

const sourceOf = (name: string, call: string) => {
  const [, tool = ""] = name.split(" ");
  const step = call.slice(name.length).trim().split(" ", 1)[0] ?? "";

  const files =
    tool === "rebuild-object"
      ? globSync(`assets/rebuild-object/forge/**/${step.replaceAll("-", "_")}.py`, {
          cwd: PACKAGE_ROOT,
        })
      : [`src/commands/asset/${tool}.ts`, `assets/${tool}.py`];

  return files
    .flatMap((file) => {
      const full = path.join(PACKAGE_ROOT, file);

      return existsSync(full) ? [readFileSync(full, "utf-8")] : [];
    })
    .join("\n");
};

const unknownFlagsIn = (call: string) => {
  const command = commandOf(call);

  if (command === undefined || command.name === "generate run") {
    return [];
  }

  const { name, typed } = command;
  const known = new Set([...(PARSED_FLAGS.get(name) ?? typed), "help"]);
  const source = name.startsWith("asset ") ? sourceOf(name, call) : "";

  return [...call.replaceAll(/"[^"]*"/gu, "").matchAll(/ --(?<flag>[a-z][\w-]*)/gu)].flatMap(
    ({ groups }) => {
      const flag = groups?.flag ?? "";
      const isKnown = known.has(flag) || known.has(flag.replace(/^no-/u, ""));

      return isKnown || source.includes(flag) ? [] : [flag];
    },
  );
};

const OTHER_SPELLINGS = new Set(["chroma-clean mode", "sprite-baseline fix", "sprite-prompt mode"]);

test("every setting an image tool takes is a flag of its command", () => {
  const missing = IMAGE_TOOL_NAMES.flatMap((name) => {
    const source = sourceOf(`asset ${name}`, "");

    return Object.keys(IMAGE_TOOLS[name].input.shape).flatMap((field) => {
      const isFile = /_urls?$/u.test(field) || field === "wait_seconds";
      const known = isFile || OTHER_SPELLINGS.has(`${name} ${field}`);

      return known || source.includes(field.replaceAll("_", "-")) ? [] : [`${name} ${field}`];
    });
  });

  assert.deepEqual(missing, []);
});

test("every vg command and flag the skills name exists", () => {
  const groups = new Set(names.flatMap((name) => name.split(" ").slice(0, -1)));

  const wrong = skillTexts.flatMap(({ file, text }) =>
    vgCallsBarBrowserSteps(text).flatMap((call) => {
      const isCommand = commandOf(call) !== undefined || groups.has(call.replace(/ [<…].*$/u, ""));

      return [
        ...(isCommand ? [] : [`${file}: vg ${call}`]),
        ...unknownFlagsIn(call).map((flag) => `${file}: vg ${call} has no --${flag}`),
      ];
    }),
  );

  assert.deepEqual(wrong, []);
});

test("every tool the skills name exists", () => {
  const tools = Object.entries(CAPABILITIES).flatMap(([name, { noTool }]) =>
    noTool === undefined ? [toolName(name)] : [],
  );

  const groups = new Set(tools.filter((tool) => tool.includes("_")).map((t) => t.split("_", 1)[0]));
  const MODEL_OWN_FIELDS = ["generate_audio", "model_glb", "model_mesh"];

  const fields = new Set([
    ...Object.values(CAPABILITIES).flatMap(inputFields),
    ...MODEL_OWN_FIELDS,
  ]);

  const wrong = skillTexts.flatMap(({ file, text }) =>
    [...text.matchAll(/`(?<tool>[a-z]+_[a-z0-9_]+)`/gu)].flatMap(({ groups: found }) => {
      const tool = found?.tool ?? "";
      const isToolLike = groups.has(tool.split("_", 1)[0]) && !fields.has(tool);

      return isToolLike && !tools.includes(tool) ? [`${file}: ${tool}`] : [];
    }),
  );

  assert.deepEqual(wrong, []);
});

test("every flag is lowercase words joined with dashes", () => {
  assert.deepEqual(
    commands.flatMap(({ name, typed }) =>
      (PARSED_FLAGS.get(name) ?? typed)
        .filter((flag) => !/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(flag))
        .map((flag) => `vg ${name} --${flag}`),
    ),
    [],
  );
});

for (const { flags: declared, name } of commands) {
  const flags = (PARSED_FLAGS.get(name) ?? declared).map((flag) => flag.replaceAll("-", "_"));
  const capability = CAPABILITIES[name];

  if (capability !== undefined) {
    test(`vg ${name} takes the fields its procedure takes, by the same names`, () => {
      const fields = inputFields(capability).filter((field) => !POLLED_FIELDS.has(field));

      assert.deepEqual(
        fields.filter((field) => !flags.includes(field)).toSorted(),
        (capability.noFlag?.names ?? []).toSorted(),
        "fields with no flag, against the ones noFlag explains",
      );
      assert.deepEqual(
        flags.filter((flag) => !fields.includes(flag) && !SHARED_FLAGS.has(flag)).toSorted(),
        (capability.ownFlags?.names ?? []).toSorted(),
        "flags that are no field, against the ones ownFlags explains",
      );
    });
  }
}

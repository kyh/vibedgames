import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import type { CommandDef, Resolvable } from "citty";
import { HOSTED_CHECKS } from "@repo/contract/asset/recipe-schema";
import { runInOrder } from "@repo/contract/run-in-order";
import {
  CAPABILITIES,
  inputFields,
  LOCAL_COMMANDS,
  POLLED_FIELDS,
  SHARED_FLAGS,
  toolName,
} from "@repo/contract/surface-parity";

import { OPTIONS as RENDER_MODEL_OPTIONS } from "./commands/asset/render-model.ts";
import { CHECK_TOOLS } from "./commands/check.ts";
import { PACKAGE_ROOT } from "./lib/package-root.ts";
import { mainCommand } from "./main-command.ts";

const isLazy = <T>(value: Resolvable<T>): value is (() => T) | (() => Promise<T>) =>
  Object.prototype.toString.call(value).endsWith("Function]");

const resolved = async <T>(value: Resolvable<T>) => await (isLazy(value) ? value() : value);

interface Command {
  name: string;
  flags: string[];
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
      ? [{ flags: Object.keys(args), name: words.join(" ") }]
      : [];

  return [...own, ...below.flat()];
};

const commands = await commandsIn(mainCommand);

const localChecks = Object.keys(CHECK_TOOLS)
  .filter((check) => !HOSTED_CHECKS.some((hosted) => hosted === check))
  .map((check) => `check ${check}`);

const names = [...commands.map(({ name }) => name), ...localChecks];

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

const PARSED_FLAGS = new Map([
  [
    "asset render-model",
    Object.keys(RENDER_MODEL_OPTIONS).map((flag) => flag.replaceAll("-", "_")),
  ],
]);

for (const { flags: declared, name } of commands) {
  const flags = PARSED_FLAGS.get(name) ?? declared;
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

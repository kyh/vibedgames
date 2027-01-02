import assert from "node:assert/strict";
import { test } from "node:test";
import { z } from "zod";

import {
  CAPABILITIES,
  inputFields,
  LOCAL_COMMANDS,
  PROCEDURES,
  PROCEDURES_WITHOUT_COMMAND,
} from "./surface-parity.ts";

const SHORTEST_REASON = 20;

const HEADERS = new Set(["content-type"]);

const fieldNames: (node: z.core.JSONSchema.BaseSchema) => string[] = (node) => {
  const within = [
    ...Object.values(node.properties ?? {}),
    ...Object.values(node.$defs ?? {}),
    ...(node.anyOf ?? []),
    ...(node.oneOf ?? []),
    ...(node.allOf ?? []),
    ...(node.prefixItems ?? []),
    ...[node.items ?? []].flat(),
    node.additionalProperties,
  ];

  return [
    ...Object.keys(node.properties ?? {}),
    ...within.flatMap((child) =>
      child === undefined || child === true || child === false ? [] : fieldNames(child),
    ),
  ];
};

test("every procedure has a command, or a written reason it has none", () => {
  const offered = new Set(Object.values(CAPABILITIES).flatMap(({ procedures }) => procedures));
  const excused = new Set(PROCEDURES_WITHOUT_COMMAND.flatMap(({ procedures }) => procedures));

  assert.deepEqual(
    PROCEDURES.filter(([, one]) => !offered.has(one) && !excused.has(one)).map(([name]) => name),
    [],
    "add each to CAPABILITIES, or to PROCEDURES_WITHOUT_COMMAND with the reason",
  );
  assert.deepEqual(
    PROCEDURES.filter(([, one]) => offered.has(one) && excused.has(one)).map(([name]) => name),
    [],
    "these have a command: drop them from PROCEDURES_WITHOUT_COMMAND",
  );
});

test("a capability over several procedures, or none, says what it takes", () => {
  for (const [command, capability] of Object.entries(CAPABILITIES)) {
    assert.ok(
      capability.procedures.length === 1 || capability.input !== undefined,
      `${command} needs an input`,
    );
  }
});

test("each field a command has no flag for is still a field", () => {
  for (const [command, capability] of Object.entries(CAPABILITIES)) {
    const fields = inputFields(capability);
    assert.deepEqual(
      (capability.noFlag?.names ?? []).filter((name) => !fields.includes(name)),
      [],
      `${command}: drop these from noFlag`,
    );
  }
});

test("a procedure is named for its command: `vg blender execute-code` is `blender.executeCode`", () => {
  const paths = new Map(PROCEDURES.map(([path, procedure]) => [procedure, path]));

  const misnamed = Object.entries(CAPABILITIES).flatMap(([command, { procedures }]) => {
    const [only, ...others] = procedures;
    const [group, name] = command.split(" ");

    if (only === undefined || others.length > 0 || name === undefined) {
      return [];
    }

    const expected = `${group}.${name.replaceAll(/-(?<letter>\w)/gu, (_, letter: string) => letter.toUpperCase())}`;
    const actual = paths.get(only) ?? "";

    return actual === expected ? [] : [`${command} → ${actual}`];
  });

  assert.deepEqual(misnamed, ["generate 3d → generate.model3d"]);
});

test("every field a command's procedure takes or answers is lowercase words joined with underscores", () => {
  const misnamed = Object.entries(CAPABILITIES).flatMap(([command, { procedures }]) =>
    procedures.flatMap(({ "~orpc": { inputSchemas, outputSchemas } }) =>
      [
        ...(inputSchemas ?? []).map((schema) => ({ io: "input" as const, schema })),
        ...(outputSchemas ?? []).map((schema) => ({ io: "output" as const, schema })),
      ].flatMap(({ io, schema }) => {
        assert.ok(schema instanceof z.ZodType);

        return fieldNames(z.toJSONSchema(schema, { io, unrepresentable: "any" }))
          .filter((name) => !HEADERS.has(name) && !/^[a-z0-9]+(?:_[a-z0-9]+)*$/u.test(name))
          .map((name) => `${command} ${io}: ${name}`);
      }),
    ),
  );

  assert.deepEqual([...new Set(misnamed)], []);
});

test("each reason is long enough to say something", () => {
  const reasons = [
    ...Object.values(LOCAL_COMMANDS),
    ...PROCEDURES_WITHOUT_COMMAND.map(({ why }) => why),
    ...Object.values(CAPABILITIES).flatMap(({ noFlag, noTool, ownFlags }) => [
      ...(noFlag ? [noFlag.why] : []),
      ...(noTool === undefined ? [] : [noTool]),
      ...(ownFlags ? [ownFlags.why] : []),
    ]),
  ];

  assert.deepEqual(
    reasons.filter((reason) => reason.trim().length < SHORTEST_REASON),
    [],
  );
});

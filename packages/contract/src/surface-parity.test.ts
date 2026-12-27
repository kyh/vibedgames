import assert from "node:assert/strict";
import { test } from "node:test";

import {
  CAPABILITIES,
  inputFields,
  LOCAL_COMMANDS,
  PROCEDURES,
  PROCEDURES_WITHOUT_COMMAND,
} from "./surface-parity.ts";

const SHORTEST_REASON = 20;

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

import type { AnyProcedure, AnySchema } from "@orpc/server";
import { z } from "zod";

import { toolError } from "./mcp-guidance.ts";

const MAX_NAMED = 5;
const MAX_NAME_LENGTH = 64;

const toolArguments = z.record(z.string(), z.unknown());

const namesOf = (schema: AnySchema) => {
  const object = schema instanceof z.ZodPipe ? schema.in : schema;

  if (!(object instanceof z.ZodObject)) {
    return null;
  }

  const { catchall } = object._zod.def;

  return catchall === undefined || catchall instanceof z.ZodNever
    ? Object.keys(object.shape)
    : null;
};

const argumentNames = (procedure: AnyProcedure) => {
  const names = new Set<string>();

  for (const schema of procedure["~orpc"].inputSchemas ?? []) {
    const own = namesOf(schema);

    if (own === null) {
      return null;
    }

    for (const name of own) {
      names.add(name);
    }
  }

  return names;
};

const quoted = (name: string) => JSON.stringify(name.slice(0, MAX_NAME_LENGTH));

const refusal = (unknown: readonly string[], names: ReadonlySet<string>) => {
  const listed = unknown.slice(0, MAX_NAMED).map(quoted).join(", ");
  const more = unknown.length > MAX_NAMED ? ` and ${unknown.length - MAX_NAMED} more` : "";
  const takes = names.size === 0 ? "takes no arguments" : `takes ${[...names].join(", ")}`;

  return `Unknown argument${unknown.length === 1 ? "" : "s"} ${listed}${more}: this tool ${takes}. Nothing ran.`;
};

const retry = (names: ReadonlySet<string>) =>
  names.size === 0
    ? "Call again with no arguments."
    : `Call again with only ${[...names].join(", ")}, checking each against the input schema.`;

/**
 * Refuses a tool call that carries an argument its input schema does not name, before the
 * procedure runs: zod's `z.object` strips unknown keys, so a misspelled or stale argument would
 * otherwise be dropped and the call would run without it. Inputs that are not plain objects, and
 * schemas that take any key, are left to the procedure.
 */
export const refuseUnknownArguments = <T>({
  input,
  next,
  procedure,
}: {
  input: unknown;
  next: () => T;
  procedure: AnyProcedure;
}) => {
  const given = toolArguments.safeParse(input);
  const names = given.success ? argumentNames(procedure) : null;

  if (!given.success || names === null) {
    return next();
  }

  const unknown = Object.keys(given.data).filter((name) => !names.has(name));

  if (unknown.length > 0) {
    throw toolError("BAD_REQUEST", refusal(unknown, names), retry(names));
  }

  return next();
};

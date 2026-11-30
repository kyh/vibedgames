import { z } from "zod";

export const jsonValue = z.json();

export type Json = z.infer<typeof jsonValue>;

export const jsonObject = z.record(z.string(), jsonValue);

export type JsonObject = z.infer<typeof jsonObject>;

export const parseJson = (text: string) => jsonValue.parse(JSON.parse(text));

const schemaNode = z
  .object({
    anyOf: z.array(jsonValue).optional(),
    const: jsonValue.optional(),
    enum: z.array(jsonValue).optional(),
    minimum: z.number().optional(),
    oneOf: z.array(jsonValue).optional(),
    properties: jsonObject.optional(),
    required: z.array(z.string()).optional(),
    type: z.union([z.string(), z.array(z.string())]).optional(),
  })
  .loose();

type SchemaNode = z.infer<typeof schemaNode>;

const isNullSchema = (branch: Json) => schemaNode.safeParse(branch).data?.type === "null";

const exampleOfType = (node: SchemaNode, type: string | undefined) => {
  switch (type ?? "unknown") {
    case "object": {
      const properties = node.properties ?? {};

      return Object.fromEntries(
        (node.required ?? []).map((key) => [key, exampleOf(properties[key])]),
      );
    }

    case "array": {
      return [];
    }

    case "boolean": {
      return false;
    }

    case "integer":
    case "number": {
      return Math.max(0, node.minimum ?? 0);
    }

    case "string": {
      return "eval";
    }

    default: {
      return null;
    }
  }
};

/**
 * The smallest value a JSON Schema accepts: required properties filled in,
 * nullable fields null. The mock answers a tool call with this so a client
 * that validates `structuredContent` against the tool's `outputSchema` takes it.
 */
export const exampleOf: (schema: Json | undefined) => Json = (schema) => {
  const node = schemaNode.safeParse(schema).data;

  if (node === undefined) {
    return null;
  }

  if (node.const !== undefined) {
    return node.const;
  }

  if (node.enum !== undefined) {
    return node.enum[0] ?? null;
  }

  const branches = node.anyOf ?? node.oneOf;

  if (branches !== undefined) {
    return branches.some(isNullSchema) ? null : exampleOf(branches[0]);
  }

  const types = Array.isArray(node.type) ? node.type : [node.type];

  return types.includes("null") ? null : exampleOfType(node, types[0]);
};

import assert from "node:assert/strict";
import { test } from "node:test";
import { McpRegistrar, mcp } from "@orpc/mcp";
import { ORPCError, os } from "@orpc/server";
import { z } from "zod";

import { mcpClient } from "#/test-support/mcp.test-utils.ts";

import { refuseUnknownArguments } from "./mcp-arguments.ts";
import { guidance, guideErrors, toolError } from "./mcp-guidance.ts";

const router = {
  broken: os.meta(mcp.tool({ description: "Throws a plain error." })).handler(() => {
    throw new Error("connection string postgres://secret@db");
  }),
  find: os
    .meta(mcp.tool({ description: "Finds an item by slug." }))
    .input(z.object({ slug: z.string().min(3) }))
    .output(z.object({ guidance, slug: z.string() }))
    .handler(({ input }) => {
      if (input.slug === "gone") {
        throw new ORPCError("NOT_FOUND", { message: "No item gone." });
      }

      if (input.slug === "held") {
        throw toolError("CONFLICT", "Item held is locked.", "Call unlock_item first.");
      }

      return input.slug === "new"
        ? { guidance: "Poll item_status until it reads ready.", slug: input.slug }
        : { slug: input.slug };
    }),
};

const { callTool, listTools } = mcpClient(
  new McpRegistrar(router, { clientInterceptors: [guideErrors, refuseUnknownArguments] }),
);

test("a result's guidance reaches the agent in its structured content and its text", async () => {
  const called = await callTool("find", { slug: "new" });

  assert.equal(called.isError, false);
  assert.deepEqual(called.structured, {
    guidance: "Poll item_status until it reads ready.",
    slug: "new",
  });
  assert.match(called.text, /"guidance":"Poll item_status until it reads ready\."/u);
});

test("a result with nothing to add leaves guidance out", async () => {
  const called = await callTool("find", { slug: "card" });

  assert.deepEqual(called.structured, { slug: "card" });
});

test("the output schema a tool advertises holds guidance", async () => {
  const tools = await listTools();
  const find = tools.find((tool) => tool.name === "find");

  assert.equal(Object.hasOwn(find?.outputSchema?.properties ?? {}, "guidance"), true);
});

test("an error keeps the guidance its handler gave", async () => {
  const { error } = await callTool("find", { slug: "held" });

  assert.equal(error?.code, "CONFLICT");
  assert.equal(error.message, "Item held is locked.");
  assert.equal(error.data?.guidance, "Call unlock_item first.");
});

test("an error without guidance gets its code's default", async () => {
  const { error } = await callTool("find", { slug: "gone" });

  assert.equal(error?.code, "NOT_FOUND");
  assert.equal(error.message, "No item gone.");
  assert.match(error.data?.guidance ?? "", /list or search tool/u);
});

test("a validation failure names each field to fix", async () => {
  const { error } = await callTool("find", { slug: "ab" });

  assert.equal(error?.code, "BAD_REQUEST");
  assert.match(error.data?.guidance ?? "", /^Fix slug \(.+\), then call again\.$/u);
});

test("an unknown argument is refused with the arguments to call again with", async () => {
  const { error } = await callTool("find", { slug: "card", slugg: "card" });

  assert.match(error?.data?.guidance ?? "", /Call again with only slug/u);
});

test("a plain error becomes an internal error that leaks nothing but says what to do", async () => {
  const called = await callTool("broken", {});

  assert.equal(called.error?.code, "INTERNAL_SERVER_ERROR");
  assert.doesNotMatch(called.text, /secret/u);
  assert.match(called.error.data?.guidance ?? "", /Retry once/u);
});

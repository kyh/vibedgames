import assert from "node:assert/strict";
import { after, describe, test } from "node:test";
import type { JsonValue } from "@repo/contract/json";
import { startD1 } from "@repo/service/d1.test-utils";
import { createAuth } from "@repo/service/identity/auth";
import type { ORPCContext } from "@repo/service/orpc";
import { z } from "zod";

import { handleMcpRequest } from "./mcp";

const { close, db } = await startD1();

after(close);

const auth = createAuth({ baseURL: "http://localhost:3000", db, secret: "test-secret" });

const now = new Date(0);

const broke: NonNullable<ORPCContext["session"]> = {
  session: {
    createdAt: now,
    expiresAt: now,
    id: "session-broke",
    ipAddress: null,
    token: "apikey:key-broke",
    updatedAt: now,
    userAgent: null,
    userId: "user_broke",
  },
  user: {
    banned: false,
    createdAt: now,
    email: "broke@vibedgames.local",
    emailVerified: true,
    id: "user_broke",
    name: "Broke",
    role: "user",
    updatedAt: now,
  },
};

const contextFor = async (headers: Headers) =>
  await Promise.resolve<ORPCContext>({
    auth,
    billing: undefined,
    db,
    decision: undefined,
    headers,
    media: { fal: "test-key" },
    oauthScopes: null,
    productionURL: undefined,
    r2: undefined,
    session: broke,
    sendsEmail: false,
    signing: undefined,
  });

const MODERN = "2026-07-28";

const modernMeta = (capabilities: { [key: string]: JsonValue }) => ({
  "io.modelcontextprotocol/clientCapabilities": capabilities,
  "io.modelcontextprotocol/clientInfo": { name: "host", version: "1" },
  "io.modelcontextprotocol/protocolVersion": MODERN,
});

const callGenerateImage = async (version: string, extra: { [key: string]: JsonValue } = {}) => {
  const response = await handleMcpRequest(
    new Request("https://www.vibedgames.com/mcp", {
      body: JSON.stringify({
        id: 1,
        jsonrpc: "2.0",
        method: "tools/call",
        params: { arguments: { prompt: "a knight sprite" }, name: "generate_image", ...extra },
      }),
      headers: {
        accept: "application/json, text/event-stream",
        "content-type": "application/json",
        "mcp-method": "tools/call",
        "mcp-name": "generate_image",
        "mcp-protocol-version": version,
      },
      method: "POST",
    }),
    contextFor,
    [],
    { gallery: "" },
  );

  const text = await response.text();

  const json = text.startsWith("{")
    ? text
    : text
        .split("\n")
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice("data:".length))
        .join("");

  return z.object({ result: z.looseObject({}) }).parse(JSON.parse(json)).result;
};

const refused = z.object({
  content: z.tuple([z.object({ text: z.string().regex(/insufficient_credits/u) })]),
  isError: z.literal(true),
});

const askedForCredits = z.object({
  inputRequests: z.object({
    credits: z.object({
      method: z.literal("elicitation/create"),
      params: z.object({
        message: z.string(),
        mode: z.literal("url"),
        url: z.literal("https://www.vibedgames.com/settings#credits"),
      }),
    }),
  }),
  resultType: z.literal("input_required"),
});

describe("a generation refused for want of credit", () => {
  test("asks a 2026-07-28 host that opens URLs to take the person to add credit", async () => {
    const result = await callGenerateImage(MODERN, {
      _meta: modernMeta({ elicitation: { url: {} } }),
    });

    const asked = askedForCredits.parse(result);
    assert.doesNotMatch(asked.inputRequests.credits.params.message, /insufficient_credits|vg /u);
  });

  test("refuses a host that declares no URL elicitation, with text saying how to add credit", async () => {
    refused.parse(
      await callGenerateImage(MODERN, { _meta: modernMeta({ elicitation: { form: {} } }) }),
    );
  });

  test("asks once: the retry after the person's visit gets the refusal when there is still no credit", async () => {
    refused.parse(
      await callGenerateImage(MODERN, {
        _meta: modernMeta({ elicitation: { url: {} } }),
        inputResponses: { credits: { action: "accept" } },
      }),
    );
  });

  test("keeps the refusal on the 2025 era, which carries no capabilities on a stateless call", async () => {
    refused.parse(await callGenerateImage("2025-11-25"));
  });
});

import assert from "node:assert/strict";
import { after, describe, test } from "node:test";
import { startD1 } from "@repo/service/d1.test-utils";
import { createAuth } from "@repo/service/identity/auth";
import { oauthResources } from "@repo/service/identity/oauth-resources";
import { z } from "zod";

import { resourceMetadataFor } from "./protected-resource-metadata";

const { close, db } = await startD1();

after(close);

const origin = "http://localhost:3000";
const auth = createAuth({ baseURL: origin, db, secret: "test-secret" });
const resources = oauthResources(origin);

const metadata = z.looseObject({
  authorization_servers: z.array(z.string()),
  resource: z.string(),
});

describe("resourceMetadataFor", () => {
  test("describes /mcp/claude as the plugin describes /mcp, under its own identifier", async () => {
    const request = new Request(`${origin}/.well-known/oauth-protected-resource/mcp/claude`);
    const claude = await resourceMetadataFor(request, resources.mcpClaude, auth.handler);

    const mcp = await auth.handler(
      new Request(`${origin}/.well-known/oauth-protected-resource/mcp`),
    );

    assert.strictEqual(claude.status, 200);

    const described = metadata.parse(await claude.json());
    const original = metadata.parse(await mcp.json());

    assert.strictEqual(described.resource, resources.mcpClaude);
    assert.deepStrictEqual({ ...described, resource: original.resource }, original);
  });
});

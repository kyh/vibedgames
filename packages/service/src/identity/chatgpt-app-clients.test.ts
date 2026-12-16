import assert from "node:assert/strict";
import { after, afterEach, before, describe, test } from "node:test";
import { http } from "msw";
import { setupServer } from "msw/node";

import { publicChatGptAppClients } from "./chatgpt-app-clients.ts";
import { fetchClientMetadataResource } from "./cimd-fetch.ts";

const network = setupServer();

before(() => {
  network.listen({ onUnhandledFrame: "error" });
});

afterEach(() => {
  network.resetHandlers();
});

after(() => {
  network.close();
});

const chatGptDocument = (clientId: string) => ({
  client_id: clientId,
  client_name: "ChatGPT",
  jwks_uri: "https://chatgpt.com/oauth/jwks.json",
  redirect_uris: ["https://chatgpt.com/connector/oauth/KFSH34tnt061"],
  token_endpoint_auth_method: "private_key_jwt",
  token_endpoint_auth_methods_supported: ["none", "private_key_jwt"],
});

const serve = (body: ReturnType<typeof chatGptDocument>) => {
  network.use(
    http.get("*", () =>
      Response.json(body, { headers: { "cache-control": "max-age=300", etag: '"v1"' } }),
    ),
  );
};

const fetchDocument = async (url: string) =>
  await publicChatGptAppClients(fetchClientMetadataResource)(url);

describe("publicChatGptAppClients", () => {
  test("registers a per-app client as public and keeps the rest of its document", async () => {
    const url = "https://chatgpt.com/oauth/KFSH34tnt061/client.json";
    serve(chatGptDocument(url));

    const response = await fetchDocument(url);

    assert.deepStrictEqual(await response.json(), {
      ...chatGptDocument(url),
      token_endpoint_auth_method: "none",
    });
    assert.strictEqual(response.headers.get("cache-control"), "max-age=300");
    assert.strictEqual(response.headers.get("etag"), '"v1"');
  });

  test("leaves ChatGPT's stable client on its declared method", async () => {
    const url = "https://chatgpt.com/oauth/client.json";
    serve(chatGptDocument(url));

    const response = await fetchDocument(url);

    assert.deepStrictEqual(await response.json(), chatGptDocument(url));
  });
});

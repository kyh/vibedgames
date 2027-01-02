import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";

import { WebSocketServer } from "ws";

import { MultiplayerClient } from "../src/client.ts";
import type { JsonValue } from "../src/types.ts";
import { isJsonNumber, isJsonObject, parseJson } from "../src/validation.ts";

test("a server that names no host term gets back everything its host holds, and deletes nothing", async () => {
  const server = new WebSocketServer({ host: "127.0.0.1", port: 0 });
  await once(server, "listening");
  const address = server.address();
  assert.ok(address instanceof Object, "the server listens on a port");
  const changes = new EventTarget();
  const heardAfterRedial: JsonValue[] = [];
  const states = [{ boss: "alive" }, { boss: "alive", loot: "sword" }];

  server.on("connection", (socket, request) => {
    const hostId = new URL(request.url ?? "", "http://localhost").searchParams.get("_pk");
    const state = states.shift();
    const sync = { claims: {}, hostId, info: {}, players: {}, state, tick: null, time: 0 };
    const redialed = states.length === 0;

    socket.on("message", (raw) => {
      if (redialed && raw instanceof Buffer) {
        heardAfterRedial.push(parseJson(raw.toString()));
        changes.dispatchEvent(new Event("heard"));
      }
    });
    socket.send(JSON.stringify({ data: sync, type: "sync" }));
  });

  const client = new MultiplayerClient({
    host: `127.0.0.1:${address.port}`,
    party: "vg-server",
    room: "older-server",
  });

  client.subscribe(() => {
    changes.dispatchEvent(new Event(client.connectionStatus));
  });

  try {
    await once(changes, "connected");
    client.dropConnection();
    assert.equal(client.connectionStatus, "reconnecting");
    client.updateSharedState({ score: 2 });
    client.redial();
    await once(changes, "heard");

    const [patch] = heardAfterRedial;
    assert.ok(isJsonObject(patch) && isJsonNumber(patch.n), "the patch is numbered");
    assert.deepEqual(patch, { data: [[["score"], 2]], n: patch.n, type: "state_patch" });
    assert.deepEqual(client.sharedState, { boss: "alive", loot: "sword", score: 2 });
  } finally {
    client.destroy();
    server.close();
  }
});

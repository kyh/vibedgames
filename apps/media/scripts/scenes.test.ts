import { z } from "zod";
import assert from "node:assert/strict";
import { test } from "node:test";
import { build } from "esbuild";
import { Miniflare } from "miniflare";

test("private Blender snapshots survive forks, reject stale writers and restore without overwriting history", async () => {
  const bundle = await build({
    stdin: {
      contents: `
 import {BlenderScenes as Scenes} from "./src/scenes.ts";
 export class BlenderScenes extends Scenes {
 keepInDatabase(id,blob,data){
 const {sql}=this.ctx.storage;
 for(let i=0;i*500000<data.length;i+=1)sql.exec("INSERT INTO chunks VALUES(?,?,?)",blob,i,data.slice(i*500000,(i+1)*500000));
 sql.exec("INSERT INTO chunks VALUES('unfinished',0,?)",data.slice(0,9));
 sql.exec("UPDATE versions SET blob=? WHERE scene=?",blob,id);
 }
 async ring(){await this.alarm();return this.ctx.storage.sql.exec("SELECT COUNT(*) AS left FROM chunks").one().left}
 }
 export default {async fetch(request,env){
 const owner=env.SCENES.getByName(request.headers.get("owner"));
 const id=request.headers.get("scene");
 if(request.method==="PUT"){
 try{return Response.json(await owner.commit(id,0,{bytes:Number(request.headers.get("content-length")),stream:request.body},Number(request.headers.get("deadline"))))}
 catch{return new Response(null,{status:409})}
 }
 if(request.method==="PATCH"){await owner.keepInDatabase(id,"old",new Uint8Array(await request.arrayBuffer()));return new Response()}
 if(request.method==="OPTIONS"){await owner.ring();return new Response(String(await owner.ring()))}
 if(request.method==="GET")return await owner.read(id);
 return await owner.manage(await request.json());
 }}`,
      resolveDir: process.cwd(),
    },
    bundle: true,
    external: ["cloudflare:workers"],
    format: "esm",
    write: false,
  });

  const worker = new Miniflare({
    workers: [
      {
        config: {
          compatibilityDate: "2026-04-12",
          env: {
            GAMES_BUCKET: { type: "r2" },
            SCENES: { exportName: "BlenderScenes", type: "durable-object", worker: "scenes" },
          },
          exports: { BlenderScenes: { storage: "sqlite", type: "durable-object" } },
          manifest: {
            mainModule: "index.js",
            modules: { "index.js": { contents: bundle.outputFiles[0]?.text ?? "", type: "esm" } },
          },
          name: "scenes",
        },
      },
    ],
  });

  const send = async (action: string, scene = "", owner = "alice") =>
    await worker.dispatchFetch("https://media/scenes", {
      method: "POST",
      headers: { owner },
      body: JSON.stringify({
        action,
        session_id: scene,
        revision: action === "restore" ? 0 : undefined,
      }),
    });

  const create = async (action: string, scene = "") => {
    const response = await send(action, scene);
    const result = z.object({ session_id: z.uuid() }).parse(await response.json());

    return result.session_id;
  };

  try {
    const scene = await create("create");
    const data = new Uint8Array(1_200_000);
    data[1_100_000] = 21;

    const save = async (deadline = Date.now() + 60_000) =>
      await worker.dispatchFetch("https://media/scenes", {
        headers: { scene, owner: "alice", deadline: String(deadline) },
        method: "PUT",
        body: data,
      });

    const expired = await save(0);
    assert.equal(expired.status, 409);
    const saved = await save();
    assert.equal(saved.status, 200);
    const stale = await save();
    assert.equal(stale.status, 409);
    const other = await send("resume", scene, "bob");
    assert.equal(other.status, 404);
    const fork = await create("fork", scene);
    const restored = await send("restore", scene);
    assert.deepEqual(await restored.json(), { session_id: scene, revision: 2 });
    await send("delete", scene);

    const bucket = await worker.getR2Bucket("GAMES_BUCKET");

    const stored = async () => {
      const { objects } = await bucket.list();

      return objects.map((object) => object.key);
    };

    const ring = async () => {
      const response = await worker.dispatchFetch("https://media/scenes", {
        headers: { owner: "alice" },
        method: "OPTIONS",
      });

      return await response.text();
    };

    const read = async (id: string) => {
      const response = await worker.dispatchFetch("https://media/scenes", {
        headers: { scene: id, owner: "alice" },
      });

      return new Uint8Array(await response.arrayBuffer());
    };

    assert.deepEqual(await read(fork), data);
    await ring();
    const kept = await stored();
    assert.equal(kept.length, 1);
    await send("delete", fork);
    await ring();
    assert.deepEqual(await stored(), []);

    const old = await create("create");

    await worker.dispatchFetch("https://media/scenes", {
      body: data,
      headers: { scene: old, owner: "alice" },
      method: "PATCH",
    });

    assert.equal(await ring(), "0");
    assert.deepEqual(await stored(), ["scenes/old.blend"]);
    assert.deepEqual(await read(old), data);
  } finally {
    await worker.dispose();
  }
});

import { z } from "zod";
import assert from "node:assert/strict";
import { test } from "node:test";
import { build } from "esbuild";
import { Miniflare } from "miniflare";

const startWorker = async () => {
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
 age(){this.ctx.storage.sql.exec("UPDATE scenes SET used_at=used_at-15*86400000")}
 async makeOld(){
 const {sql}=this.ctx.storage;
 sql.exec("DROP TABLE scenes");
 sql.exec("CREATE TABLE scenes(session_id TEXT PRIMARY KEY,name TEXT,revision INTEGER)");
 sql.exec("INSERT INTO scenes VALUES('old','Old',4)");
 for(let i=0;i<5;i+=1)sql.exec("INSERT INTO versions VALUES('old',?,?)",i,"v"+i);
 await this.ctx.storage.sync();
 this.ctx.abort("restart");
 }
 async ring(){await this.alarm();return this.ctx.storage.sql.exec("SELECT COUNT(*) AS left FROM chunks").one().left}
 }
 export default {async fetch(request,env){
 const owner=env.SCENES.getByName(request.headers.get("owner"));
 const id=request.headers.get("scene");
 if(request.method==="PUT"){
 try{return Response.json(await owner.commit(id,Number(request.headers.get("base")),{bytes:Number(request.headers.get("content-length")),stream:request.body},Number(request.headers.get("deadline"))))}
 catch{return new Response(null,{status:409})}
 }
 if(request.method==="POST"&&id==="age"){await owner.age();return new Response()}
 if(request.method==="POST"&&id==="old"){await owner.makeOld().catch(()=>null);return new Response()}
 if(request.method==="POST"&&id){await owner.exported(id,Number(request.headers.get("revision")));return new Response()}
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

  return new Miniflare({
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
};

test("private Blender snapshots survive forks, reject stale writers and restore without overwriting history", async () => {
  const worker = await startWorker();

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

test("a scene expires 14 days after its last use, once its newest revision is exported", async () => {
  const worker = await startWorker();
  const url = "https://media/scenes";

  const manage = async (action: string, scene?: string) =>
    await worker.dispatchFetch(url, {
      body: JSON.stringify({ action, session_id: scene }),
      headers: { owner: "alice" },
      method: "POST",
    });

  const tell = async (scene: string, revision = 0) =>
    await worker.dispatchFetch(url, {
      headers: { owner: "alice", revision: String(revision), scene },
      method: "POST",
    });

  const ring = async () =>
    await worker.dispatchFetch(url, { headers: { owner: "alice" }, method: "OPTIONS" });

  const make = async () => {
    const response = await manage("create");
    const { session_id: scene } = z.object({ session_id: z.uuid() }).parse(await response.json());

    return scene;
  };

  const makeSaved = async () => {
    const scene = await make();

    await worker.dispatchFetch(url, {
      body: new Uint8Array(9),
      headers: { deadline: String(Date.now() + 60_000), owner: "alice", scene },
      method: "PUT",
    });

    return scene;
  };

  const list = async () => {
    const response = await manage("list");

    return z
      .array(z.object({ expires_at: z.string().nullable(), session_id: z.string() }))
      .parse(await response.json());
  };

  const ids = async () => {
    const scenes = await list();

    return scenes.map((scene) => scene.session_id).toSorted();
  };

  try {
    await make();
    const exported = await makeSaved();
    const editedSince = await makeSaved();
    const unexported = await makeSaved();
    const reopened = await makeSaved();
    await tell(exported, 1);
    await tell(editedSince, 0);
    await tell(reopened, 1);
    await ring();
    const dated = await list();
    assert.equal(dated.length, 5);

    assert.deepEqual(
      dated.filter((scene) => scene.expires_at === null).map((scene) => scene.session_id),
      [unexported, editedSince],
    );

    await tell("age");
    await manage("resume", reopened);
    await ring();
    assert.deepEqual(await ids(), [editedSince, unexported, reopened].toSorted());

    const bucket = await worker.getR2Bucket("GAMES_BUCKET");
    const { objects } = await bucket.list();
    assert.equal(objects.length, 3);

    await tell("old");
    assert.deepEqual(await list(), [{ expires_at: null, session_id: "old" }]);
  } finally {
    await worker.dispose();
  }
});

test("a scene keeps its last 3 revisions, and a file another scene uses", async () => {
  const worker = await startWorker();
  const url = "https://media/scenes";

  const manage = async (action: string, scene?: string, revision?: number) =>
    await worker.dispatchFetch(url, {
      body: JSON.stringify({ action, revision, session_id: scene }),
      headers: { owner: "alice" },
      method: "POST",
    });

  const make = async (action: string, from?: string, revision?: number) => {
    const response = await manage(action, from, revision);
    const { session_id: scene } = z.object({ session_id: z.uuid() }).parse(await response.json());

    return scene;
  };

  const save = async (scene: string, base: number) => {
    const response = await worker.dispatchFetch(url, {
      body: new Uint8Array([base + 1]),
      headers: {
        base: String(base),
        deadline: String(Date.now() + 60_000),
        owner: "alice",
        scene,
      },
      method: "PUT",
    });

    assert.equal(response.status, 200);
  };

  const read = async (scene: string) => {
    const response = await worker.dispatchFetch(url, { headers: { owner: "alice", scene } });

    return [...new Uint8Array(await response.arrayBuffer())];
  };

  const bucket = await worker.getR2Bucket("GAMES_BUCKET");

  const stored = async () => {
    await worker.dispatchFetch(url, { headers: { owner: "alice" }, method: "OPTIONS" });
    const { objects } = await bucket.list();

    return objects.map((object) => object.key);
  };

  try {
    const scene = await make("create");
    await save(scene, 0);
    const fork = await make("fork", scene, 1);
    await save(scene, 1);
    await save(scene, 2);
    await save(scene, 3);
    await save(scene, 4);

    const files = await stored();
    assert.equal(files.length, 4);
    assert.deepEqual(await read(fork), [1]);

    const gone = await manage("restore", scene, 2);
    assert.equal(gone.status, 404);
    const restored = await manage("restore", scene, 3);
    assert.deepEqual(await restored.json(), { revision: 6, session_id: scene });
    assert.deepEqual(await read(scene), [3]);
    assert.deepEqual(await stored(), files);

    await manage("delete", fork);
    await manage("delete", scene);
    assert.deepEqual(await stored(), []);

    for (const name of ["v0", "v1", "v2", "v3", "v4"]) {
      // oxlint-disable-next-line no-await-in-loop -- five small files
      await bucket.put(`scenes/${name}.blend`, name);
    }

    await worker.dispatchFetch(url, {
      headers: { owner: "alice", scene: "old" },
      method: "POST",
    });

    assert.deepEqual(await stored(), ["scenes/v2.blend", "scenes/v3.blend", "scenes/v4.blend"]);
  } finally {
    await worker.dispose();
  }
});

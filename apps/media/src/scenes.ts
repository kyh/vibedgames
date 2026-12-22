import { DurableObject } from "cloudflare:workers";
import type { blenderSessionInput } from "@repo/contract/asset/recipe-schema";
import { MAX_RECIPE_OUTPUT_BYTES } from "@repo/contract/asset/recipe-schema";
import type { z } from "zod";
import { JobFailureError } from "./job-failure.ts";

const missing = () => new Response("Unknown scene or revision.", { status: 404 });
const CHUNK = 512 * 1024;

export class BlenderScenes extends DurableObject<Env> {
  private get sql() {
    return this.ctx.storage.sql;
  }

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql.exec(`
 CREATE TABLE IF NOT EXISTS scenes(session_id TEXT PRIMARY KEY,name TEXT,revision INTEGER);
 CREATE TABLE IF NOT EXISTS versions(scene TEXT,rev INTEGER,blob TEXT,PRIMARY KEY(scene,rev));
 CREATE TABLE IF NOT EXISTS chunks(blob TEXT,idx INTEGER,data BLOB,PRIMARY KEY(blob,idx));`);
  }

  private head(id: string) {
    return this.sql
      .exec<{ revision: number }>("SELECT revision FROM scenes WHERE session_id=?", id)
      .toArray()[0]?.revision;
  }

  private checkpoint(id: string, rev: number) {
    return this.sql
      .exec<{ blob: string }>("SELECT blob FROM versions WHERE scene=? AND rev=?", id, rev)
      .toArray()[0]?.blob;
  }

  private append(id: string, rev: number, blob: string) {
    this.sql.exec("INSERT INTO versions VALUES(?,?,?)", id, rev, blob);
    this.sql.exec("UPDATE scenes SET revision=? WHERE session_id=?", rev, id);

    return { session_id: id, revision: rev };
  }

  manage(input: z.output<typeof blenderSessionInput>) {
    const { action, session_id: id = "" } = input;

    if (action === "list") {
      return Response.json(this.sql.exec("SELECT * FROM scenes ORDER BY rowid DESC").toArray());
    }

    const head = this.head(id);
    const rev = input.revision ?? head ?? 0;
    const blob = this.checkpoint(id, rev);

    if (action !== "create" && (head === undefined || blob === undefined)) {
      return missing();
    }

    if (action === "create" || action === "fork") {
      if (this.sql.exec("SELECT 1 FROM scenes LIMIT 100").toArray().length >= 100) {
        return new Response("Delete an unused scene first.", { status: 400 });
      }

      const key = crypto.randomUUID();
      this.sql.exec("INSERT INTO scenes VALUES(?,?,0)", key, input.name ?? "Untitled");

      return Response.json(this.append(key, 0, action === "create" ? "" : (blob ?? "")));
    }

    if (action === "delete") {
      this.sql.exec("DELETE FROM scenes WHERE session_id=?", id);
      this.sql.exec(
        "DELETE FROM chunks WHERE blob IN (SELECT blob FROM versions WHERE scene=?) AND blob NOT IN (SELECT blob FROM versions WHERE scene<>?)",
        id,
        id,
      );
      this.sql.exec("DELETE FROM versions WHERE scene=?", id);

      return Response.json({ deleted: id });
    }

    if (action === "restore") {
      return Response.json(this.append(id, (head ?? 0) + 1, blob ?? ""));
    }

    return Response.json({ session_id: id, revision: head });
  }

  /** The session's current revision; a caller that expected another is told to resume first. */
  revision(id: string, expected?: number) {
    const revision = this.head(id);

    if (revision === undefined) {
      throw new JobFailureError("Unknown Blender session.");
    }

    if (expected !== undefined && expected !== revision) {
      throw new JobFailureError("Stale Blender revision. Resume and inspect before retrying.");
    }

    return revision;
  }

  read(id: string, expected?: number) {
    const revision = this.revision(id, expected);

    const blob = this.checkpoint(id, revision);

    if (blob === undefined) {
      throw new JobFailureError("Missing scene snapshot.");
    }

    if (!blob) {
      return new Response(null, { headers: { "x-revision": String(revision) } });
    }

    const rows = this.sql.exec<{ data: ArrayBuffer }>(
      "SELECT data FROM chunks WHERE blob=? ORDER BY idx",
      blob,
    );

    return new Response(
      new ReadableStream<Uint8Array>({
        pull(controller) {
          const row = rows.next();

          if (row.done === true) {
            controller.close();
          } else {
            controller.enqueue(new Uint8Array(row.value.data));
          }
        },
      }),
      { headers: { "x-revision": String(revision) } },
    );
  }

  async commit(id: string, base: number, stream: ReadableStream<Uint8Array>, deadline: number) {
    const blob = crypto.randomUUID();
    let total = 0;
    let index = 0;

    try {
      const signal = AbortSignal.timeout(Math.max(0, deadline - Date.now()));
      await stream.pipeTo(
        new WritableStream<Uint8Array>({
          write: (value: Uint8Array) => {
            total += value.length;

            if (total > MAX_RECIPE_OUTPUT_BYTES) {
              throw new JobFailureError("Scene exceeds 64 MiB.");
            }

            for (let i = 0; i < value.length; i += CHUNK) {
              this.sql.exec(
                "INSERT INTO chunks VALUES(?,?,?)",
                blob,
                index,
                value.slice(i, i + CHUNK),
              );
              index += 1;
            }
          },
        }),
        { signal },
      );

      if (Date.now() >= deadline) {
        throw new JobFailureError("Scene edit timed out before commit.");
      }

      if (!total || this.head(id) !== base) {
        throw new JobFailureError(
          "Empty snapshot or concurrent edit. Resume the scene before retrying.",
        );
      }

      return this.append(id, base + 1, blob);
    } catch (error) {
      this.sql.exec("DELETE FROM chunks WHERE blob=?", blob);
      throw error;
    }
  }
}

import { DurableObject } from "cloudflare:workers";
import type { blenderSessionInput } from "@repo/contract/asset/recipe-schema";
import { KEEP_DAYS, KEEP_REVISIONS } from "@repo/contract/keep-days";
import { runInOrder } from "@repo/contract/run-in-order";
import type { z } from "zod";
import { JobFailureError } from "./job-failure.ts";

const KEEP_MS = KEEP_DAYS * 24 * 60 * 60 * 1000;

const MAX_SCENES = 300;

const GONE = `A scene is deleted ${KEEP_DAYS} days after its last use once its newest revision is exported.`;

const FINISHED =
  "(exported=revision OR ''=(SELECT blob FROM versions WHERE scene=session_id AND rev=revision))";

const missing = () =>
  new Response(
    `Unknown scene or revision. A scene keeps its last ${KEEP_REVISIONS} revisions. ${GONE}`,
    { status: 404 },
  );

const keyOf = (blob: string) => `scenes/${blob}.blend`;

const R2_DELETE_LIMIT = 1000;

const DROPPED = "";

/**
 * One owner's scenes: the last `KEEP_REVISIONS` of each. The saved files are in R2. Those of before 2027 are
 * still in `chunks`, from where an alarm moves them, one each time it rings. The alarm also deletes
 * the files that `versions` lists under no scene, and rings again when that fails. A full database
 * takes no new table, so this uses the ones that are there. Last, it deletes the finished scenes
 * nobody has used for `KEEP_DAYS`: making, opening, running a job on or restoring one counts as use.
 * A scene is finished when it has no work to lose: its newest revision was exported whole, or nothing
 * was ever made in it. One from before `used_at` starts its days now, and counts as never exported.
 */
export class BlenderScenes extends DurableObject<Env> {
  private readonly moves = new Map<string, Promise<void>>();

  private get sql() {
    return this.ctx.storage.sql;
  }

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql.exec(`
 CREATE TABLE IF NOT EXISTS scenes(session_id TEXT PRIMARY KEY,name TEXT,revision INTEGER,used_at INTEGER,exported INTEGER);
 CREATE TABLE IF NOT EXISTS versions(scene TEXT,rev INTEGER,blob TEXT,PRIMARY KEY(scene,rev));
 CREATE TABLE IF NOT EXISTS chunks(blob TEXT,idx INTEGER,data BLOB,PRIMARY KEY(blob,idx));`);

    this.dateOldScenes();

    void ctx.blockConcurrencyWhile(async () => {
      await this.prune().catch(() => null);
    });
  }

  private dateOldScenes() {
    const dated = this.sql
      .exec("SELECT 1 FROM pragma_table_info('scenes') WHERE name='used_at'")
      .toArray();

    if (dated.length === 0) {
      this.sql.exec("ALTER TABLE scenes ADD COLUMN used_at INTEGER");
      this.sql.exec("ALTER TABLE scenes ADD COLUMN exported INTEGER");
      this.sql.exec("UPDATE scenes SET used_at=?", Date.now());
    }
  }

  private async schedule() {
    const { used } = this.sql
      .exec<{ used: number | null }>(`SELECT MIN(used_at) AS used FROM scenes WHERE ${FINISHED}`)
      .one();

    if (this.dropped().length > 0 || this.oldest() !== undefined) {
      await this.ctx.storage.setAlarm(Date.now());
    } else if (used !== null) {
      await this.ctx.storage.setAlarm(used + KEEP_MS);
    }
  }

  override async alarm() {
    const dropped = this.dropped();
    const blob = this.oldest();

    if (dropped.length > 0) {
      await this.env.GAMES_BUCKET.delete(dropped.map(keyOf));

      for (const gone of dropped) {
        this.sql.exec("DELETE FROM versions WHERE scene=? AND blob=?", DROPPED, gone);
      }
    }

    if (blob !== undefined) {
      await this.moveOut(blob);
    }

    await this.expire();
    await this.schedule();
  }

  private async expire() {
    const unused = this.sql
      .exec<{ id: string }>(
        `SELECT session_id AS id FROM scenes WHERE used_at<=? AND ${FINISHED}`,
        Date.now() - KEEP_MS,
      )
      .toArray();

    await runInOrder(unused, async ({ id }) => {
      await this.remove(id);
    });
  }

  private async remove(id: string) {
    const blobs = this.sql
      .exec<{ blob: string }>(
        "SELECT DISTINCT blob FROM versions WHERE scene=? AND blob<>'' AND blob NOT IN (SELECT blob FROM versions WHERE scene<>?)",
        id,
        id,
      )
      .toArray()
      .map((version) => version.blob);

    this.sql.exec("DELETE FROM scenes WHERE session_id=?", id);
    this.sql.exec("DELETE FROM versions WHERE scene=?", id);
    await this.drop(blobs);
  }

  private async prune() {
    const old = "scene=? AND rev<=?";

    const blobs = this.sql
      .exec<{ id: string; rev: number }>(
        "SELECT session_id AS id,revision-? AS rev FROM scenes WHERE revision>=?",
        KEEP_REVISIONS,
        KEEP_REVISIONS,
      )
      .toArray()
      .flatMap(({ id, rev }) => {
        const stale = this.sql
          .exec<{ blob: string }>(`SELECT blob FROM versions WHERE ${old}`, id, rev)
          .toArray();

        this.sql.exec(`DELETE FROM versions WHERE ${old}`, id, rev);

        return stale.map((version) => version.blob);
      });

    await this.drop([...new Set(blobs)].filter((blob) => blob !== "" && !this.used(blob)));
  }

  /** Records that a revision left whole as a file, which lets the scene expire while it is the newest. */
  async exported(id: string, rev: number) {
    this.sql.exec("UPDATE scenes SET exported=? WHERE session_id=?", rev, id);
    await this.schedule();
  }

  private use(id: string) {
    this.sql.exec("UPDATE scenes SET used_at=? WHERE session_id=?", Date.now(), id);
  }

  private dropped() {
    return this.sql
      .exec<{ blob: string }>(
        "SELECT blob FROM versions WHERE scene=? LIMIT ?",
        DROPPED,
        R2_DELETE_LIMIT,
      )
      .toArray()
      .map((row) => row.blob);
  }

  private async drop(blobs: readonly string[]) {
    for (const blob of blobs) {
      this.sql.exec("DELETE FROM chunks WHERE blob=?", blob);
      this.sql.exec(
        "INSERT INTO versions SELECT ?,COALESCE(MAX(rev),0)+1,? FROM versions WHERE scene=?",
        DROPPED,
        blob,
        DROPPED,
      );
    }

    await this.schedule();
  }

  private oldest() {
    return this.sql.exec<{ blob: string }>("SELECT blob FROM chunks LIMIT 1").toArray()[0]?.blob;
  }

  private used(blob: string) {
    return (
      this.sql
        .exec("SELECT 1 FROM versions WHERE blob=? AND scene<>? LIMIT 1", blob, DROPPED)
        .toArray().length > 0
    );
  }

  private async moveOut(blob: string) {
    const move = this.moves.get(blob) ?? this.move(blob);
    this.moves.set(blob, move);

    try {
      await move;
    } finally {
      this.moves.delete(blob);
    }
  }

  private async move(blob: string) {
    const { bytes } = this.sql
      .exec<{ bytes: number | null }>(
        "SELECT SUM(LENGTH(data)) AS bytes FROM chunks WHERE blob=?",
        blob,
      )
      .one();

    if (bytes === null) {
      return;
    }

    if (!this.used(blob)) {
      this.sql.exec("DELETE FROM chunks WHERE blob=?", blob);

      return;
    }

    const rows = this.sql.exec<{ data: ArrayBuffer }>(
      "SELECT data FROM chunks WHERE blob=? ORDER BY idx",
      blob,
    );

    const data = new ReadableStream<Uint8Array>({
      pull(controller) {
        const row = rows.next();

        if (row.done === true) {
          controller.close();
        } else {
          controller.enqueue(new Uint8Array(row.value.data));
        }
      },
    });

    await this.env.GAMES_BUCKET.put(keyOf(blob), data.pipeThrough(new FixedLengthStream(bytes)));

    this.sql.exec("DELETE FROM chunks WHERE blob=?", blob);

    if (!this.used(blob)) {
      await this.drop([blob]);
    }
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

  async manage(input: z.output<typeof blenderSessionInput>) {
    const { action, session_id: id = "" } = input;

    if (action === "list") {
      const scenes = this.sql.exec<{
        finished: number;
        name: string;
        revision: number;
        session_id: string;
        used_at: number;
      }>(
        `SELECT session_id,name,revision,used_at,${FINISHED} AS finished FROM scenes ORDER BY rowid DESC`,
      );

      return Response.json(
        Array.from(scenes, ({ finished, used_at: used, ...scene }) => ({
          ...scene,
          expires_at: finished === 1 ? new Date(used + KEEP_MS).toISOString() : null,
        })),
      );
    }

    const head = this.head(id);
    const rev = input.revision ?? head ?? 0;
    const blob = this.checkpoint(id, rev);

    if (action !== "create" && (head === undefined || blob === undefined)) {
      return missing();
    }

    if (action === "create" || action === "fork") {
      const { scenes } = this.sql
        .exec<{ scenes: number }>("SELECT COUNT(*) AS scenes FROM scenes")
        .one();

      if (scenes >= MAX_SCENES) {
        return new Response(
          `This account has ${MAX_SCENES} scenes, the most it can hold, so the arguments are fine. Ask the person which scene to delete, or build in Blender on this computer (blender skill, references/local.md).`,
          { status: 400 },
        );
      }

      const key = crypto.randomUUID();

      this.sql.exec(
        "INSERT INTO scenes(session_id,name,revision,used_at) VALUES(?,?,0,?)",
        key,
        input.name ?? "Untitled",
        Date.now(),
      );

      const made = this.append(key, 0, action === "create" ? "" : (blob ?? ""));
      await this.schedule();

      return Response.json(made);
    }

    if (action === "delete") {
      await this.remove(id);

      return Response.json({ deleted: id });
    }

    this.use(id);

    if (action === "restore") {
      const restored = this.append(id, (head ?? 0) + 1, blob ?? "");
      await this.prune();

      return Response.json(restored);
    }

    return Response.json({ session_id: id, revision: head });
  }

  /** The session's current revision; a caller that expected another is told to resume first. */
  revision(id: string, expected?: number) {
    const revision = this.head(id);

    if (revision === undefined) {
      throw new JobFailureError(`Unknown Blender session. ${GONE}`);
    }

    this.use(id);

    if (expected !== undefined && expected !== revision) {
      throw new JobFailureError("Stale Blender revision. Resume and inspect before retrying.");
    }

    return revision;
  }

  async read(id: string, expected?: number) {
    const revision = this.revision(id, expected);

    const blob = this.checkpoint(id, revision);

    if (blob === undefined) {
      throw new JobFailureError("Missing scene snapshot.");
    }

    if (!blob) {
      return new Response(null, { headers: { "x-revision": String(revision) } });
    }

    await this.moveOut(blob);
    const saved = await this.env.GAMES_BUCKET.get(keyOf(blob));

    if (saved === null) {
      throw new JobFailureError("Missing scene snapshot.");
    }

    return new Response(saved.body, { headers: { "x-revision": String(revision) } });
  }

  async commit(
    id: string,
    base: number,
    snapshot: { bytes: number; stream: ReadableStream<Uint8Array> },
    deadline: number,
  ) {
    const saved = await this.save(id, base, snapshot, deadline);
    await this.prune().catch(() => null);

    return saved;
  }

  private async save(...[id, base, snapshot, deadline]: Parameters<BlenderScenes["commit"]>) {
    const blob = crypto.randomUUID();
    const signal = AbortSignal.timeout(Math.max(0, deadline - Date.now()));

    try {
      await this.env.GAMES_BUCKET.put(
        keyOf(blob),
        snapshot.stream.pipeThrough(new FixedLengthStream(snapshot.bytes), { signal }),
      );

      if (Date.now() >= deadline) {
        throw new JobFailureError("Scene edit timed out before commit.");
      }

      if (snapshot.bytes === 0 || this.head(id) !== base) {
        throw new JobFailureError(
          "Empty snapshot or concurrent edit. Resume the scene before retrying.",
        );
      }

      return this.append(id, base + 1, blob);
    } catch (error) {
      await this.env.GAMES_BUCKET.delete(keyOf(blob));
      throw error;
    }
  }
}

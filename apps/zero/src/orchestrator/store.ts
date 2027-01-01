import { existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

import { z } from "zod";

import { CRITICS } from "../agents.ts";
import { path } from "../node-path.ts";

const ROLE_NAMES = [
  "visual",
  "designer",
  "engineer",
  "artist",
  "sound",
  "skeptic",
  "player",
  "look",
  "feel",
  "qa",
  "shipper",
] as const;

const THREAD_STATES = ["queued", "working", "landing", "idle", "failed", "resolved"] as const;

const threadSchema = z.object({
  build: z.string(),
  cost: z.number(),
  created: z.string(),
  failures: z.number(),
  fixes: z.number(),
  folder: z.string(),
  goal: z.string(),
  id: z.number(),
  role: z.enum(ROLE_NAMES),
  session: z.string(),
  started: z.string(),
  state: z.enum(THREAD_STATES),
  stop: z.number(),
  title: z.string(),
  tokens: z.number(),
  turns: z.number(),
  updated: z.string(),
});

/**
 * One agent with one goal. `folder` is its worktree, or the game folder when it has none, and
 * `build` the commit or revision its current turn works from. `session` is what its next turn
 * resumes, empty for a new one. `failures` counts turns in a row that ended in an error, and
 * `fixes` those whose work Zero sent back for a conflict or a red build. `stop` is set once someone
 * asked to cut its turn short: messages with a lower id are dropped, later ones still count.
 */
export type Thread = z.infer<typeof threadSchema>;

export type ThreadState = Thread["state"];

const messageSchema = z.object({
  at: z.string(),
  author: z.enum(["user", "zero", "thread", "system"]),
  body: z.string(),
  id: z.number(),
  read: z.number(),
  thread: z.number(),
});

/**
 * One message. In the main conversation, `zero` speaks to the user and the rest to Zero. In a
 * thread, `thread` reports to Zero and the rest speak to the thread. `read` is 1 once whoever it
 * is for has finished a turn that had it. `thread` is 0 in the main conversation.
 */
export type Message = z.infer<typeof messageSchema>;

const verdictSchema = z.object({
  at: z.string(),
  blockers: z.number(),
  build: z.string(),
  id: z.number(),
  passed: z.number(),
  reason: z.string(),
  role: z.enum(ROLE_NAMES),
  scores: z.string(),
  state: z.enum(THREAD_STATES),
  thread: z.number(),
});

/** What one critic made of one build. `role` and `state` are those of the critic's thread. */
export type Verdict = z.infer<typeof verdictSchema>;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;
CREATE TABLE IF NOT EXISTS threads (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  role TEXT NOT NULL,
  goal TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'queued',
  session TEXT NOT NULL DEFAULT '',
  build TEXT NOT NULL DEFAULT '',
  folder TEXT NOT NULL DEFAULT '',
  failures INTEGER NOT NULL DEFAULT 0,
  fixes INTEGER NOT NULL DEFAULT 0,
  stop INTEGER NOT NULL DEFAULT 0,
  cost REAL NOT NULL DEFAULT 0,
  tokens INTEGER NOT NULL DEFAULT 0,
  turns INTEGER NOT NULL DEFAULT 0,
  started TEXT NOT NULL DEFAULT '',
  created TEXT NOT NULL,
  updated TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY,
  at TEXT NOT NULL,
  thread INTEGER NOT NULL,
  author TEXT NOT NULL,
  body TEXT NOT NULL,
  read INTEGER NOT NULL DEFAULT 0
) STRICT;
CREATE INDEX IF NOT EXISTS messages_by_thread ON messages (thread, id);
CREATE INDEX IF NOT EXISTS messages_unread ON messages (id) WHERE read = 0;
CREATE TABLE IF NOT EXISTS verdicts (
  id INTEGER PRIMARY KEY,
  at TEXT NOT NULL,
  thread INTEGER NOT NULL,
  build TEXT NOT NULL,
  passed INTEGER NOT NULL,
  scores TEXT NOT NULL,
  blockers INTEGER NOT NULL,
  reason TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS turns (
  id INTEGER PRIMARY KEY,
  thread INTEGER NOT NULL,
  role TEXT NOT NULL,
  started TEXT NOT NULL,
  ended TEXT NOT NULL,
  ok INTEGER NOT NULL,
  cost REAL NOT NULL,
  tokens INTEGER NOT NULL,
  detail TEXT NOT NULL
) STRICT;
`;

const FOR_ZERO =
  "((thread = 0 AND author IN ('user', 'system')) OR (thread > 0 AND author = 'thread'))";

const now = () => new Date().toISOString();

type ThreadPatch = Partial<Omit<Thread, "id" | "created" | "updated">>;

const storeFile = (dir: string) => path.join(dir, "zero.db");

/** Whether the orchestrator has ever run this game. */
export const hasStore = (dir: string) => existsSync(storeFile(dir));

/**
 * Opens a game's records: its conversation, threads, playtest scores and turns. Zero opens them
 * before any agent runs, since two processes that create them at once lock each other out. After
 * that any number of processes can read and write.
 *
 * `messages` answers with the last `limit`, oldest first. `unreadForZero` is what the orchestrator
 * has not dealt with: the user's words, thread reports and notices. `updateThread` with `from`
 * changes a thread only while it is in one of those states, and answers whether it did. `verdicts`
 * has every critic's, oldest first. `version`
 * changes whenever this process or another one writes. `addSessionTokens` takes a session's tokens
 * so far and answers with those it had not counted yet.
 */
export const openStore = (dir: string) => {
  const db = new DatabaseSync(storeFile(dir), { timeout: 10_000 });

  db.exec("PRAGMA journal_mode = WAL");
  db.exec(SCHEMA);
  db.exec("UPDATE threads SET role = 'designer' WHERE role = 'creative'");

  const lastId = () =>
    z.object({ id: z.number() }).parse(db.prepare("SELECT last_insert_rowid() AS id").get()).id;

  const thread = (id: number) => {
    const row = db.prepare("SELECT * FROM threads WHERE id = ?").get(id);

    return row === undefined ? null : threadSchema.parse(row);
  };

  const meta = (key: string) => {
    const row = db.prepare("SELECT value FROM meta WHERE key = ?").get(key);

    return row === undefined ? "" : z.object({ value: z.string() }).parse(row).value;
  };

  const setMeta = (key: string, value: string) => {
    db.prepare(
      "INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
    ).run(key, value);
  };

  return {
    askToStop: (id: number) => {
      const { next } = z
        .object({ next: z.number() })
        .parse(db.prepare("SELECT COALESCE(MAX(id), 0) + 1 AS next FROM messages").get());

      db.prepare("UPDATE threads SET stop = ? WHERE id = ?").run(next, id);
    },
    addMessage: (message: Pick<Message, "author" | "body" | "thread">) => {
      db.prepare("INSERT INTO messages (at, thread, author, body) VALUES (?, ?, ?, ?)").run(
        now(),
        message.thread,
        message.author,
        message.body,
      );
    },
    addThread: ({
      build = "",
      goal,
      role,
      title,
    }: Pick<Thread, "goal" | "role" | "title"> & { build?: string }) => {
      const at = now();

      db.prepare(
        "INSERT INTO threads (title, role, goal, build, created, updated) VALUES (?, ?, ?, ?, ?, ?)",
      ).run(title, role, goal, build, at, at);

      return lastId();
    },
    addSessionTokens: (session: string, total: number) => {
      const key = `tokens/${session}`;
      const before = Number(meta(key) || "0");

      setMeta(key, String(total));

      return Math.max(0, total - before);
    },
    addTurn: (turn: {
      cost: number;
      detail: string;
      ok: boolean;
      role: string;
      started: string;
      thread: number;
      tokens: number;
    }) => {
      db.prepare(
        "INSERT INTO turns (thread, role, started, ended, ok, cost, tokens, detail) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      ).run(
        turn.thread,
        turn.role,
        turn.started,
        now(),
        turn.ok ? 1 : 0,
        turn.cost,
        turn.tokens,
        turn.detail,
      );
    },
    turnsSince: (at: string) =>
      z
        .object({ n: z.number() })
        .parse(
          db
            .prepare(
              "SELECT count(*) AS n FROM turns WHERE thread > 0 AND ended >= ? AND role NOT IN (SELECT value FROM json_each(?))",
            )
            .get(at, JSON.stringify(Object.keys(CRITICS))),
        ).n,
    addVerdict: (verdict: Omit<Verdict, "at" | "id" | "role" | "state">) => {
      db.prepare(
        "INSERT INTO verdicts (at, thread, build, passed, scores, blockers, reason) VALUES (?, ?, ?, ?, ?, ?, ?)",
      ).run(
        now(),
        verdict.thread,
        verdict.build,
        verdict.passed,
        verdict.scores,
        verdict.blockers,
        verdict.reason,
      );
    },
    close: () => {
      db.close();
    },
    markRead: (messages: readonly Message[]) => {
      const update = db.prepare("UPDATE messages SET read = 1 WHERE id = ?");

      for (const { id } of messages) {
        update.run(id);
      }
    },
    messages: (id: number, limit: number) =>
      z
        .array(messageSchema)
        .parse(
          db
            .prepare(
              "SELECT * FROM (SELECT * FROM messages WHERE thread = ? ORDER BY id DESC LIMIT ?) ORDER BY id",
            )
            .all(id, limit),
        ),
    meta,
    setMeta,
    thread,
    threads: () =>
      z.array(threadSchema).parse(db.prepare("SELECT * FROM threads ORDER BY id").all()),
    unreadForZero: () =>
      z
        .array(messageSchema)
        .parse(
          db.prepare(`SELECT * FROM messages WHERE read = 0 AND ${FOR_ZERO} ORDER BY id`).all(),
        ),
    unreadInThread: (id: number) =>
      z
        .array(messageSchema)
        .parse(
          db
            .prepare(
              "SELECT * FROM messages WHERE read = 0 AND thread = ? AND author <> 'thread' ORDER BY id",
            )
            .all(id),
        ),
    updateThread: (
      id: number,
      patch: ThreadPatch,
      from: readonly ThreadState[] = THREAD_STATES,
    ) => {
      const entries = Object.entries(patch);

      const { changes } = db
        .prepare(
          `UPDATE threads SET ${entries.map(([key]) => `${key} = ?`).join(", ")}, updated = ?
           WHERE id = ? AND state IN (${from.map(() => "?").join(", ")})`,
        )
        .run(...entries.map(([, value]) => value), now(), id, ...from);

      return Number(changes) > 0;
    },
    verdicts: () =>
      z
        .array(verdictSchema)
        .parse(
          db
            .prepare(
              "SELECT verdicts.*, threads.role, threads.state FROM verdicts JOIN threads ON threads.id = verdicts.thread ORDER BY verdicts.id",
            )
            .all(),
        ),
    version: () => {
      const mine = z
        .object({ n: z.number() })
        .parse(db.prepare("SELECT total_changes() AS n").get());

      const others = z
        .object({ data_version: z.number() })
        .parse(db.prepare("PRAGMA data_version").get());

      return `${mine.n}/${others.data_version}`;
    },
  };
};

export type Store = ReturnType<typeof openStore>;

import assert from "node:assert/strict";
import { after, beforeEach, describe, test } from "node:test";
import type { JsonValue } from "@repo/contract/json";
import { REFERENCE_CLIP_FILES } from "@repo/contract/asset/recipe-schema";
import { generation, referenceClip, referenceEffect } from "@repo/db/drizzle-schema";
import { user } from "@repo/db/drizzle-schema-auth";
import { call } from "@orpc/server";
import { z } from "zod";

import type { ORPCContext } from "../orpc.ts";
import type { UpstreamReply, UpstreamRequest } from "../upstream.test-utils.ts";
import { startD1 } from "../d1.test-utils.ts";
import { createAuth } from "../identity/auth.ts";
import { API_KEY_SESSION_PREFIX } from "../identity/api-key.ts";
import { startUpstream } from "../upstream.test-utils.ts";
import { referenceMediaKey } from "./reference-media.ts";
import { referencesRouter } from "./references-router.ts";

const d1 = await startD1();

after(d1.close);

const { bucket, db } = d1;

const FILES = Object.values(REFERENCE_CLIP_FILES);
const VIDEO = "https://v3.fal.media/files/swing.mp4";

const sheet = (start_ms: number) => ({ columns: 5, frames: 20, rows: 4, start_ms, step_ms: 33.33 });

const CUT = {
  duration_ms: 2000,
  fps: 60,
  height: 720,
  moment: sheet(800),
  overview: sheet(0),
  width: 1280,
};

const DRAFT = {
  summary: "A heavy sword arcs down and the target flashes white.",
  tags: ["Impact", "melee", "Not A Tag!"],
  take: ["Hold the contact frame for 80 ms."],
  timings: [{ at_ms: 1000, what: "contact" }],
  title: "Heavy sword hit",
};

interface Job {
  error: string | null;
  final: JsonValue;
  status: "running" | "done" | "failed";
  userId: string;
}

const jobs = new Map<string, Job>();
let draftAnswer = "";

const reply = (json: JsonValue, status = 200) => ({ json, status }) satisfies UpstreamReply;

const jobState = (job: Job) =>
  reply({
    capSeconds: 120,
    createdAt: 0,
    endedAt: job.status === "running" ? null : 1,
    error: job.error,
    final: job.final,
    idleSeconds: null,
    outputs:
      job.status === "done"
        ? FILES.map((name) => ({ bytes: 4, contentType: "image/jpeg", name }))
        : [],
    recipe: "reference-clip",
    result: job.status === "done" ? CUT : null,
    seconds: 3,
    status: job.status,
    userId: job.userId,
  });

const routeJobs: (request: UpstreamRequest) => UpstreamReply = ({ body, url }) => {
  const [id = "", action, name] = url.pathname.split("/").slice(2);

  if (action === "start") {
    const { userId } = z.object({ userId: z.string() }).parse(JSON.parse(body));
    jobs.set(id, { error: null, final: null, status: "running", userId });

    return reply({ status: "queued" });
  }

  const job = jobs.get(id);

  if (!job) {
    return reply({ error: "no such job" }, 404);
  }

  if (action === "file") {
    return { text: `bytes of ${name ?? ""}` };
  }

  if (action === "final") {
    job.final = z.json().parse(JSON.parse(body));
  }

  return jobState(job);
};

const routeFal: (request: UpstreamRequest) => UpstreamReply = ({ method, url }) => {
  if (url.pathname.startsWith("/v1/models/pricing")) {
    return reply({ prices: [] });
  }

  if (url.pathname.endsWith("/status")) {
    return reply({ request_id: "vision-1", status: "COMPLETED" });
  }

  return method === "POST"
    ? reply({ request_id: crypto.randomUUID(), status: "COMPLETED" })
    : reply({ output: draftAnswer });
};

const media = await startUpstream(routeJobs);
const fal = await startUpstream(routeFal);

after(media.close);

after(fal.close);

const auth = createAuth({ baseURL: "http://localhost:3000", db, secret: "test-secret" });
const now = new Date();

const base64 = (...bytes: number[]) => btoa(String.fromCodePoint(...bytes));

const SHEET = base64(0xff, 0xd8, 0xff, 0xe0);
const PREVIEW = base64(0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70);

const RING = 'import { spread } from "../layers.ts";\nexport const ring = spread;';

const ringUpload = (title = "Shockwave ring") => ({
  effect: {
    controls: [],
    cost: { draw_calls: 2, particles: 40 },
    credit: null,
    duration_ms: 600,
    engine: "three" as const,
    id: "shockwave-ring",
    notes: [],
    summary: "A ring of dust races out from a heavy landing.",
    tags: ["impact", "ground"],
    timings: [],
    title,
    usage: "ring.play({ at })",
  },
  files: [
    { content: RING, path: "shockwave-ring/shockwave-ring.ts" },
    { content: "export const warm = 1;", path: "warm.ts" },
    { content: "export const spread = 1;", path: "layers.ts" },
  ],
  preview: PREVIEW,
  sheet: SHEET,
});

const contextAs = (role: string, token = "session-token") => {
  const context: ORPCContext = {
    auth,
    billing: undefined,
    db,
    decision: undefined,
    headers: new Headers(),
    issueTracker: undefined,
    media: {
      fal: "id:secret",
      falPlatformBaseUrl: fal.origin,
      falQueueBaseUrl: fal.origin,
      falStorageBaseUrl: fal.origin,
    },
    mediaJobs: {
      fetch: async (request) => {
        const url = new URL(request.url);

        return await fetch(new Request(`${media.origin}${url.pathname}${url.search}`, request));
      },
    },
    oauthScopes: null,
    productionURL: "https://www.vibedgames.com",
    r2: { bucket },
    sendsEmail: false,
    session: {
      session: {
        createdAt: now,
        expiresAt: now,
        id: "session-1",
        ipAddress: null,
        token,
        updatedAt: now,
        userAgent: null,
        userId: "admin-1",
      },
      user: {
        banned: false,
        createdAt: now,
        email: "admin@vibedgames.com",
        emailVerified: true,
        id: "admin-1",
        name: "Admin",
        role,
        updatedAt: now,
      },
    },
    signing: undefined,
  };

  return context;
};

const admin = contextAs("admin");

const add = async (input: { effects?: string[]; summary?: string; title?: string } = {}) =>
  await call(referencesRouter.add, { video_url: VIDEO, ...input }, { context: admin });

const finishJob = async (id: string) => {
  const row = await db.query.referenceClip.findFirst({ where: { id } });
  const jobId = row?.jobId ?? "";
  const job = jobs.get(jobId);
  assert.ok(job);
  Object.assign(job, {
    final: {
      cost_usd: 0.01,
      outputs: FILES.map((name) => ({
        bytes: 4,
        content_type: "image/jpeg",
        name,
        url: `${media.origin}/jobs/${jobId}/file/${name}`,
      })),
    },
    status: "done",
  });

  return jobId;
};

const process = async (id: string) =>
  await call(referencesRouter.process, { id, wait_seconds: 0 }, { context: admin });

const search = async (input: { query?: string; type?: "clip" | "effect" } = {}) =>
  await call(referencesRouter.search, input, { context: admin });

beforeEach(async () => {
  jobs.clear();
  draftAnswer = `Here it is:\n${JSON.stringify(DRAFT)}`;
  await db.delete(referenceClip);
  await db.delete(referenceEffect);
  await db.delete(generation);
  await db.delete(user);
  await db.insert(user).values({ email: "admin@vibedgames.com", id: "admin-1", name: "Admin" });
});

const addRing = async (title?: string) =>
  await call(referencesRouter.addEffect, ringUpload(title), { context: admin });

const publishRing = async (title?: string) => {
  const { id } = await addRing(title);

  return await call(referencesRouter.publishEffect, { id, published: true }, { context: admin });
};

const statesOf = async () => {
  const { effects } = await call(referencesRouter.list, undefined, { context: admin });

  return Object.fromEntries(effects.map(({ effect, state }) => [effect.title, state]));
};

describe("references", () => {
  test("an effect is found by its words and comes back with its source once published", async () => {
    const draft = await addRing();
    assert.equal(draft.state, "draft");
    const hidden = await search({ query: "heavy impact" });
    assert.deepEqual(hidden.references, []);

    await assert.rejects(call(referencesRouter.get, { id: "shockwave-ring" }, { context: admin }), {
      code: "NOT_FOUND",
    });

    await call(
      referencesRouter.publishEffect,
      { id: draft.id, published: true },
      { context: admin },
    );

    const found = await search({ query: "heavy impact" });
    const [first] = found.references;
    const sheetPath = `/references/media/${draft.id}/sheet.jpg`;

    assert.equal(first?.id, "shockwave-ring");
    assert.equal(first.image_url, `https://www.vibedgames.com${sheetPath}`);

    const opened = await call(
      referencesRouter.get,
      { id: "shockwave-ring" },
      { context: contextAs("user") },
    );

    assert.ok(opened.type === "effect");
    assert.deepEqual(opened.files, ringUpload().files);

    const stored = await bucket.get(referenceMediaKey(`${draft.id}/sheet.jpg`) ?? "");
    assert.equal(stored?.size, 4);
  });

  test("a new version waits as a draft, then replaces the live one, which can come back", async () => {
    const first = await publishRing("First");
    const dropped = await addRing("Dropped");
    const second = await addRing("Second");

    assert.deepEqual(await statesOf(), { First: "live", Second: "draft" });
    assert.equal(await bucket.head(`references/${dropped.id}/files.json`), null);
    const before = await search();
    assert.equal(before.references[0]?.title, "First");

    const publish = async (id: string, published: boolean) =>
      await call(referencesRouter.publishEffect, { id, published }, { context: admin });

    await publish(second.id, true);
    assert.deepEqual(await statesOf(), { First: "old", Second: "live" });

    await publish(first.id, true);
    assert.deepEqual(await statesOf(), { First: "live", Second: "old" });

    await publish(first.id, false);
    const hidden = await search();
    assert.equal(hidden.total, 0);

    await call(referencesRouter.deleteEffect, { id: first.id }, { context: admin });
    assert.deepEqual(await statesOf(), { Second: "old" });
    assert.equal(await bucket.head(`references/${first.id}/files.json`), null);
  });

  test("an effect with missing code or a wrong picture is refused and leaves nothing behind", async () => {
    const upload = ringUpload();

    const refused = [
      { ...upload, files: upload.files.filter(({ path }) => path !== "layers.ts") },
      { ...upload, files: upload.files.filter(({ path }) => path !== "warm.ts") },
      { ...upload, sheet: PREVIEW },
      { ...upload, preview: SHEET },
      { ...upload, files: [...upload.files, { content: "1", path: "../../escape.ts" }] },
    ];

    await Promise.all(
      refused.map(async (input) => {
        await assert.rejects(call(referencesRouter.addEffect, input, { context: admin }), {
          code: "BAD_REQUEST",
        });
      }),
    );

    assert.deepEqual(await statesOf(), {});
  });

  test("only an admin adds effects, and an API key adds but never publishes", async () => {
    await assert.rejects(
      call(referencesRouter.addEffect, ringUpload(), { context: contextAs("user") }),
      { code: "FORBIDDEN" },
    );

    const keyed = contextAs("admin", `${API_KEY_SESSION_PREFIX}key-1`);
    const { id } = await call(referencesRouter.addEffect, ringUpload(), { context: keyed });

    await assert.rejects(
      call(referencesRouter.publishEffect, { id, published: true }, { context: keyed }),
      { code: "FORBIDDEN" },
    );
  });

  test("a search that finds nothing says what to do and still lists the tags", async () => {
    await publishRing();
    const found = await search({ query: "underwater" });

    assert.deepEqual(found.references, []);
    assert.match(found.guidance, /Nothing matches "underwater"/u);
    assert.deepEqual(found.tags, ["ground", "impact"]);
  });

  test("a new clip stays processing while its job runs, and nobody finds it", async () => {
    const added = await add({ title: "Swing" });

    assert.equal(added.state, "processing");
    assert.equal(added.clip, null);
    assert.equal(jobs.size, 1);

    const followed = await process(added.id);
    assert.equal(followed.state, "processing");
    assert.equal(jobs.size, 1, "following a job does not start another");
    const found = await search({ type: "clip" });
    assert.deepEqual(found.references, []);
  });

  test("a clip past the job limit waits, and starts once a slot is free", async () => {
    const [first, , third] = [await add(), await add(), await add()];

    assert.equal(jobs.size, 2);
    assert.equal(third.state, "processing");

    const row = await db.query.referenceClip.findFirst({ where: { id: first.id } });
    const job = jobs.get(row?.jobId ?? "");
    assert.ok(job);
    Object.assign(job, { error: "no video", status: "failed" });

    const failed = await process(first.id);
    assert.equal(failed.state, "failed");
    assert.equal(failed.error, "no video");

    await process(third.id);
    assert.equal(jobs.size, 3);
  });

  test("a clip whose job is gone fails instead of being followed for ever", async () => {
    const added = await add();
    jobs.clear();

    const lost = await process(added.id);

    assert.equal(lost.state, "failed");
    assert.match(lost.error ?? "", /cut them again/u);
  });

  test("only an admin adds clips, and an API key adds but never publishes", async () => {
    await assert.rejects(
      call(referencesRouter.add, { video_url: VIDEO }, { context: contextAs("user") }),
      { code: "FORBIDDEN" },
    );

    const keyed = contextAs("admin", `${API_KEY_SESSION_PREFIX}key-1`);
    const added = await call(referencesRouter.add, { video_url: VIDEO }, { context: keyed });

    await assert.rejects(
      call(referencesRouter.update, { id: added.id, published: true }, { context: keyed }),
      { code: "FORBIDDEN" },
    );
  });

  test("a recording from another host is refused and leaves no clip behind", async () => {
    await assert.rejects(
      call(referencesRouter.add, { video_url: "https://example.com/clip.mp4" }, { context: admin }),
      { code: "BAD_REQUEST" },
    );

    const { clips } = await call(referencesRouter.list, undefined, { context: admin });
    assert.deepEqual(clips, []);
  });

  test("a cut clip is drafted, published, found, and opened with its sheets", async () => {
    const added = await add({ effects: ["hit-burst"], title: "My own title" });
    const jobId = await finishJob(added.id);
    const cut = await process(added.id);

    assert.equal(cut.state, "ready");
    assert.equal(cut.published, false);
    assert.equal(cut.clip?.title, "My own title", "a drafted title never replaces a written one");
    assert.equal(cut.clip.summary, DRAFT.summary);
    assert.deepEqual(cut.clip.effects, ["hit-burst"]);
    assert.deepEqual(cut.clip.tags, ["impact", "melee"]);
    const drafts = await search({ type: "clip" });
    assert.deepEqual(drafts.references, []);

    await call(
      referencesRouter.update,
      { game: "Lunerfall", id: added.id, published: true },
      { context: admin },
    );

    const found = await search({ query: "sword melee" });
    assert.equal(found.references[0]?.id, added.id);
    assert.equal(found.references[0].game, "Lunerfall");

    const opened = await call(referencesRouter.get, { id: added.id }, { context: admin });
    assert.ok(opened.type === "clip");
    assert.equal(opened.moment.start_ms, 800);
    assert.equal(
      opened.moment.url,
      `https://www.vibedgames.com/references/media/${added.id}/${jobId}/moment.jpg`,
    );

    const stored = await bucket.get(
      referenceMediaKey(`${added.id}/${jobId}/${REFERENCE_CLIP_FILES.moment}`) ?? "",
    );

    assert.ok(stored);
    assert.equal(new TextDecoder().decode(await stored.arrayBuffer()), "bytes of moment.jpg");
  });

  test("a clip still gets its frames when no text could be drafted", async () => {
    draftAnswer = "I cannot help with that.";
    const added = await add();
    await finishJob(added.id);
    const cut = await process(added.id);

    assert.equal(cut.state, "ready");
    assert.equal(cut.clip?.summary, "");
  });

  test("moving the moment keeps the old frames up until the new ones are ready", async () => {
    const added = await add({ title: "Swing" });
    const firstCut = await finishJob(added.id);
    await process(added.id);
    await call(referencesRouter.update, { id: added.id, published: true }, { context: admin });

    const moving = await call(
      referencesRouter.recut,
      { id: added.id, moment_seconds: 0.5 },
      { context: admin },
    );

    assert.equal(moving.state, "processing");
    const stillFound = await search({ type: "clip" });
    assert.equal(stillFound.total, 1);
    const old = `references/${added.id}/${firstCut}/clip.mp4`;
    assert.ok(await bucket.head(old));

    const secondCut = await finishJob(added.id);
    const moved = await process(added.id);

    assert.notEqual(secondCut, firstCut);
    assert.equal(moved.state, "ready");
    assert.equal(moved.published, true);
    assert.equal(await bucket.head(old), null);

    await call(referencesRouter.delete, { id: added.id }, { context: admin });
    assert.equal(await bucket.head(`references/${added.id}/${secondCut}/clip.mp4`), null);
    const left = await search({ type: "clip" });
    assert.equal(left.total, 0);
  });

  test("a clip is not published before it has frames", async () => {
    const added = await add({ title: "Swing" });

    await assert.rejects(
      call(referencesRouter.update, { id: added.id, published: true }, { context: admin }),
      { code: "PRECONDITION_FAILED" },
    );
  });
});

describe("media paths", () => {
  test("only a clip's four files and an effect's two pictures have a key", () => {
    const cut = "rcp_tools_0f8fad5b-d9cb-469f-a165-70867728950e";

    assert.equal(
      referenceMediaKey(`clip-0123456789ab/${cut}/clip.mp4`),
      `references/clip-0123456789ab/${cut}/clip.mp4`,
    );
    assert.equal(referenceMediaKey(`clip-0123456789ab/${cut}/other.mp4`), null);
    assert.equal(referenceMediaKey(`../games/x/${cut}/clip.mp4`), null);
    assert.equal(referenceMediaKey(`clip-0123456789ab/../../games/clip.mp4`), null);
    assert.equal(
      referenceMediaKey("effect-0123456789ab/preview.mp4"),
      "references/effect-0123456789ab/preview.mp4",
    );
    assert.equal(referenceMediaKey("effect-0123456789ab/files.json"), null);
  });
});

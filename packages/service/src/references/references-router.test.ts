import assert from "node:assert/strict";
import { after, beforeEach, describe, test } from "node:test";
import type { JsonValue } from "@repo/contract/json";
import { REFERENCE_CLIP_FILES } from "@repo/contract/asset/recipe-schema";
import { generation, reference, searchEntry } from "@repo/db/drizzle-schema";
import { user } from "@repo/db/drizzle-schema-auth";
import { call } from "@orpc/server";
import { z } from "zod";

import type { ORPCContext } from "../orpc.ts";
import type { UpstreamReply, UpstreamRequest } from "../upstream.test-utils.ts";
import { startD1 } from "../d1.test-utils.ts";
import { createAuth } from "../identity/auth.ts";
import { API_KEY_SESSION_PREFIX } from "../identity/api-key.ts";
import { sourceArchive } from "../games/source-archive.ts";
import { startUpstream } from "../upstream.test-utils.ts";
import { referenceMediaKey } from "./reference-media.ts";
import { referencesRouter } from "./references-router.ts";

const d1 = await startD1();

after(d1.close);

const { bucket, db } = d1;

const FILES = Object.values(REFERENCE_CLIP_FILES);
const SITE = "https://www.vibedgames.com";
const RECORDING = `files/${crypto.randomUUID()}/swing.mp4`;
const VIDEO = `${SITE}/${RECORDING}`;

const sheet = (start_ms: number) => ({ columns: 5, frames: 20, rows: 4, start_ms, step_ms: 33.33 });

const CUT = {
  duration_ms: 2000,
  fps: 60,
  moment: sheet(800),
  overview: sheet(0),
};

const DRAFT = {
  description: "A heavy sword arcs down and the target flashes white.",
  name: "Heavy sword hit",
  tags: ["Impact", "melee", "Not A Tag!"],
  take: ["Hold the contact frame for 80 ms."],
  timings: [{ at_ms: 1000, what: "contact" }],
};

interface Job {
  error: string | null;
  final: JsonValue;
  status: "running" | "done" | "failed";
  userId: string;
}

const jobs = new Map<string, Job>();
let draftAnswer = "";
let whileFollowing: (() => Promise<void>) | null = null;

const MEANINGS = [/heavy|weight/u, /ice|cold/u];
let embedded: string[] = [];
let isModelDown = false;

const vectorOf = (text: string) => {
  const found = MEANINGS.findIndex((meaning) => meaning.test(text));

  return Array.from({ length: 256 }, (_, i) => (i === (found === -1 ? 255 : found) ? 2 : 0));
};

const ai: ORPCContext["ai"] = {
  run: async (_model, { input }) => {
    if (isModelDown) {
      throw new Error("the model is down");
    }

    const texts = z.array(z.string()).parse(input);
    embedded.push(...texts);

    return await Promise.resolve({ data: texts.map((text) => ({ embedding: vectorOf(text) })) });
  },
};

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

  if (action === "out") {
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

const SHEET = Uint8Array.of(0xff, 0xd8, 0xff, 0xe0);
const PREVIEW = Uint8Array.of(0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70);

const RING = 'import { spread } from "../layers.ts";\nexport const ring = spread;';

type Files = Record<string, string | Uint8Array>;

const archiveOf = async (files: Files) => {
  const key = `files/${crypto.randomUUID()}/reference.tgz`;

  const archive = await sourceArchive(
    Object.entries(files).map(([path, body]) => ({
      path,
      read: async () => await Promise.resolve(Uint8Array.from(Buffer.from(body))),
    })),
  );

  await bucket.put(key, archive);

  return { archive_url: `${SITE}/${key}` };
};

const ringFiles = (name = "Shockwave ring") => ({
  "layers.ts": "export const spread = 1;",
  "shockwave-ring/prefab.json": JSON.stringify({
    controls: [],
    cost: { draw_calls: 2, particles: 40 },
    credit: null,
    description: "A ring of dust races out from a heavy landing.",
    duration_ms: 600,
    engine: "three",
    id: "shockwave-ring",
    name,
    notes: [],
    tags: ["impact", "ground"],
    timings: [],
    usage: "ring.play({ at })",
  }),
  "shockwave-ring/preview.mp4": PREVIEW,
  "shockwave-ring/sheet.jpg": SHEET,
  "shockwave-ring/shockwave-ring.ts": RING,
  "warm.ts": "export const warm = 1;",
});

const contextAs = (role: string, token = "session-token") => {
  const context: ORPCContext = {
    ai,
    artifacts: undefined,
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
    },
    mediaJobs: {
      fetch: async (request) => {
        const change = whileFollowing;
        whileFollowing = null;
        await change?.();
        const url = new URL(request.url);

        return await fetch(new Request(`${media.origin}${url.pathname}${url.search}`, request));
      },
    },
    oauthScopes: null,
    productionURL: "https://www.vibedgames.com",
    r2: { bucket, siteUrl: SITE },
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

const add = async (input: { prefabs?: string[]; name?: string } = {}) =>
  await call(referencesRouter.add, { video_url: VIDEO, ...input }, { context: admin });

const finishJob = async (id: string) => {
  const row = await db.query.reference.findFirst({ where: { id } });
  const jobId = row?.jobId ?? "";
  const job = jobs.get(jobId);
  assert.ok(job);
  job.status = "done";

  return jobId;
};

const process = async (id: string) =>
  await call(referencesRouter.process, { id, wait_seconds: 0 }, { context: admin });

const search = async (input: { query?: string; kind?: "capture" | "prefab" | "model" } = {}) =>
  await call(referencesRouter.search, input, { context: admin });

beforeEach(async () => {
  jobs.clear();
  whileFollowing = null;
  embedded = [];
  isModelDown = false;
  draftAnswer = `Here it is:\n${JSON.stringify(DRAFT)}`;
  await bucket.put(RECORDING, "a recording");
  await db.delete(reference);
  await db.delete(generation);
  await db.delete(user);
  await db.insert(user).values({ email: "admin@vibedgames.com", id: "admin-1", name: "Admin" });
});

const addRing = async (name?: string) =>
  await call(referencesRouter.add, await archiveOf(ringFiles(name)), { context: admin });

const spinner = () => {
  const json = JSON.stringify({
    accessors: [{ count: 3 }, { count: 2, max: [0.5] }],
    animations: [{ channels: [], name: "Spin", samplers: [{ input: 1, output: 1 }] }],
    asset: { version: "2.0" },
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
  });

  const text = Buffer.from(json.padEnd(Math.ceil(json.length / 4) * 4));
  const head = Buffer.alloc(20);
  head.write("glTF");
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(20 + text.length, 8);
  head.writeUInt32LE(text.length, 12);
  head.write("JSON", 16);

  return Buffer.concat([head, text]);
};

const addSpinner = async (file: Uint8Array | string = spinner(), id = "spinner") =>
  await call(
    referencesRouter.add,
    await archiveOf({
      [`${id}/model.glb`]: file,
      [`${id}/model.json`]: JSON.stringify({
        credit: null,
        description: "A triangle that turns.",
        id,
        name: "Spinner",
        notes: [],
        tags: ["character"],
        timings: [],
        usage: "load it",
      }),
      [`${id}/preview.mp4`]: PREVIEW,
      [`${id}/sheet.jpg`]: SHEET,
    }),
    { context: admin },
  );

const show = async (id: string, visibility: "private" | "public") =>
  await call(referencesRouter.update, { id, visibility }, { context: admin });

const publishRing = async (name?: string) => {
  const { id } = await addRing(name);

  return await show(id, "public");
};

const bundleOf = async (id: string) => {
  const row = await db.query.reference.findFirst({ where: { id } });

  return row?.bundle ?? assert.fail(`${id} has no files`);
};

const visibilities = async () => {
  const { references } = await call(referencesRouter.list, undefined, { context: admin });

  return Object.fromEntries(references.map(({ name, visibility }) => [name, visibility]));
};

describe("references", () => {
  test("a prefab is found by its words and comes back with its source once published", async () => {
    const draft = await addRing();
    assert.equal(draft.visibility, "private");
    const hidden = await search({ query: "heavy impact" });
    assert.deepEqual(hidden.references, []);

    await assert.rejects(call(referencesRouter.get, { id: "shockwave-ring" }, { context: admin }), {
      code: "NOT_FOUND",
    });

    await show(draft.id, "public");

    const found = await search({ query: "heavy impact" });
    const [first] = found.references;
    const sheetPath = `/references/media/shockwave-ring/${await bundleOf("shockwave-ring")}/sheet.jpg`;

    assert.equal(first?.id, "shockwave-ring");
    assert.equal(first.image_url, `https://www.vibedgames.com${sheetPath}`);

    const opened = await call(
      referencesRouter.get,
      { id: "shockwave-ring" },
      { context: contextAs("user") },
    );

    assert.ok(opened.kind === "prefab");
    assert.deepEqual(opened.files, [
      { content: RING, path: "shockwave-ring/shockwave-ring.ts" },
      { content: "export const warm = 1;", path: "warm.ts" },
      { content: "export const spread = 1;", path: "layers.ts" },
    ]);

    const stored = await bucket.get(
      referenceMediaKey(sheetPath.replace("/references/media/", "")) ?? "",
    );

    assert.equal(stored?.size, 4);
  });

  test("uploading a prefab again replaces it at once and keeps who can see it", async () => {
    const first = await addRing("First");
    const firstBundle = await bundleOf(first.id);
    const second = await addRing("Second");

    assert.equal(second.id, first.id);
    assert.deepEqual(await visibilities(), { Second: "private" });

    await show(second.id, "public");
    const secondBundle = await bundleOf(first.id);
    const third = await addRing("Third");

    assert.equal(third.visibility, "public");
    assert.deepEqual(await visibilities(), { Third: "public" });
    const found = await search();
    assert.equal(found.references[0]?.name, "Third");

    const prefix = `references/${first.id}`;
    assert.equal(await bucket.head(`${prefix}/${firstBundle}/files.json`), null);
    assert.equal(await bucket.head(`${prefix}/${secondBundle}/files.json`), null);
    const thirdFile = `${prefix}/${await bundleOf(first.id)}/files.json`;
    assert.ok(await bucket.head(thirdFile));

    await call(referencesRouter.delete, { id: first.id }, { context: admin });
    assert.deepEqual(await visibilities(), {});
    assert.equal(await bucket.head(thirdFile), null);
  });

  test("a refused upload leaves the prefab it would replace alone", async () => {
    const { id } = await publishRing("First");
    const bundle = await bundleOf(id);

    await assert.rejects(
      call(
        referencesRouter.add,
        await archiveOf({ ...ringFiles(), "shockwave-ring/sheet.jpg": PREVIEW }),
        { context: admin },
      ),
      { code: "BAD_REQUEST" },
    );

    assert.equal(await bundleOf(id), bundle);
    assert.ok(await bucket.head(`references/${id}/${bundle}/files.json`));
  });

  test("a search finds what a reference means when it shares no word with it", async () => {
    await publishRing();

    const found = await search({ query: "sense of weight" });
    assert.equal(found.references[0]?.id, "shockwave-ring");
    const other = await search({ query: "cold air" });
    assert.deepEqual(other.references, []);

    isModelDown = true;
    const byWords = await search({ query: "dust ring" });
    assert.equal(byWords.total, 1, "words still find it while the model is down");
  });

  test("meaning never shows what is private", async () => {
    const { id } = await publishRing();
    await show(id, "private");
    const hidden = await search({ query: "sense of weight" });

    assert.deepEqual(hidden.references, []);
  });

  test("the index follows the text, catches up after a failure, and goes with its row", async () => {
    isModelDown = true;
    const { id } = await publishRing();
    assert.deepEqual(await db.select().from(searchEntry), []);

    isModelDown = false;
    await show(id, "public");
    assert.equal(embedded.length, 1);

    await show(id, "private");
    assert.equal(embedded.length, 1, "a change that leaves the text alone embeds nothing");

    await call(
      referencesRouter.update,
      { description: "Ice spreads from the feet.", id },
      { context: admin },
    );

    assert.equal(embedded.length, 2);

    await call(referencesRouter.delete, { id }, { context: admin });
    assert.deepEqual(await db.select().from(searchEntry), []);
  });

  test("a prefab's text can be edited, but not given what only a capture has", async () => {
    const { id } = await publishRing();

    const edited = await call(
      referencesRouter.update,
      { id, name: "Dust ring", tags: ["dust"] },
      { context: admin },
    );

    assert.equal(edited.name, "Dust ring");
    assert.equal(edited.visibility, "public");
    await assert.rejects(
      call(referencesRouter.update, { game: "Lunerfall", id }, { context: admin }),
      { code: "BAD_REQUEST" },
    );
  });

  test("a prefab with missing code or a wrong picture is refused and leaves nothing behind", async () => {
    const ring = ringFiles();
    const { "layers.ts": _layers, ...withoutShared } = ring;
    const { "warm.ts": _warm, ...withoutWarmUp } = ring;
    const { "shockwave-ring/prefab.json": about, ...withoutAbout } = ring;

    const refused: [Files, RegExp][] = [
      [withoutShared, /layers\.ts/u],
      [withoutWarmUp, /warm\.ts/u],
      [withoutAbout, /holds 0 references/u],
      [{ ...withoutAbout, "other/prefab.json": about }, /name the folder after its id/u],
      [{ ...ring, "other/prefab.json": about }, /holds 2 references/u],
      [{ ...ring, "shockwave-ring/prefab.json": "{" }, /not valid JSON/u],
      [{ ...ring, "shockwave-ring/prefab.json": "{}" }, /description/u],
      [{ ...ring, "shockwave-ring/sheet.jpg": PREVIEW }, /not a JPEG/u],
      [{ ...ring, "shockwave-ring/preview.mp4": SHEET }, /not an MP4/u],
      [{ ...ring, "shockwave-ring/preview.mp4": new Uint8Array(2_700_000) }, /bytes each/u],
    ];

    await Promise.all(
      refused.map(async ([files, message]) => {
        const upload = await archiveOf(files);

        await assert.rejects(call(referencesRouter.add, upload, { context: admin }), {
          code: "BAD_REQUEST",
          message,
        });
      }),
    );

    assert.deepEqual(await visibilities(), {});
  });

  test("an upload is one file of ours, and a folder describes itself", async () => {
    const ring = await archiveOf(ringFiles());

    const refused = [
      {},
      { ...ring, video_url: VIDEO },
      { ...ring, name: "Another name" },
      { archive_url: "https://example.com/ring.tgz" },
      { archive_url: `${SITE}/files/${crypto.randomUUID()}/gone.tgz` },
    ];

    await Promise.all(
      refused.map(async (input) => {
        await assert.rejects(call(referencesRouter.add, input, { context: admin }), {
          code: "BAD_REQUEST",
        });
      }),
    );

    assert.deepEqual(await visibilities(), {});
  });

  test("only an admin adds prefabs, and their API key shows and hides them", async () => {
    await assert.rejects(
      call(referencesRouter.add, await archiveOf(ringFiles()), { context: contextAs("user") }),
      { code: "FORBIDDEN" },
    );

    const keyed = contextAs("admin", `${API_KEY_SESSION_PREFIX}key-1`);

    const { id } = await call(referencesRouter.add, await archiveOf(ringFiles()), {
      context: keyed,
    });

    assert.deepEqual(await visibilities(), { "Shockwave ring": "private" });

    await call(referencesRouter.update, { id, visibility: "public" }, { context: keyed });
    assert.deepEqual(await visibilities(), { "Shockwave ring": "public" });

    await call(referencesRouter.update, { id, visibility: "private" }, { context: keyed });
    assert.deepEqual(await visibilities(), { "Shockwave ring": "private" });
  });

  test("a model is described by its own file, and opens with it once published", async () => {
    const { id, visibility } = await addSpinner();
    assert.equal(visibility, "private");
    await show(id, "public");

    const found = await search({ kind: "model" });
    assert.deepEqual(
      found.references.map((one) => [one.id, one.kind]),
      [["spinner", "model"]],
    );

    const opened = await call(referencesRouter.get, { id }, { context: admin });
    assert.ok(opened.kind === "model");
    assert.deepEqual(opened.animations, [{ duration_ms: 500, name: "Spin" }]);
    assert.equal(opened.triangles, 1);
    assert.equal(opened.bytes, spinner().length);

    const key = referenceMediaKey(new URL(opened.model_url).pathname.replace(/^.*media\//u, ""));
    const stored = await bucket.get(key ?? "");
    assert.equal(stored?.httpMetadata?.contentType, "model/gltf-binary");
  });

  test("a file that is no GLB, or an id another kind has, is refused and changes nothing", async () => {
    await publishRing();
    const refused = { code: "BAD_REQUEST" };

    await assert.rejects(addSpinner("not a model, but long enough to look at"), refused);
    await assert.rejects(addSpinner(spinner(), "shockwave-ring"), refused);

    const { references } = await call(referencesRouter.list, undefined, { context: admin });
    assert.deepEqual(
      references.map(({ id, kind }) => [id, kind]),
      [["shockwave-ring", "prefab"]],
    );
  });

  test("a search that finds nothing says what to do and still lists the tags", async () => {
    await publishRing();
    const found = await search({ query: "underwater" });

    assert.deepEqual(found.references, []);
    assert.match(found.guidance, /Nothing matches "underwater"/u);
    assert.deepEqual(found.tags, ["ground", "impact"]);
  });

  test("a new capture stays processing while its job runs, and nobody finds it", async () => {
    const added = await add({ name: "Swing" });

    assert.equal(added.status, "processing");
    assert.equal(added.reference, null);
    assert.equal(jobs.size, 1);

    const followed = await process(added.id);
    assert.equal(followed.status, "processing");
    assert.equal(jobs.size, 1, "following a job does not start another");
    const found = await search({ kind: "capture" });
    assert.deepEqual(found.references, []);
  });

  test("a capture past the job limit waits, and starts once a slot is free", async () => {
    const first = await add();
    await Promise.all(Array.from({ length: 7 }, async () => await add()));
    const waiting = await add();

    assert.equal(jobs.size, 8);
    assert.equal(waiting.status, "processing");

    const row = await db.query.reference.findFirst({ where: { id: first.id } });
    const job = jobs.get(row?.jobId ?? "");
    assert.ok(job);
    Object.assign(job, { error: "no video", status: "failed" });

    const failed = await process(first.id);
    assert.equal(failed.status, "failed");
    assert.equal(failed.error, "no video");

    await process(waiting.id);
    assert.equal(jobs.size, 9);
  });

  test("a capture whose job is gone fails instead of being followed for ever", async () => {
    const added = await add();
    jobs.clear();

    const lost = await process(added.id);

    assert.equal(lost.status, "failed");
    assert.match(lost.error ?? "", /cut them again/u);
  });

  test("only an admin adds captures, and their API key publishes but never recuts or deletes", async () => {
    await assert.rejects(
      call(referencesRouter.add, { video_url: VIDEO }, { context: contextAs("user") }),
      { code: "FORBIDDEN" },
    );

    const keyed = contextAs("admin", `${API_KEY_SESSION_PREFIX}key-1`);
    const added = await call(referencesRouter.add, { video_url: VIDEO }, { context: keyed });

    await finishJob(added.id);
    await process(added.id);

    await assert.rejects(
      call(
        referencesRouter.update,
        { id: added.id, visibility: "public" },
        { context: contextAs("user") },
      ),
      { code: "FORBIDDEN" },
    );

    await assert.rejects(call(referencesRouter.list, undefined, { context: contextAs("user") }), {
      code: "FORBIDDEN",
    });

    await call(referencesRouter.update, { id: added.id, visibility: "public" }, { context: keyed });

    const { references } = await call(referencesRouter.list, undefined, { context: keyed });

    assert.deepEqual(
      references.map(({ id, visibility }) => ({ id, visibility })),
      [{ id: added.id, visibility: "public" }],
    );

    await assert.rejects(
      call(referencesRouter.recut, { id: added.id, moment_seconds: 1 }, { context: keyed }),
      { code: "FORBIDDEN" },
    );

    await assert.rejects(call(referencesRouter.delete, { id: added.id }, { context: keyed }), {
      code: "FORBIDDEN",
    });
  });

  test("a recording from another host is refused and leaves no capture behind", async () => {
    await assert.rejects(
      call(referencesRouter.add, { video_url: "https://example.com/clip.mp4" }, { context: admin }),
      { code: "BAD_REQUEST" },
    );

    assert.deepEqual(await visibilities(), {});
  });

  test("a cut capture is drafted, published, found, and opened with its sheets", async () => {
    const added = await add({ prefabs: ["hit-burst"], name: "My own name" });
    const jobId = await finishJob(added.id);
    const cut = await process(added.id);

    assert.equal(cut.status, "ready");
    assert.equal(cut.visibility, "private");
    assert.equal(cut.reference?.name, "My own name", "a drafted name never replaces a written one");
    assert.equal(cut.reference.description, DRAFT.description);
    assert.ok(cut.reference.kind === "capture");
    assert.deepEqual(cut.reference.prefabs, ["hit-burst"]);
    assert.deepEqual(cut.reference.tags, ["impact", "melee"]);
    const drafts = await search({ kind: "capture" });
    assert.deepEqual(drafts.references, []);

    await call(
      referencesRouter.update,
      { game: "Lunerfall", id: added.id, visibility: "public" },
      { context: admin },
    );

    const found = await search({ query: "sword melee" });
    assert.equal(found.references[0]?.id, added.id);
    assert.equal(found.references[0].game, "Lunerfall");

    const opened = await call(referencesRouter.get, { id: added.id }, { context: admin });
    assert.ok(opened.kind === "capture");
    assert.equal(opened.recording?.moment.start_ms, 800);
    assert.equal(
      opened.recording?.moment.url,
      `https://www.vibedgames.com/references/media/${added.id}/${jobId}/moment.jpg`,
    );

    const stored = await bucket.get(
      referenceMediaKey(`${added.id}/${jobId}/${REFERENCE_CLIP_FILES.moment}`) ?? "",
    );

    assert.ok(stored);
    assert.equal(new TextDecoder().decode(await stored.arrayBuffer()), "bytes of moment.jpg");
  });

  test("a screenshot is ready at once, drafted, credited, and opened as a picture", async () => {
    const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
    const upload = `files/${crypto.randomUUID()}/hud.png`;
    await bucket.put(upload, png);
    const credit = { name: "Team Cherry", url: "https://www.teamcherry.com.au" };

    const added = await call(
      referencesRouter.add,
      { credit, game: "Hollow Knight", image_url: `${SITE}/${upload}`, tags: ["hud"] },
      { context: admin },
    );

    assert.equal(added.status, "ready");
    assert.equal(added.visibility, "private");
    assert.equal(added.name, DRAFT.name);
    assert.deepEqual(added.reference?.tags, ["hud"], "a drafted tag never replaces a written one");
    assert.equal(jobs.size, 0);

    await show(added.id, "public");
    const found = await search({ kind: "capture" });
    assert.equal(found.references[0]?.video_url, null);
    assert.deepEqual(found.references[0].credit, credit);

    const opened = await call(referencesRouter.get, { id: added.id }, { context: admin });
    assert.ok(opened.kind === "capture");
    assert.equal(opened.recording, null);
    const key = referenceMediaKey(opened.image_url.replace(`${SITE}/references/media/`, "")) ?? "";
    assert.ok(key.endsWith("/screenshot.png"));
    const stored = await bucket.get(key);
    assert.deepEqual(new Uint8Array((await stored?.arrayBuffer()) ?? new ArrayBuffer()), png);

    await assert.rejects(
      call(referencesRouter.recut, { id: added.id, moment_seconds: 1 }, { context: admin }),
      { code: "NOT_FOUND" },
    );
  });

  test("a capture is one picture or one recording, and a picture has to be one", async () => {
    const image = `files/${crypto.randomUUID()}/notes.png`;
    await bucket.put(image, "not a picture");

    for (const input of [
      {},
      { image_url: `${SITE}/${image}`, video_url: VIDEO },
      { image_url: `${SITE}/${image}` },
      { image_url: "https://example.com/hud.png" },
    ]) {
      // oxlint-disable-next-line no-await-in-loop -- each one is refused before the next is sent
      await assert.rejects(call(referencesRouter.add, input, { context: admin }), {
        code: "BAD_REQUEST",
      });
    }

    assert.deepEqual(await visibilities(), {});
  });

  test("a capture's creator can be set, kept and cleared", async () => {
    const { id } = await add();
    const credit = { name: "Kai", url: "https://github.com/kyh" };

    const creatorAfter = async (change: { credit?: typeof credit | null; game?: string }) => {
      await call(referencesRouter.update, { id, ...change }, { context: admin });
      await finishJob(id);

      const cut = await process(id);

      return cut.reference?.credit;
    };

    assert.deepEqual(await creatorAfter({ credit }), credit);
    assert.deepEqual(await creatorAfter({ game: "Lunerfall" }), credit);
    assert.equal(await creatorAfter({ credit: null }), null);
  });

  test("a capture still gets its frames when no text could be drafted", async () => {
    draftAnswer = "I cannot help with that.";
    const added = await add();
    await finishJob(added.id);
    const cut = await process(added.id);

    assert.equal(cut.status, "ready");
    assert.equal(cut.reference?.description, "");
  });

  test("moving the moment keeps the old frames up until the new ones are ready", async () => {
    const added = await add({ name: "Swing" });
    const firstCut = await finishJob(added.id);
    await process(added.id);
    await call(referencesRouter.update, { id: added.id, visibility: "public" }, { context: admin });

    const moving = await call(
      referencesRouter.recut,
      { id: added.id, moment_seconds: 0.5 },
      { context: admin },
    );

    assert.equal(moving.status, "processing");
    const stillFound = await search({ kind: "capture" });
    assert.equal(stillFound.total, 1);
    const old = `references/${added.id}/${firstCut}/clip.mp4`;
    assert.ok(await bucket.head(old));

    const secondCut = await finishJob(added.id);
    const moved = await process(added.id);

    assert.notEqual(secondCut, firstCut);
    assert.equal(moved.status, "ready");
    assert.equal(moved.visibility, "public");
    assert.equal(await bucket.head(old), null);

    await call(referencesRouter.delete, { id: added.id }, { context: admin });
    assert.equal(await bucket.head(`references/${added.id}/${secondCut}/clip.mp4`), null);
    const left = await search({ kind: "capture" });
    assert.equal(left.total, 0);
  });

  test("moving the moment changes nothing once the recording has expired", async () => {
    const added = await add();
    await finishJob(added.id);
    const cut = await process(added.id);
    await bucket.delete(RECORDING);

    await assert.rejects(
      call(referencesRouter.recut, { id: added.id, moment_seconds: 0.5 }, { context: admin }),
      { code: "PRECONDITION_FAILED" },
    );
    const { references } = await call(referencesRouter.list, undefined, { context: admin });
    assert.deepEqual(references, [cut]);
  });

  test("a cut that ends after the moment was moved again changes nothing", async () => {
    const added = await add({ name: "Swing" });
    const staleCut = await finishJob(added.id);
    const row = await db.query.reference.findFirst({ where: { id: added.id } });

    whileFollowing = async () => {
      await call(referencesRouter.recut, { id: added.id, moment_seconds: 0.5 }, { context: admin });
    };

    const followed = await process(added.id);

    assert.equal(row?.jobId, staleCut);
    assert.equal(followed.status, "processing");
    assert.equal(followed.reference, null);
    assert.equal(await bucket.head(`references/${added.id}/${staleCut}/clip.mp4`), null);
  });

  test("text typed while a capture is being cut is kept", async () => {
    const added = await add();
    await finishJob(added.id);

    whileFollowing = async () => {
      await call(referencesRouter.update, { id: added.id, name: "Typed" }, { context: admin });
    };

    const cut = await process(added.id);

    assert.equal(cut.name, "Typed");
    assert.equal(cut.reference?.description, DRAFT.description);
  });

  test("a capture is not published before it has frames", async () => {
    const added = await add({ name: "Swing" });

    await assert.rejects(
      call(referencesRouter.update, { id: added.id, visibility: "public" }, { context: admin }),
      { code: "PRECONDITION_FAILED" },
    );
  });
});

describe("media paths", () => {
  test("only a capture's four files, two pictures and a model have a key", () => {
    const cut = "rcp_tools_0f8fad5b-d9cb-469f-a165-70867728950e";

    assert.equal(
      referenceMediaKey(`capture-0123456789ab/${cut}/clip.mp4`),
      `references/capture-0123456789ab/${cut}/clip.mp4`,
    );
    assert.equal(referenceMediaKey(`capture-0123456789ab/${cut}/other.mp4`), null);
    assert.equal(referenceMediaKey(`../games/x/${cut}/clip.mp4`), null);
    assert.equal(referenceMediaKey(`capture-0123456789ab/../../games/clip.mp4`), null);
    assert.equal(
      referenceMediaKey("hit-burst/0123456789ab/preview.mp4"),
      "references/hit-burst/0123456789ab/preview.mp4",
    );
    assert.equal(
      referenceMediaKey("mannequin/0123456789ab/model.glb"),
      "references/mannequin/0123456789ab/model.glb",
    );
    assert.equal(referenceMediaKey("hit-burst/0123456789ab/files.json"), null);
  });
});

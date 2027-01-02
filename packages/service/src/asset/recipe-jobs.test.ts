import assert from "node:assert/strict";
import { after, beforeEach, describe, test } from "node:test";
import type { JsonValue } from "@repo/contract/json";
import { recipeJobEnded } from "@repo/contract/asset/recipe-job-wire";
import { creditEntry, generation } from "@repo/db/drizzle-schema";
import { user } from "@repo/db/drizzle-schema-auth";
import { call } from "@orpc/server";
import { z } from "zod";

import type { ORPCContext } from "../orpc.ts";
import type { UpstreamReply, UpstreamRequest } from "../upstream.test-utils.ts";
import { MICRO_PER_USD } from "../credits/credit-ledger.ts";
import { holdRecipe } from "../credits/recipe-metering.ts";
import { startD1 } from "../d1.test-utils.ts";
import { createAuth } from "../identity/auth.ts";
import { openFile } from "../storage/stored-files.ts";
import { startUpstream } from "../upstream.test-utils.ts";
import { blenderRouter } from "../blender/blender-router.ts";
import { assetRouter } from "./asset-router.ts";

const d1 = await startD1();

after(d1.close);

const { db } = d1;

const seedUser = async (balanceMicro: number) => {
  await db.delete(generation);
  await db.delete(creditEntry);
  await db.delete(user);
  await db.insert(user).values({ email: "user-1@vibedgames.com", id: "user-1", name: "User" });

  if (balanceMicro > 0) {
    await db.insert(creditEntry).values({
      deltaMicro: balanceMicro,
      id: "grant:user-1",
      kind: "admin_grant",
      userId: "user-1",
    });
  }
};

interface Job {
  status: "queued" | "running" | "done" | "failed" | "cancelled";
  userId: string;
  final: JsonValue;
  error: string | null;
  outputs: { bytes: number; contentType: string; name: string }[];
  recipe: string;
  seconds?: number;
  idleSeconds?: number;
  endsOnWait?: boolean;
  staleRead?: boolean;
}

const jobs = new Map<string, Job>();
const started: JsonValue[] = [];

const answer = (json: JsonValue, status = 200) => ({ json, status }) satisfies UpstreamReply;

const routeMedia: (request: UpstreamRequest) => UpstreamReply = (request) => {
  const [, _route, id = "", action] = request.url.pathname.split("/");
  const job = jobs.get(id);

  if (action === "start") {
    const body = z
      .object({ recipe: z.string(), userId: z.string() })
      .parse(JSON.parse(request.body));

    started.push(z.json().parse(JSON.parse(request.body)));
    jobs.set(id, {
      error: null,
      final: null,
      outputs: [],
      recipe: body.recipe,
      status: "queued",
      userId: body.userId,
    });

    return answer({ status: "queued" });
  }

  if (!job) {
    return answer({ error: "no such job" }, 404);
  }

  if (action === "out" && request.url.pathname.endsWith("/kept.png")) {
    return { text: "bytes" };
  }

  if (action === "out") {
    return answer({ error: "no longer kept" }, 404);
  }

  if (job.endsOnWait === true && request.url.searchParams.has("wait")) {
    job.status = "done";
  }

  if (action === "cancel") {
    job.status = "cancelled";
    job.error = "Cancelled.";
  }

  if (action === "final") {
    job.final ??= z.json().parse(JSON.parse(request.body));
    job.staleRead = false;
  }

  return answer({
    capSeconds: 120,
    createdAt: 0,
    endedAt: recipeJobEnded(job) ? 1 : null,
    error: job.error,
    final: job.staleRead === true ? null : job.final,
    idleSeconds: job.idleSeconds ?? null,
    outputs: job.outputs,
    recipe: job.recipe,
    result: job.status === "done" ? { frames: 8 } : null,
    seconds: job.status === "queued" ? null : (job.seconds ?? 3),
    status: job.status,
    userId: job.userId,
  });
};

const media = await startUpstream(routeMedia);

after(media.close);

const auth = createAuth({ baseURL: "http://localhost:3000", db, secret: "test-secret" });
const now = new Date();

const contextAs = (userId: string, withMedia = true) => {
  const context: ORPCContext = {
    ai: undefined,
    auth,
    billing: undefined,
    db,
    decision: undefined,
    issueTracker: undefined,
    headers: new Headers(),
    media: undefined,
    mediaJobs: withMedia
      ? {
          fetch: async (request) => {
            const url = new URL(request.url);

            return await fetch(new Request(`${media.origin}${url.pathname}${url.search}`, request));
          },
        }
      : undefined,
    oauthScopes: null,
    productionURL: undefined,
    r2: undefined,
    sendsEmail: false,
    session: {
      session: {
        createdAt: now,
        expiresAt: now,
        id: `session-${userId}`,
        ipAddress: null,
        token: "session-token",
        updatedAt: now,
        userAgent: null,
        userId,
      },
      user: {
        banned: false,
        createdAt: now,
        email: `${userId}@vibedgames.com`,
        emailVerified: true,
        id: userId,
        name: "User",
        role: "user",
        updatedAt: now,
      },
    },
    signing: undefined,
  };

  return context;
};

const r2 = { bucket: d1.bucket, siteUrl: "https://www.vibedgames.com" };

const VIDEO = "https://v3.fal.media/files/clip.mp4";

const PNG = "https://v3.fal.media/files/hero.png";

const submit = async (userId = "user-1", withMedia = true) => {
  const job = await call(
    assetRouter.videoToSheet,
    { video_url: VIDEO, wait_seconds: 0 },
    { context: contextAs(userId, withMedia) },
  );

  assert.ok(job.job_id !== null, "a hosted job has an id");

  return { ...job, job_id: job.job_id };
};

const holdJob = async (jobId: string) =>
  await holdRecipe(db, { jobId, recipe: "video-to-sheet", userId: "user-1" }, { maxRunning: 8 });

const ledgerKinds = async () => {
  const entries = await db.select().from(creditEntry);

  return entries.filter((entry) => entry.id !== "grant:user-1").map((entry) => entry.kind);
};

const generationStatus = async (jobId: string) => {
  const rows = await db.select().from(generation);

  return rows.find((row) => row.requestId === jobId)?.status;
};

const ledgerHas = async (kind: "generation_release") => {
  const kinds = await ledgerKinds();

  return kinds.includes(kind);
};

const sceneCall = async (seconds: number, idleSeconds: number) => {
  const submitted = await call(
    blenderRouter.getSceneInfo,
    { session_id: crypto.randomUUID(), wait_seconds: 0 },
    { context: contextAs("user-1") },
  );

  assert.match(submitted.job_id ?? "", /^rcp_scene_/u);
  const job = jobs.get(submitted.job_id ?? "");
  assert.ok(job);
  Object.assign(job, { idleSeconds, seconds, status: "done" });

  const done = await call(
    assetRouter.status,
    { job_id: submitted.job_id ?? "", wait_seconds: 0 },
    { context: contextAs("user-1") },
  );

  return done.cost_usd;
};

describe("hosted recipe jobs", () => {
  beforeEach(async () => {
    started.length = 0;
    await seedUser(5 * MICRO_PER_USD);
  });

  test("holds credit, starts the job with its files apart from its parameters", async () => {
    const job = await submit();

    assert.equal(job.status, "queued");
    assert.match(job.job_id, /^rcp_tools_/u);
    assert.deepEqual(await ledgerKinds(), ["generation_hold"]);
    assert.deepEqual(started[0], {
      files: [{ field: "video_url", url: VIDEO }],
      params: { cell_width: 256, columns: 8, fps: 12, max_frames: 64, start_seconds: 0 },
      recipe: "video-to-sheet",
      userId: "user-1",
    });
  });

  test("names a stored file's R2 key, which the job reads in place of the URL", async () => {
    const path = `files/${crypto.randomUUID()}/clip.mp4`;
    const url = `https://www.vibedgames.com/${path}`;

    await call(
      assetRouter.videoToSheet,
      { video_url: url, wait_seconds: 0 },
      { context: { ...contextAs("user-1"), r2 } },
    );

    const sent = z.looseObject({ files: z.json() }).parse(started[0]);
    assert.deepEqual(sent.files, [{ field: "video_url", key: path, url }]);
  });

  test("keeps a finished job's outputs in the bucket and returns their URLs", async () => {
    const { job_id: jobId } = await submit();
    const job = jobs.get(jobId);
    assert.ok(job);
    job.status = "done";
    job.outputs = [{ bytes: 5, contentType: "image/png", name: "kept.png" }];

    const context = {
      ...contextAs("user-1"),
      r2,
    };

    const done = await call(assetRouter.status, { job_id: jobId, wait_seconds: 0 }, { context });

    const url = done.outputs[0]?.url ?? "";
    assert.match(url, /^https:\/\/www\.vibedgames\.com\/files\/.+\/kept\.png$/u);
    const stored = await openFile(context, url);
    assert.equal(await stored.text(), "bytes");
  });

  test("on done, settles at the floor and closes the job", async () => {
    const { job_id: jobId } = await submit();
    const job = jobs.get(jobId);
    assert.ok(job);
    job.status = "done";

    const done = await call(
      assetRouter.status,
      { job_id: jobId, wait_seconds: 0 },
      { context: contextAs("user-1") },
    );

    assert.equal(done.status, "done");
    assert.equal(done.cost_usd, 0.01);
    assert.deepEqual(done.outputs, []);
    assert.notEqual(job.final, null);
    assert.deepEqual(done.result, { frames: 8 });
    assert.equal(await generationStatus(jobId), "settled");
  });

  test("bills a Blender session call its seconds plus the warm time it added, with no floor", async () => {
    assert.equal(await sceneCall(2, 30), (2 * 122 + 30 * 43) / MICRO_PER_USD);
    assert.equal(await sceneCall(8, 180), (8 * 122 + 180 * 43) / MICRO_PER_USD);
  });

  test("on failure, releases the hold and reports why", async () => {
    const { job_id: jobId } = await submit();
    const job = jobs.get(jobId);
    assert.ok(job);
    job.status = "failed";
    job.error = "video_url has no video stream.";

    const failed = await call(
      assetRouter.status,
      { job_id: jobId, wait_seconds: 0 },
      { context: contextAs("user-1") },
    );

    assert.equal(failed.status, "failed");
    assert.equal(failed.cost_usd, 0);
    assert.equal(failed.error, "video_url has no video stream.");
    assert.ok(await ledgerHas("generation_release"));
  });

  test("cancel stops a running job and bills the time it ran", async () => {
    const { job_id: jobId } = await submit();
    const job = jobs.get(jobId);
    assert.ok(job);
    Object.assign(job, { seconds: 200, status: "running" });

    const stopped = await call(
      assetRouter.status,
      { action: "cancel", job_id: jobId, wait_seconds: 0 },
      { context: contextAs("user-1") },
    );

    assert.equal(stopped.status, "cancelled");
    assert.equal(stopped.cost_usd, (200 * 72) / MICRO_PER_USD);
    assert.deepEqual(stopped.outputs, []);
    assert.equal(await generationStatus(jobId), "settled");
  });

  test("cancel charges nothing for a job that had not started", async () => {
    const { job_id: jobId } = await submit();
    const job = jobs.get(jobId);
    assert.ok(job);
    Object.assign(job, { seconds: 0, status: "running" });

    const stopped = await call(
      assetRouter.status,
      { action: "cancel", job_id: jobId, wait_seconds: 0 },
      { context: contextAs("user-1") },
    );

    assert.equal(stopped.cost_usd, 0);
    assert.ok(await ledgerHas("generation_release"));
  });

  test("cancel leaves a finished job's outcome and another account's job alone", async () => {
    const { job_id: jobId } = await submit();
    const job = jobs.get(jobId);
    assert.ok(job);

    await assert.rejects(
      call(
        assetRouter.status,
        { action: "cancel", job_id: jobId, wait_seconds: 0 },
        { context: contextAs("user-2") },
      ),
      /No recipe job/u,
    );
    assert.equal(job.status, "queued");

    job.status = "done";

    const done = await call(
      assetRouter.status,
      { action: "cancel", job_id: jobId, wait_seconds: 0 },
      { context: contextAs("user-1") },
    );

    assert.equal(done.status, "done");
  });

  test("an image tool's typed fields become the command's own flags", async () => {
    const context = contextAs("user-1");

    await call(
      assetRouter.chromaClean,
      { decontam: false, image_urls: [PNG, PNG], tolerance: 60, wait_seconds: 0 },
      { context },
    );
    await call(
      assetRouter.sliceSpritesheet,
      {
        action: "walk",
        cols: 4,
        image_url: PNG,
        patch_frames: [4, 6],
        patch_url: PNG,
        rows: 2,
        wait_seconds: 0,
      },
      { context },
    );

    const params = started.map((body) =>
      z.object({ files: z.json(), params: z.record(z.string(), z.json()) }).parse(body),
    );

    assert.deepEqual(params[0]?.params, {
      args: [
        "clean",
        "--input=.",
        "--out-dir=out",
        "--chroma=#00FF00",
        "--no-decontam",
        "--tolerance=60",
      ],
      input_names: ["frame-01.png", "frame-02.png"],
      tool: "chroma-clean",
    });
    assert.deepEqual(params[1]?.params, {
      args: [
        "board.png",
        "--out-dir=out",
        "--json",
        "--character=character.json",
        "--action=walk",
        "--chroma=#00FF00",
        "--cols=4",
        "--patch-frames=4,6",
        "--rows=2",
        "--patch=patch.png",
      ],
      input_names: ["board.png", "patch.png"],
      tool: "slice-spritesheet",
    });
  });

  test("an image tool refuses fields that do not go together before holding anything", async () => {
    await assert.rejects(
      call(
        assetRouter.scaleImage,
        { factor: 2, image_url: PNG, size: "64x64", wait_seconds: 0 },
        { context: contextAs("user-1") },
      ),
      /validation failed/iu,
    );
    assert.deepEqual(await ledgerKinds(), []);
  });

  test("releases the hold when a done job's outputs are no longer kept", async () => {
    const { job_id: jobId } = await submit();
    const job = jobs.get(jobId);
    assert.ok(job);
    job.status = "done";
    job.outputs = [{ bytes: 10, contentType: "image/png", name: "sheet.png" }];

    const done = await call(
      assetRouter.status,
      { job_id: jobId, wait_seconds: 0 },
      { context: contextAs("user-1") },
    );

    assert.equal(done.cost_usd, 0);
    assert.match(done.error ?? "", /no longer kept/u);
    assert.ok(await ledgerHas("generation_release"));
  });

  test("keeps the first final record when two follows finish one job", async () => {
    const { job_id: jobId } = await submit();
    const job = jobs.get(jobId);
    assert.ok(job);
    job.status = "done";

    const follow = async () =>
      await call(
        assetRouter.status,
        { job_id: jobId, wait_seconds: 0 },
        { context: contextAs("user-1") },
      );

    const first = await follow();

    job.outputs = [{ bytes: 10, contentType: "image/png", name: "sheet.png" }];
    job.staleRead = true;

    const second = await follow();

    assert.equal(first.cost_usd, 0.01);
    assert.equal(second.cost_usd, 0.01);
    assert.equal(second.error, null);
  });

  test("hides another account's job", async () => {
    const { job_id: jobId } = await submit();

    await assert.rejects(
      call(
        assetRouter.status,
        { job_id: jobId, wait_seconds: 0 },
        { context: contextAs("user-2") },
      ),
      /No recipe job/u,
    );
  });

  test("refuses a URL off the media hosts before holding anything", async () => {
    await assert.rejects(
      call(
        assetRouter.videoToSheet,
        { video_url: "https://example.com/clip.mp4", wait_seconds: 0 },
        { context: contextAs("user-1") },
      ),
      /only a URL generate/u,
    );
    assert.deepEqual(await ledgerKinds(), []);
  });

  test("refuses at a zero balance, and past eight running jobs", async () => {
    await seedUser(0);
    await assert.rejects(submit(), /insufficient_credits/u);
    assert.deepEqual(await ledgerKinds(), []);

    await seedUser(MICRO_PER_USD);

    const held = await Promise.all(
      Array.from({ length: 8 }, async (_, index) => await holdJob(`rcp_tools_${index}`)),
    );

    assert.ok(held.every(Boolean));
    await assert.rejects(submit(), /already running/u);
  });

  test("names the jobs in the way, and makes room itself when one has ended", async () => {
    const held = await Promise.all(Array.from({ length: 8 }, async () => await submit()));

    await assert.rejects(submit(), (error: Error) =>
      held.every((job) => error.message.includes(job.job_id)),
    );

    const ended = jobs.get(held[1]?.job_id ?? "");
    assert.ok(ended);
    ended.status = "done";
    const next = await submit();
    assert.equal(next.status, "queued");
  });

  test("waits for a job to end when the account is full, then starts", async () => {
    const [first] = await Promise.all(Array.from({ length: 8 }, async () => await submit()));
    const job = jobs.get(first?.job_id ?? "");
    assert.ok(job);
    job.endsOnWait = true;

    const next = await submit();
    assert.equal(next.status, "queued");
    assert.equal(started.length, 9);
  });

  test("runs eight jobs when ten are submitted at once", async () => {
    const outcomes = await Promise.allSettled(
      Array.from({ length: 10 }, async () => await submit()),
    );

    const refused = outcomes.filter((outcome) => outcome.status === "rejected");
    assert.equal(started.length, 8);
    assert.equal(refused.length, 2);

    for (const { reason } of refused) {
      assert.match(String(reason), /already running/u);
    }
  });

  test("starts one job when a nearly broke account submits ten at once", async () => {
    await seedUser(1);

    const outcomes = await Promise.allSettled(
      Array.from({ length: 10 }, async () => await submit()),
    );

    const refused = outcomes.filter((outcome) => outcome.status === "rejected");
    assert.equal(started.length, 1);
    assert.equal(refused.length, 9);

    for (const { reason } of refused) {
      assert.match(String(reason), /insufficient_credits/u);
    }
  });

  test("gives back the hold of a job that never started, so the account can submit again", async () => {
    await seedUser(1);
    assert.ok(await holdJob("rcp_tools_neverstarted"));
    await assert.rejects(submit(), /insufficient_credits/u);

    await db.update(generation).set({ createdAt: new Date(Date.now() - 11 * 60 * 1000) });
    await submit();
    assert.equal(await generationStatus("rcp_tools_neverstarted"), "released");
  });

  test("answers 412 with the local way where no recipe service is bound", async () => {
    await assert.rejects(submit("user-1", false), /vg asset video-to-sheet/u);
  });
});

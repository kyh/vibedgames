import { runInOrder } from "@repo/contract/run-in-order";
import assert from "node:assert/strict";
import { after, describe, test } from "node:test";
import type { JsonValue } from "@repo/contract/json";
import { creditEntry, generation } from "@repo/db/drizzle-schema";
import { user } from "@repo/db/drizzle-schema-auth";
import { call, ORPCError } from "@orpc/server";
import { z } from "zod";

import { createAuth } from "../identity/auth.ts";
import { eq } from "@repo/db";
import {
  getBalanceMicro,
  holdGeneration,
  MICRO_PER_USD,
  newReservationId,
} from "../credits/credit-ledger.ts";
import type { ORPCContext } from "../orpc.ts";
import { startD1 } from "../d1.test-utils.ts";
import { startUpstream } from "../upstream.test-utils.ts";
import type { UpstreamReply } from "../upstream.test-utils.ts";
import { forward, generateRouter } from "./generate-router.ts";

const d1 = await startD1();

after(d1.close);

const { db } = d1;

const seedUser = async () => {
  await db.delete(generation);
  await db.delete(creditEntry);
  await db.delete(user);
  await db.insert(user).values({ email: "user@vibedgames.com", id: "user-1", name: "User" });
  await db.insert(creditEntry).values({
    deltaMicro: 20 * MICRO_PER_USD,
    id: "grant:user-1",
    kind: "admin_grant",
    userId: "user-1",
  });
};

const heldGeneration = async () => {
  const [held] = await db
    .select({
      holdMicro: generation.holdMicro,
      unit: generation.unit,
      unitPriceMicro: generation.unitPriceMicro,
    })
    .from(generation);

  return held ?? null;
};

const ledgerWrites = async () => {
  const generations = await db.select().from(generation);
  const entries = await db.select().from(creditEntry);

  return [...generations, ...entries.filter((entry) => entry.id !== "grant:user-1")];
};

const auth = createAuth({ baseURL: "http://localhost:3000", db, secret: "test-secret" });

const now = new Date();

const contextAs: (role: string) => ORPCContext = (role) => ({
  ai: undefined,
  auth,
  billing: undefined,
  db,
  decision: undefined,
  issueTracker: undefined,
  mediaJobs: undefined,
  headers: new Headers(),
  media,
  oauthScopes: null,
  productionURL: undefined,
  r2: undefined,
  session: {
    session: {
      createdAt: now,
      expiresAt: now,
      id: "session-1",
      ipAddress: null,
      token: "session-token",
      updatedAt: now,
      userAgent: null,
      userId: "user-1",
    },
    user: {
      banned: false,
      createdAt: now,
      email: "user@vibedgames.com",
      emailVerified: true,
      id: "user-1",
      name: "User",
      role,
      updatedAt: now,
    },
  },
  sendsEmail: false,
  signing: undefined,
});

type Upstream = () => UpstreamReply;

const json = (status: number, body: JsonValue) => () => ({ json: body, status });

const unreachable: Upstream = () => ({ drop: true });

const priceList = (endpointId: string) =>
  json(200, {
    has_more: false,
    next_cursor: null,
    prices: [{ currency: "USD", endpoint_id: endpointId, unit: "image", unit_price: 0.025 }],
  })();

interface Routes {
  estimate: Upstream;
  price: (endpointId: string) => UpstreamReply;
  other: (url: URL) => UpstreamReply;
}

const queued: Upstream = () => ({ json: { request_id: "request-1" } });
let routes: Routes = { estimate: unreachable, other: queued, price: priceList };

const targetOf = (url: URL) => {
  const [, target = "", ...rest] = url.pathname.split("/");

  return new URL(`/${rest.join("/")}${url.search}`, `https://${target}.upstream`);
};

const upstream = await startUpstream((request) => {
  const url = targetOf(request.url);

  if (url.hostname === "platform.upstream" && url.pathname === "/v1/models/pricing") {
    return routes.price(url.searchParams.get("endpoint_id") ?? "");
  }

  if (url.hostname === "platform.upstream" && url.pathname === "/v1/models/pricing/estimate") {
    return routes.estimate();
  }

  return routes.other(url);
});

after(upstream.close);

const media = {
  fal: "fal-test-key",
  falDocsBaseUrl: `${upstream.origin}/docs`,
  falPlatformBaseUrl: `${upstream.origin}/platform`,
  falQueueBaseUrl: `${upstream.origin}/queue`,
};

const fetchedUrls = () => upstream.requests.map((request) => targetOf(request.url));

const stubFal = async ({
  estimate = json(404, { error: { message: "Endpoint(s) not found", type: "not_found" } }),
  price = priceList,
}: {
  estimate?: Upstream;
  price?: (endpointId: string) => UpstreamReply;
} = {}) => {
  await seedUser();
  upstream.requests.length = 0;
  routes = { estimate, other: queued, price };
};

const ranOnQueue = () => fetchedUrls().some((url) => url.hostname === "queue.upstream");

const submit = async (path: string, role: string) =>
  await forward(contextAs(role), { method: "POST", path, target: "queue" });

describe("forward path", () => {
  test("refuses a path the URL parser would rewrite, before anything is fetched", async () => {
    const rewritten = [
      "/owner\\model",
      "/fal-ai\\flux/dev",
      "/fal-ai/flux/./dev",
      "/fal-ai/flux/%2E/dev",
      "/fal-ai/flux/../dev",
      "/fal-ai/fl\tux/dev",
      "/fal-ai/flux\r/dev",
      "/fal-ai/flux/dev\n",
      "/fal-ai/flux/dev ",
      "/fal-ai/flux dev",
      "/fal-ai/flüx/dev",
    ];

    await runInOrder(rewritten, async (path) => {
      await stubFal();
      await assert.rejects(submit(path, "user"), { code: "BAD_REQUEST" }, JSON.stringify(path));
      assert.deepEqual(fetchedUrls(), [], JSON.stringify(path));
    });
  });

  test("refuses a queue path fal would decode, case-fold or read past, and only a queue path", async () => {
    const folded: { method: "GET" | "POST"; path: string }[] = [
      { method: "POST", path: "/fal-ai/fl%75x/dev" },
      { method: "POST", path: "/FAL-AI/FLUX/DEV" },
      { method: "POST", path: "/fal-ai/Flux/dev" },
      { method: "GET", path: "/fal-ai/flux/%72equests/request-1" },
      { method: "GET", path: "/fal-ai/flux/requests/request-1/%73tatus" },
      { method: "GET", path: "/fal-ai/flux/REQUESTS/request-1" },
      { method: "GET", path: "/fal-ai/flux/requests/REQUEST-1/status" },
      { method: "GET", path: "/fal-ai/flux/requests/request-1;x" },
      { method: "GET", path: "/fal-ai/flux/requests/request-1;x/status" },
      { method: "POST", path: "/fal-ai/flux/dev,fal-ai/flux/schnell" },
      { method: "POST", path: "/fal-ai/flux:dev" },
      { method: "POST", path: "/fal-ai/flux@1/dev" },
      { method: "POST", path: "/fal-ai/flux/dev+" },
    ];

    await runInOrder(folded, async ({ method, path }) => {
      await stubFal();
      await assert.rejects(
        forward(contextAs("user"), { method, path, target: "queue" }),
        { code: "BAD_REQUEST" },
        path,
      );
      assert.deepEqual(fetchedUrls(), [], path);
    });

    const elsewhere: { path: string; target: "platform" | "docs" }[] = [
      { path: "/v1/models/Fal%2Dai", target: "platform" },
      { path: "/v1/models/a,b;c", target: "platform" },
      { path: "/docs/MCP", target: "docs" },
    ];

    await runInOrder(elsewhere, async ({ path, target }) => {
      await stubFal();
      await forward(contextAs("user"), { method: "GET", path, target });
      assert.deepEqual(
        fetchedUrls().map((url) => url.pathname),
        [path],
        target,
      );
    });
  });

  test("prices the endpoint fal is asked to run", async () => {
    const accepted = [
      "/fal-ai/flux/dev",
      "/fal-ai/flux-pro/v1.1-ultra",
      "/fal-ai/kling-video/v2.1/master/text-to-video",
      "/fal-ai/flux/schnell/",
    ];

    await runInOrder(accepted, async (path) => {
      await stubFal();
      await submit(path, "user");

      const priced = fetchedUrls().find(
        (url) => url.hostname === "platform.upstream" && url.pathname === "/v1/models/pricing",
      );

      const ran = fetchedUrls().find((url) => url.hostname === "queue.upstream");
      assert.ok(priced && ran, `${path} was not priced and sent`);
      assert.equal(
        priced.searchParams.get("endpoint_id"),
        ran.pathname.split("/").filter(Boolean).join("/"),
        path,
      );
    });
  });
});

describe("forward submit", () => {
  test("refuses a member's submit to an endpoint no price is published for", async () => {
    const unpriced = {
      "a 400": json(400, {
        error: { message: "Invalid request parameters", type: "validation_error" },
      }),
      "a 404": json(404, { error: { message: "Endpoint(s) not found", type: "not_found" } }),
      "an empty price list": json(200, { has_more: false, next_cursor: null, prices: [] }),
    };

    await runInOrder(Object.entries(unpriced), async ([answer, price]) => {
      await stubFal({ price });
      await assert.rejects(
        submit("/fal-ai/flux/dex", "user"),
        {
          code: "BAD_REQUEST",
          message: /^unknown_endpoint: no price is published for "fal-ai\/flux\/dex"/u,
        },
        answer,
      );
      assert.ok(!ranOnQueue(), `ran on ${answer}`);
      assert.deepEqual(await ledgerWrites(), [], answer);
    });
  });

  test("refuses a broke member's submit without pointing at a way to add credit", async () => {
    await stubFal();
    await db.delete(creditEntry);

    await assert.rejects(submit("/fal-ai/flux/dev", "user"), {
      code: "FORBIDDEN",
      message:
        "insufficient_credits: your balance is $0.00. Generation is paused until the account has credit.",
    });
    assert.ok(!ranOnQueue());
  });

  test("says generation is paused when our provider account is out of money", async () => {
    await stubFal();
    routes = {
      ...routes,
      other: json(403, {
        detail: "User is locked. Reason: Exhausted balance. Top up your balance.",
      }),
    };

    const before = await getBalanceMicro(db, "user-1");

    await assert.rejects(submit("/fal-ai/flux/dev", "user"), (error) => {
      assert.ok(error instanceof ORPCError);
      assert.equal(error.code, "SERVICE_UNAVAILABLE");
      assert.match(error.message, /Generation is paused/u);
      assert.doesNotMatch(error.message, /top up|locked/iu);
      assert.match(JSON.stringify(error.data), /Do not retry/u);

      return true;
    });
    assert.equal(await getBalanceMicro(db, "user-1"), before);
  });

  test("bills every queue POST as a submit, whatever `requests` segment it holds", async () => {
    const posts = [
      "/owner/model/sub/requests",
      "/fal-ai/flux/requests",
      "/fal-ai/flux/requests/request-1/status",
    ];

    await runInOrder(posts, async (path) => {
      await stubFal();
      await submit(path, "user");

      const priced = fetchedUrls().find(
        (url) => url.hostname === "platform.upstream" && url.pathname === "/v1/models/pricing",
      );

      assert.equal(priced?.searchParams.get("endpoint_id"), path.slice(1), path);
      assert.ok(await heldGeneration(), `${path} was not held`);
    });

    await stubFal({
      price: json(404, { error: { message: "Endpoint(s) not found", type: "not_found" } }),
    });

    await assert.rejects(submit("/owner/unpriced/sub/requests", "user"), {
      code: "BAD_REQUEST",
      message: /^unknown_endpoint:/u,
    });
    assert.ok(!ranOnQueue());
  });

  test("submits on the default hold when pricing cannot answer", async () => {
    const down = {
      "a 429": json(429, { error: { message: "Rate limit exceeded", type: "rate_limited" } }),
      "a 503": json(503, { error: { message: "Service unavailable", type: "server_error" } }),
      "no answer": unreachable,
    };

    await runInOrder(Object.entries(down), async ([answer, price]) => {
      await stubFal({ estimate: unreachable, price });
      await submit("/fal-ai/pricing-down/model", "user");
      assert.ok(ranOnQueue(), `did not run on ${answer}`);
      assert.deepEqual(
        await heldGeneration(),
        { holdMicro: 100_000, unit: null, unitPriceMicro: null },
        answer,
      );
    });
  });

  test("lets an admin submit to an endpoint no price is published for, on the default hold", async () => {
    await stubFal({
      price: json(404, { error: { message: "Endpoint(s) not found", type: "not_found" } }),
    });

    await submit("/fal-ai/unpriced/for-admin", "admin");
    assert.ok(ranOnQueue());
    assert.deepEqual(await heldGeneration(), {
      holdMicro: 100_000,
      unit: null,
      unitPriceMicro: null,
    });
  });

  test("holds a priced endpoint at its estimate, else one unit, and keeps its unit price", async () => {
    await stubFal({ estimate: json(200, { total_cost: 0.05 }) });
    await submit("/fal-ai/priced/with-history", "user");
    assert.ok(ranOnQueue());
    assert.deepEqual(await heldGeneration(), {
      holdMicro: 50_000,
      unit: "image",
      unitPriceMicro: 25_000,
    });

    await stubFal();
    await submit("/fal-ai/priced/first-run", "user");
    assert.ok(ranOnQueue());
    assert.deepEqual(await heldGeneration(), {
      holdMicro: 25_000,
      unit: "image",
      unitPriceMicro: 25_000,
    });
  });
});

const setBalance = async (micro: number) => {
  await db.update(creditEntry).set({ deltaMicro: micro }).where(eq(creditEntry.id, "grant:user-1"));
};

const jobPerSubmit = () => {
  let jobs = 0;

  return () => {
    jobs += 1;

    return { json: { request_id: `request-${jobs}`, status: "IN_QUEUE" } };
  };
};

const statuses = async () => {
  const rows = await db.select().from(generation);

  return rows.map((row) => row.status);
};

describe("forward reservation", () => {
  test("starts one job when a nearly broke member submits ten at once", async () => {
    await stubFal();
    await setBalance(10_000);
    routes = { ...routes, other: jobPerSubmit() };

    const outcomes = await Promise.allSettled(
      Array.from({ length: 10 }, async () => await submit("/fal-ai/flux/dev", "user")),
    );

    const refused = outcomes.filter((outcome) => outcome.status === "rejected");
    assert.equal(refused.length, 9);

    for (const { reason } of refused) {
      assert.match(String(reason), /insufficient_credits/u);
    }

    assert.equal(fetchedUrls().filter((url) => url.hostname === "queue.upstream").length, 1);
    assert.equal(await getBalanceMicro(db, "user-1"), 10_000 - 25_000);
  });

  test("starts every job an admin submits at once, at any balance", async () => {
    await stubFal();
    await setBalance(-10_000);
    routes = { ...routes, other: jobPerSubmit() };

    await Promise.all(
      Array.from({ length: 5 }, async () => await submit("/fal-ai/flux/dev", "admin")),
    );
    assert.equal(await getBalanceMicro(db, "user-1"), -10_000 - 5 * 25_000);
  });

  test("debits before the provider is asked, then files the hold under the job it names", async () => {
    await stubFal();
    const seen: Promise<[string[], number]>[] = [];

    routes = {
      ...routes,
      other: () => {
        seen.push(Promise.all([statuses(), getBalanceMicro(db, "user-1")]));

        return { json: { request_id: "request-1" } };
      },
    };

    await submit("/fal-ai/flux/dev", "user");
    assert.deepEqual(await Promise.all(seen), [[["held"], 20 * MICRO_PER_USD - 25_000]]);

    const entries = await db
      .select()
      .from(creditEntry)
      .where(eq(creditEntry.kind, "generation_hold"));

    assert.deepEqual(
      entries.map(({ deltaMicro, id, requestId }) => ({ deltaMicro, id, requestId })),
      [{ deltaMicro: -25_000, id: "hold:request-1", requestId: "request-1" }],
    );

    routes = {
      ...routes,
      other: onQueue({ "/fal-ai/flux/requests/request-1/status": { status: "FAILED" } }),
    };
    await forward(contextAs("user"), {
      method: "GET",
      path: "/fal-ai/flux/requests/request-1/status",
      target: "queue",
    });
    assert.equal(await getBalanceMicro(db, "user-1"), 20 * MICRO_PER_USD);
  });

  test("gives the hold back when the provider starts no job", async () => {
    const failures = {
      "a refusal": json(422, { detail: "bad prompt" }),
      "an answer that is not JSON": () => ({ text: "<html>" }),
      "no answer": unreachable,
      "no request id": json(200, { status: "IN_QUEUE" }),
    };

    await runInOrder(Object.entries(failures), async ([answer, other]) => {
      await stubFal();
      routes = { ...routes, other };
      await submit("/fal-ai/flux/dev", "user").catch(() => null);
      assert.ok(ranOnQueue(), answer);
      assert.deepEqual(await statuses(), ["released"], answer);
      assert.equal(await getBalanceMicro(db, "user-1"), 20 * MICRO_PER_USD, answer);
    });
  });

  test("gives back a reservation whose submit died, so the account can submit again", async () => {
    await stubFal();
    await setBalance(10_000);

    const stranded = {
      endpointId: "fal-ai/flux/dev",
      holdMicro: 25_000,
      requestId: newReservationId(),
      unit: "image",
      unitPriceMicro: 25_000,
      userId: "user-1",
    };

    assert.ok(await holdGeneration(db, stranded));
    await assert.rejects(submit("/fal-ai/flux/dev", "user"), /insufficient_credits/u);

    await db.update(generation).set({ createdAt: new Date(Date.now() - 11 * 60 * 1000) });
    assert.equal(await getBalanceMicro(db, "user-1"), 10_000);
    await submit("/fal-ai/flux/dev", "user");
    const settled = await statuses();
    assert.deepEqual(settled.toSorted(), ["held", "released"]);
  });
});

describe("forward errors", () => {
  const BRAND = /\bfal\b(?!-)/iu;

  test("names no provider when an upstream call fails", async () => {
    await stubFal();
    routes = { ...routes, other: json(500, { detail: "boom" }) };
    await assert.rejects(
      forward(contextAs("user"), {
        method: "GET",
        path: "/fal-ai/flux/requests/request-1/status",
        target: "queue",
      }),
      (error: Error) => {
        assert.match(error.message, /failed \(500\)/u);
        assert.doesNotMatch(error.message, BRAND);

        return true;
      },
    );
  });

  test("names no provider when media is not configured", async () => {
    await assert.rejects(
      forward(
        { ...contextAs("user"), media: undefined },
        { method: "GET", path: "/v1/models", target: "platform" },
      ),
      (error: Error) => {
        assert.doesNotMatch(error.message, BRAND);

        return true;
      },
    );
  });
});

describe("generate.upload", () => {
  const signing = { baseUrl: "https://vibedgames.com", secret: "test-secret" };

  test("signs a PUT for the file its URL serves, asking no provider", async () => {
    await stubFal();

    const slot = await call(
      generateRouter.upload,
      { content_type: "image/png", file_name: "my ref.png" },
      {
        context: {
          ...contextAs("user"),
          media: undefined,
          r2: { bucket: d1.bucket, siteUrl: "https://www.vibedgames.com" },
          signing,
        },
      },
    );

    assert.match(
      slot.file_url,
      /^https:\/\/www\.vibedgames\.com\/files\/[0-9a-f-]{36}\/my_ref\.png$/u,
    );
    assert.deepStrictEqual(slot.headers, { "content-type": "image/png" });
    const upload = new URL(slot.upload_url);
    assert.strictEqual(upload.origin + upload.pathname, "https://vibedgames.com/api/upload");
    assert.strictEqual(`/${upload.searchParams.get("key")}`, new URL(slot.file_url).pathname);
    assert.deepStrictEqual(upstream.requests, []);
  });
});

const queueHops = () =>
  fetchedUrls()
    .filter((url) => url.hostname === "queue.upstream")
    .map((url) => `${url.pathname}${url.search}`);

const onQueue = (replies: Record<string, JsonValue>) => (url: URL) => {
  const body = replies[`${url.pathname}${url.search}`];

  return body === undefined ? { json: { error: "unexpected hop" }, status: 404 } : { json: body };
};

describe("generate.run", () => {
  test("submits the full endpoint and fetches the output from its app once completed", async () => {
    await stubFal();
    routes = {
      ...routes,
      other: onQueue({
        "/fal-ai/flux/dev": { request_id: "request-1", status: "COMPLETED" },
        "/fal-ai/flux/requests/request-1": { images: [{ url: "https://media.example/a.png" }] },
      }),
    };

    const run = await call(
      generateRouter.run,
      { endpoint_id: "fal-ai/flux/dev", input: { prompt: "a cat" }, wait_seconds: 0 },
      { context: contextAs("user") },
    );

    assert.deepStrictEqual(run, {
      endpoint_id: "fal-ai/flux/dev",
      request_id: "request-1",
      result: { images: [{ url: "https://media.example/a.png" }] },
      status: "COMPLETED",
    });
    assert.deepStrictEqual(queueHops(), ["/fal-ai/flux/dev", "/fal-ai/flux/requests/request-1"]);
    assert.ok(await heldGeneration(), "the submit was not held against the ledger");
  });

  test("returns the request id without polling when it may not wait", async () => {
    await stubFal();
    routes = {
      ...routes,
      other: onQueue({ "/fal-ai/flux/dev": { request_id: "request-1", status: "IN_QUEUE" } }),
    };

    const run = await call(
      generateRouter.run,
      { endpoint_id: "fal-ai/flux/dev", input: {}, wait_seconds: 0 },
      { context: contextAs("user") },
    );

    assert.deepStrictEqual(run, {
      endpoint_id: "fal-ai/flux/dev",
      request_id: "request-1",
      result: null,
      status: "IN_QUEUE",
    });
    assert.deepStrictEqual(queueHops(), ["/fal-ai/flux/dev"]);
  });

  test("holds an endpoint id to the queue path rules", async () => {
    await stubFal();
    await assert.rejects(
      call(
        generateRouter.run,
        { endpoint_id: "FAL-AI/FLUX/DEV", input: {}, wait_seconds: 0 },
        { context: contextAs("user") },
      ),
      { code: "BAD_REQUEST" },
    );
    assert.equal(ranOnQueue(), false);
  });
});

describe("generate.status", () => {
  test("reaches a job's status, with logs, and its output on the endpoint's app", async () => {
    await stubFal();
    routes = {
      ...routes,
      other: onQueue({
        "/fal-ai/flux/requests/request-1": { images: [] },
        "/fal-ai/flux/requests/request-1/status?logs=1": { logs: [], status: "IN_PROGRESS" },
      }),
    };

    const context = { context: contextAs("user") };
    const job = { endpoint_id: "fal-ai/flux/dev", request_id: "request-1" };

    assert.deepStrictEqual(
      await call(generateRouter.status, { ...job, action: "status", logs: true }, context),
      { logs: [], status: "IN_PROGRESS" },
    );
    assert.deepStrictEqual(
      await call(generateRouter.status, { ...job, action: "result", logs: false }, context),
      { images: [] },
    );
  });

  test("waits for a running job, and says so when its result isn't ready", async () => {
    await stubFal();
    let polls = 0;
    const status = "/fal-ai/flux/requests/request-1/status";

    routes = {
      ...routes,
      other: (url) => {
        polls += 1;

        return onQueue({ [status]: { status: polls < 3 ? "IN_PROGRESS" : "COMPLETED" } })(url);
      },
    };

    const context = { context: contextAs("user") };
    const job = { endpoint_id: "fal-ai/flux/dev", request_id: "request-1" };

    await assert.rejects(
      call(generateRouter.status, { ...job, action: "result" }, context),
      /still running \(IN_PROGRESS\)/u,
    );
    polls = 1;
    assert.deepStrictEqual(
      await call(generateRouter.status, { ...job, wait_seconds: 5 }, context),
      { status: "COMPLETED" },
    );
  });
});

describe("generate.status cancel", () => {
  test("still polls the job, which refunds its hold, when the cancel itself is refused", async () => {
    await stubFal();
    routes = {
      ...routes,
      other: onQueue({ "/fal-ai/flux/requests/request-1/status": { status: "FAILED" } }),
    };

    await assert.rejects(
      call(
        generateRouter.status,
        { action: "cancel", endpoint_id: "fal-ai/flux/dev", request_id: "request-1" },
        { context: contextAs("user") },
      ),
    );
    assert.deepStrictEqual(queueHops(), [
      "/fal-ai/flux/requests/request-1/cancel",
      "/fal-ai/flux/requests/request-1/status",
    ]);
  });
});

describe("generate catalog", () => {
  test("spells a model search as the platform's query", async () => {
    await stubFal();
    routes = { ...routes, other: json(200, { models: [] }) };

    await call(
      generateRouter.models,
      {
        category: "text-to-image",
        endpoint_id: ["fal-ai/flux/dev"],
        expand: ["openapi-3.0"],
        limit: 5,
        query: "pixel art",
        status: "all",
      },
      { context: contextAs("user") },
    );

    const [asked] = fetchedUrls();
    assert.strictEqual(asked?.pathname, "/v1/models");
    assert.deepStrictEqual(
      [...(asked?.searchParams ?? [])],
      [
        ["limit", "5"],
        ["q", "pixel art"],
        ["category", "text-to-image"],
        ["endpoint_id", "fal-ai/flux/dev"],
        ["expand", "openapi-3.0"],
      ],
    );
  });

  test("asks for one model's OpenAPI document as its schema", async () => {
    await stubFal();
    routes = { ...routes, other: json(200, { models: [] }) };

    await call(
      generateRouter.schema,
      { endpoint_id: "fal-ai/flux/dev", format: "openapi" },
      { context: contextAs("user") },
    );

    const [asked] = fetchedUrls();
    assert.strictEqual(
      `${asked?.pathname}${asked?.search}`,
      "/v1/models?endpoint_id=fal-ai%2Fflux%2Fdev&limit=1&expand=openapi-3.0",
    );
  });
});

describe("generate assets", () => {
  test("edits on the image model's edit endpoint, with the typed fields over the options", async () => {
    await stubFal();
    routes = { ...routes, other: json(200, { request_id: "request-1", status: "IN_QUEUE" }) };

    await call(
      generateRouter.image,
      {
        image_urls: ["https://media.example/a.png"],
        options: { prompt: "ignored", seed: 7 },
        prompt: "make it night",
        wait_seconds: 0,
      },
      { context: contextAs("user") },
    );

    const submitted = upstream.requests.find(
      (request) => targetOf(request.url).hostname === "queue.upstream",
    );

    assert.equal(submitted && targetOf(submitted.url).pathname, "/openai/gpt-image-2.6/flare/edit");
    assert.deepStrictEqual(JSON.parse(submitted?.body ?? "null"), {
      image_urls: ["https://media.example/a.png"],
      prompt: "make it night",
      seed: 7,
    });
  });

  test("models a subject from front, left and back views in the order the model reads", async () => {
    await stubFal();
    routes = { ...routes, other: json(200, { request_id: "request-1", status: "IN_QUEUE" }) };

    await call(
      generateRouter.model3d,
      {
        back_url: "https://media.example/back.png",
        image_url: "https://media.example/front.png",
        left_url: "https://media.example/left.png",
        pose_mode: "a-pose",
        triangles: 500,
        wait_seconds: 0,
      },
      { context: contextAs("user") },
    );

    const submitted = upstream.requests.find(
      (request) => targetOf(request.url).hostname === "queue.upstream",
    );

    assert.equal(submitted && targetOf(submitted.url).pathname, "/tripo3d/h3.5/multiview-to-3d");
    assert.deepStrictEqual(JSON.parse(submitted?.body ?? "null"), {
      face_limit: 1000,
      image_urls: [
        "https://media.example/front.png",
        "https://media.example/left.png",
        "https://media.example/back.png",
      ],
    });
  });

  test("sends music and video lengths in the units each model reads", async () => {
    await stubFal();
    routes = { ...routes, other: json(200, { request_id: "request-1", status: "IN_QUEUE" }) };
    const context = contextAs("user");
    const prompt = "a calm harbour";

    await call(
      generateRouter.music,
      { duration_seconds: 12.5, prompt, wait_seconds: 0 },
      { context },
    );
    await call(generateRouter.video, { duration_seconds: 8, prompt, wait_seconds: 0 }, { context });

    const lengths = upstream.requests
      .filter((request) => targetOf(request.url).hostname === "queue.upstream")
      .map(({ body }) =>
        z
          .object({ duration: z.string().optional(), music_length_ms: z.number().optional() })
          .parse(JSON.parse(body)),
      );

    assert.deepStrictEqual(lengths, [{ music_length_ms: 12_500 }, { duration: "8" }]);
  });

  test("models a front and a back without a side on the model that takes any views", async () => {
    await stubFal();
    routes = { ...routes, other: json(200, { request_id: "request-1", status: "IN_QUEUE" }) };

    await call(
      generateRouter.model3d,
      {
        back_url: "https://media.example/back.png",
        image_url: "https://media.example/front.png",
        pose_mode: "a-pose",
        wait_seconds: 0,
      },
      { context: contextAs("user") },
    );

    const submitted = upstream.requests.find(
      (request) => targetOf(request.url).hostname === "queue.upstream",
    );

    assert.equal(submitted && targetOf(submitted.url).pathname, "/meshy/v7.1/multi-image-to-3d");
    assert.deepStrictEqual(JSON.parse(submitted?.body ?? "null"), {
      image_urls: ["https://media.example/front.png", "https://media.example/back.png"],
      pose_mode: "a-pose",
    });
  });

  test("refuses a back view without the front, before anything is fetched", async () => {
    await stubFal();
    await assert.rejects(
      call(
        generateRouter.model3d,
        { back_url: "https://media.example/back.png", prompt: "a knight", wait_seconds: 0 },
        { context: contextAs("user") },
      ),
      { code: "BAD_REQUEST" },
    );
    assert.deepEqual(fetchedUrls(), []);
  });

  test("refuses a video's last frame without its first, before anything is fetched", async () => {
    await stubFal();
    await assert.rejects(
      call(
        generateRouter.video,
        { end_image_url: "https://media.example/z.png", prompt: "a run", wait_seconds: 0 },
        { context: contextAs("user") },
      ),
      { code: "BAD_REQUEST" },
    );
    assert.deepEqual(fetchedUrls(), []);
  });
});

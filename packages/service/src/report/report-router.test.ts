import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";
import { call, ORPCError } from "@orpc/server";
import { z } from "zod";

import { startD1 } from "../d1.test-utils.ts";
import { createAuth } from "../identity/auth.ts";
import type { ORPCContext } from "../orpc.ts";
import { startUpstream } from "../upstream.test-utils.ts";
import type { UpstreamReply } from "../upstream.test-utils.ts";
import { REPORTS_PER_HOUR } from "./report-allowance.ts";
import { fileIssue, reportRouter } from "./report-router.ts";

const issueOf = (number: number, title: string, state = "open") => ({
  html_url: `https://github.com/kyh/vibedgames/issues/${number}`,
  number,
  state,
  title,
});

let known: ReturnType<typeof issueOf>[] = [];
let created: UpstreamReply = {};

const listed = (query: URLSearchParams) =>
  known
    .filter(({ state }) => query.get("state") === "all" || state === query.get("state"))
    .slice(0, Number(query.get("per_page")));

const upstream = await startUpstream((request) =>
  request.method === "GET" ? { json: listed(request.url.searchParams) } : created,
);

after(upstream.close);

const REPORTED =
  "Tell the person what you reported, with this link, then carry on another way. Do not report it again.";

const input = {
  problem: "deploy answers 500 for a valid slug.",
  title: "deploy returns 500 for a valid slug",
  tool_name: "deploy",
};

beforeEach(() => {
  upstream.requests.length = 0;
  known = [];
  created = { json: issueOf(7, input.title), status: 201 };
});

const tracker = { apiBaseUrl: upstream.origin, token: "github-token" };
const reporter = { program: "claude-code/2.1.0", signedIn: false };

const d1 = await startD1();

after(d1.close);

const { db } = d1;

const context: ORPCContext = {
  ai: undefined,
  artifacts: undefined,
  auth: createAuth({ baseURL: "http://localhost:3000", db, secret: "test-secret" }),
  billing: undefined,
  db,
  decision: undefined,
  headers: new Headers(),
  issueTracker: tracker,
  media: undefined,
  mediaJobs: undefined,
  oauthScopes: null,
  productionURL: undefined,
  r2: undefined,
  sendsEmail: false,
  session: null,
  signing: undefined,
};

const errorData = z.object({ guidance: z.string() });

const refusalOf = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    if (error instanceof ORPCError) {
      return { code: String(error.code), guidance: errorData.parse(error.data).guidance };
    }

    throw error;
  }

  return { code: "no error", guidance: "" };
};

const posts = () => upstream.requests.filter((request) => request.method === "POST");

test("opens an issue with both labels and says who sent it", async () => {
  assert.deepEqual(await fileIssue(tracker, input, reporter), {
    created: true,
    guidance: REPORTED,
    issueUrl: "https://github.com/kyh/vibedgames/issues/7",
    number: 7,
  });

  const [post] = posts();
  assert.equal(post?.url.pathname, "/repos/kyh/vibedgames/issues");
  assert.equal(post?.headers.authorization, "Bearer github-token");

  const sent = z
    .object({ body: z.string(), labels: z.array(z.string()), title: z.string() })
    .parse(JSON.parse(post?.body ?? "null"));

  assert.deepEqual(sent.labels, ["bug", "agent reported"]);
  assert.equal(sent.title, input.title);
  assert.match(sent.body, /claude-code\/2\.1\.0/u);
});

test("names the CLI by its version", async () => {
  await call(reportRouter.issue, input, {
    context: { ...context, headers: new Headers({ "user-agent": "node", "x-vg-cli": "0.14.0" }) },
  });

  assert.match(posts()[0]?.body ?? "", /vg 0\.14\.0/u);
});

test("answers with the open issue that has the title, not a copy", async () => {
  known = [issueOf(3, input.title.toUpperCase())];

  assert.deepEqual(await fileIssue(tracker, input, reporter), {
    created: false,
    guidance: REPORTED,
    issueUrl: "https://github.com/kyh/vibedgames/issues/3",
    number: 3,
  });
  assert.equal(posts().length, 0);
});

test("finds an open report behind a hundred newer closed ones", async () => {
  const closed = Array.from({ length: 100 }, (_, index) =>
    issueOf(index + 10, `Closed ${index}`, "closed"),
  );

  known = [...closed, issueOf(3, input.title)];

  const filed = await fileIssue(tracker, input, reporter);
  assert.deepEqual([filed.created, filed.number], [false, 3]);
});

test("files again once the earlier issue is closed", async () => {
  known = [issueOf(3, input.title, "closed")];

  const filed = await fileIssue(tracker, input, reporter);
  assert.equal(filed.created, true);
});

const reportFrom = async (ip: string) =>
  await call(reportRouter.issue, input, {
    context: { ...context, headers: new Headers({ "cf-connecting-ip": ip }) },
  });

test("counts each client's reports, parallel ones too, and refuses the sixth in an hour", async () => {
  const outcomes = await Promise.allSettled(
    Array.from({ length: REPORTS_PER_HOUR + 1 }, async () => await reportFrom("203.0.113.7")),
  );

  const refused = outcomes.filter((outcome) => outcome.status === "rejected");
  assert.equal(refused.length, 1);
  assert.equal(posts().length, REPORTS_PER_HOUR);

  const capped = await refusalOf(reportFrom("203.0.113.7"));
  assert.equal(capped.code, "TOO_MANY_REQUESTS");
  assert.match(capped.guidance, /Do not report again this hour/u);

  const other = await reportFrom("203.0.113.8");
  assert.equal(other.number, 7);
});

test("keeps the count where better-auth prunes it once its hour is over, without the address", async () => {
  const rows = await db.query.rateLimit.findMany();

  assert.ok(rows.length > 0);

  for (const row of rows) {
    assert.ok(row.lastRequest > Date.now());
    assert.doesNotMatch(row.key, /203\.0\.113/u);
  }
});

test("without a token, or when GitHub refuses, says how to file it by hand", async () => {
  const unset = await refusalOf(
    call(reportRouter.issue, input, { context: { ...context, issueTracker: { token: "" } } }),
  );

  assert.equal(unset.code, "PRECONDITION_FAILED");
  assert.match(unset.guidance, /github\.com\/kyh\/vibedgames\/issues\/new/u);
  assert.equal(upstream.requests.length, 0);

  created = { json: { message: "Bad credentials" }, status: 401 };
  const refused = await refusalOf(fileIssue(tracker, input, reporter));
  assert.equal(refused.code, "BAD_GATEWAY");
  assert.match(refused.guidance, /Do not call this again/u);

  created = { drop: true };
  const dropped = await refusalOf(fileIssue(tracker, input, reporter));
  assert.equal(dropped.code, "BAD_GATEWAY");
});

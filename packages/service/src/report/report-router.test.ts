import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";
import { reportIssueInput } from "@repo/contract/report/report-schema";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { startUpstream } from "../upstream.test-utils.ts";
import type { UpstreamReply } from "../upstream.test-utils.ts";
import { fileIssue, MAX_ISSUES_PER_HOUR } from "./report-router.ts";

const issueOf = (number: number, title: string, ageMs = 0, state = "open") => ({
  created_at: new Date(Date.now() - ageMs).toISOString().replace(/\.\d+Z$/u, "Z"),
  html_url: `https://github.com/kyh/vibedgames/issues/${number}`,
  number,
  state,
  title,
});

const issues = (count: number, ageMs: number) =>
  Array.from({ length: count }, (_, index) => issueOf(index + 1, `Issue ${index}`, ageMs));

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
const headers = new Headers({ "user-agent": "claude-code/2.1.0" });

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
  assert.deepEqual(await fileIssue(tracker, input, headers), {
    created: true,
    number: 7,
    url: "https://github.com/kyh/vibedgames/issues/7",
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
  await fileIssue(tracker, input, new Headers({ "user-agent": "node", "x-vg-cli": "0.14.0" }));

  assert.match(posts()[0]?.body ?? "", /vg 0\.14\.0/u);
});

test("answers with the open issue that has the title, not a copy", async () => {
  known = [issueOf(3, input.title.toUpperCase())];

  assert.deepEqual(await fileIssue(tracker, input, headers), {
    created: false,
    number: 3,
    url: "https://github.com/kyh/vibedgames/issues/3",
  });
  assert.equal(posts().length, 0);
});

test("finds an open report behind a hundred newer closed ones", async () => {
  const closed = Array.from({ length: 100 }, (_, index) =>
    issueOf(index + 10, `Closed ${index}`, 2 * 60 * 60 * 1000, "closed"),
  );

  known = [...closed, issueOf(3, input.title, 3 * 60 * 60 * 1000)];

  const filed = await fileIssue(tracker, input, headers);
  assert.deepEqual([filed.created, filed.number], [false, 3]);
});

test("files again once the earlier issue is closed", async () => {
  known = [issueOf(3, input.title, 0, "closed")];

  const filed = await fileIssue(tracker, input, headers);
  assert.equal(filed.created, true);
});

test("stops at the hourly cap, which older issues do not count towards", async () => {
  known = issues(MAX_ISSUES_PER_HOUR, 2 * 60 * 60 * 1000);
  const filed = await fileIssue(tracker, input, headers);
  assert.equal(filed.created, true);

  known = issues(MAX_ISSUES_PER_HOUR, 60_000);
  upstream.requests.length = 0;
  const capped = await refusalOf(fileIssue(tracker, input, headers));
  assert.equal(capped.code, "TOO_MANY_REQUESTS");
  assert.equal(posts().length, 0);
});

test("without a token, or when GitHub refuses, says how to file it by hand", async () => {
  const unset = await refusalOf(fileIssue({ ...tracker, token: "" }, input, headers));
  assert.equal(unset.code, "PRECONDITION_FAILED");
  assert.match(unset.guidance, /github\.com\/kyh\/vibedgames\/issues\/new/u);
  assert.equal(upstream.requests.length, 0);

  created = { json: { message: "Bad credentials" }, status: 401 };
  const refused = await refusalOf(fileIssue(tracker, input, headers));
  assert.equal(refused.code, "BAD_GATEWAY");
  assert.match(refused.guidance, /Do not call this again/u);

  created = { drop: true };
  const dropped = await refusalOf(fileIssue(tracker, input, headers));
  assert.equal(dropped.code, "BAD_GATEWAY");
});

test("the input asks for a title and a problem worth reading", () => {
  assert.equal(reportIssueInput.safeParse(input).success, true);
  assert.equal(reportIssueInput.safeParse({ ...input, title: "broken" }).success, false);
  assert.equal(reportIssueInput.safeParse({ ...input, problem: "it broke" }).success, false);
  assert.equal(reportIssueInput.safeParse({ ...input, tool_name: "@kyh" }).success, false);
});

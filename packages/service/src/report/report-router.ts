import type { JsonValue } from "@repo/contract/json";
import type { ReportIssueInput } from "@repo/contract/report/report-schema";
import { CLI_VERSION_HEADER } from "@repo/contract/cli";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { fetchProviderResponse, readJsonBounded } from "../generate/provider-io.ts";
import type { IssueTrackerConfig } from "../orpc.ts";
import { os, requireSession } from "../orpc.ts";
import { issueBody, issueTitle } from "./issue-body.ts";

const DEFAULT_BASE_URL = "https://api.github.com";
const REPOSITORY = "kyh/vibedgames";
const NEW_ISSUE_URL = `https://github.com/${REPOSITORY}/issues/new`;
const AGENT_LABEL = "agent reported";
const LABELS = ["bug", AGENT_LABEL];
const TIMEOUT_MS = 15_000;
const HOUR_MS = 60 * 60 * 1000;

/** Issues filed per hour, over all accounts: the repository is public, so a looping agent must not flood it. */
export const MAX_ISSUES_PER_HOUR = 20;

const byHand = `Do not call this again. Tell the person what broke and that they can file it at ${NEW_ISSUE_URL}, then carry on without it.`;

const issue = z.object({
  created_at: z.iso.datetime(),
  html_url: z.url(),
  number: z.number().int(),
  title: z.string(),
});

const requestGitHub = async (
  { apiBaseUrl, token }: { apiBaseUrl: string; token: string },
  init: { body?: JsonValue; method: "GET" | "POST"; query?: Record<string, string> },
) => {
  const url = new URL(`${apiBaseUrl}/repos/${REPOSITORY}/issues`);
  url.search = new URLSearchParams(init.query).toString();

  try {
    const response = await fetchProviderResponse({
      credentialed: true,
      init: {
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          "User-Agent": "vibedgames",
          "X-GitHub-Api-Version": "2026-03-10",
        },
        method: init.method,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
      label: "GitHub",
      url,
    });

    return await readJsonBounded(response, "GitHub response");
  } catch (error) {
    throw new ORPCError("BAD_GATEWAY", {
      cause: error,
      data: { guidance: byHand },
      message: `GitHub did not take the report. File it by hand at ${NEW_ISSUE_URL}`,
    });
  }
};

const trackerOf = (config: IssueTrackerConfig | undefined) => {
  if (config?.token === undefined || config.token === "") {
    throw new ORPCError("PRECONDITION_FAILED", {
      data: { guidance: byHand },
      message: `This server has no issue tracker configured (GITHUB_ISSUES_TOKEN missing). File it by hand at ${NEW_ISSUE_URL}`,
    });
  }

  const configured = config.apiBaseUrl ?? "";

  return { apiBaseUrl: configured === "" ? DEFAULT_BASE_URL : configured, token: config.token };
};

const clientOf = (headers: Headers) => {
  const version = headers.get(CLI_VERSION_HEADER);

  return version === null ? (headers.get("user-agent") ?? "unknown") : `vg ${version}`;
};

const newestReports = async (tracker: ReturnType<typeof trackerOf>, state: "all" | "open") =>
  z.array(issue).parse(
    await requestGitHub(tracker, {
      method: "GET",
      query: { labels: AGENT_LABEL, per_page: "100", state },
    }),
  );

/**
 * Files one agent's report, unless one of the 100 newest open reports has its
 * title, which answers instead. The hourly cap counts closed reports too.
 * Both read GitHub's own list, so neither needs a table.
 */
export const fileIssue = async (
  config: IssueTrackerConfig | undefined,
  input: ReportIssueInput,
  headers: Headers,
) => {
  const tracker = trackerOf(config);
  const title = issueTitle(input.title);

  const [open, recent] = await Promise.all([
    newestReports(tracker, "open"),
    newestReports(tracker, "all"),
  ]);

  const same = open.find((known) => known.title.toLowerCase() === title.toLowerCase());

  if (same !== undefined) {
    return { created: false, number: same.number, url: same.html_url };
  }

  const since = Date.now() - HOUR_MS;

  if (
    recent.filter((known) => Date.parse(known.created_at) > since).length >= MAX_ISSUES_PER_HOUR
  ) {
    throw new ORPCError("TOO_MANY_REQUESTS", {
      data: { guidance: byHand },
      message: `Agents have filed ${MAX_ISSUES_PER_HOUR} issues in the last hour, the most this takes. File it by hand at ${NEW_ISSUE_URL}`,
    });
  }

  const filed = issue.parse(
    await requestGitHub(tracker, {
      body: { body: issueBody(input, clientOf(headers)), labels: LABELS, title },
      method: "POST",
    }),
  );

  return { created: true, number: filed.number, url: filed.html_url };
};

export const reportRouter = {
  issue: os.report.use(requireSession).issue.handler(async ({ context, input }) => {
    const filed = await fileIssue(context.issueTracker, input, context.headers);
    console.info(`[report] ${context.session.user.id} got issue #${filed.number}`);

    return filed;
  }),
};

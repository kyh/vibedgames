import type { JsonValue } from "@repo/contract/json";
import type { ReportIssueInput } from "@repo/contract/report/report-schema";
import { CLI_VERSION_HEADER } from "@repo/contract/cli";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { fetchProviderResponse, readJsonBounded } from "../generate/provider-io.ts";
import type { IssueTrackerConfig } from "../orpc.ts";
import { os } from "../orpc.ts";
import { issueBody, issueTitle } from "./issue-body.ts";
import type { Reporter } from "./issue-body.ts";
import { REPORTS_PER_HOUR, spendReportAllowance } from "./report-allowance.ts";

const DEFAULT_BASE_URL = "https://api.github.com";
const REPOSITORY = "kyh/vibedgames";
const NEW_ISSUE_URL = `https://github.com/${REPOSITORY}/issues/new`;
const AGENT_LABEL = "agent reported";
const LABELS = ["bug", AGENT_LABEL];
const TIMEOUT_MS = 15_000;

const byHand = `Do not call this again. Tell the person what broke and that they can file it at ${NEW_ISSUE_URL}, then carry on without it.`;

const REPORTED =
  "Tell the person what you reported, with this link, then carry on another way. Do not report it again.";

const issue = z.object({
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

const programOf = (headers: Headers) => {
  const version = headers.get(CLI_VERSION_HEADER);

  return version === null ? (headers.get("user-agent") ?? "unknown") : `vg ${version}`;
};

/** Files one agent's report, unless one of the 100 newest open reports has its title, which answers instead. */
export const fileIssue = async (
  tracker: ReturnType<typeof trackerOf>,
  input: ReportIssueInput,
  reporter: Reporter,
) => {
  const title = issueTitle(input.title);

  const open = z.array(issue).parse(
    await requestGitHub(tracker, {
      method: "GET",
      query: { labels: AGENT_LABEL, per_page: "100", state: "open" },
    }),
  );

  const same = open.find((known) => known.title.toLowerCase() === title.toLowerCase());

  if (same !== undefined) {
    return { created: false, guidance: REPORTED, issue_url: same.html_url, number: same.number };
  }

  const filed = issue.parse(
    await requestGitHub(tracker, {
      body: { body: issueBody(input, reporter), labels: LABELS, title },
      method: "POST",
    }),
  );

  return { created: true, guidance: REPORTED, issue_url: filed.html_url, number: filed.number };
};

export const reportRouter = {
  issue: os.report.issue.handler(async ({ context, input }) => {
    const tracker = trackerOf(context.issueTracker);

    if (!(await spendReportAllowance(context))) {
      throw new ORPCError("TOO_MANY_REQUESTS", {
        data: {
          guidance: "Do not report again this hour. Tell the person about the problem instead.",
        },
        message: `Too many problems reported from here this hour: ${REPORTS_PER_HOUR} is the most.`,
      });
    }

    const filed = await fileIssue(tracker, input, {
      program: programOf(context.headers),
      signedIn: context.session !== null,
    });

    console.info(`[report] ${context.session?.user.id ?? "signed out"} got issue #${filed.number}`);

    return filed;
  }),
};

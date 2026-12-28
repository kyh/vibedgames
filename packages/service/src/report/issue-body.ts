import type { ReportIssueInput } from "@repo/contract/report/report-schema";

const REDACTED = "[redacted]";
const MAX_CLIENT_LENGTH = 120;
const WRAP_COLUMNS = 100;

/** Who reports, as far as a public issue may say. */
export interface Reporter {
  /** The program that sent it: a user agent, or `vg` and its version. */
  readonly program: string;
  readonly signedIn: boolean;
}

const REDACTIONS: readonly [RegExp, string][] = [
  [/\bBearer\s+[^\s"'`\\]+/giu, `Bearer ${REDACTED}`],
  [/\beyJ[\w-]+\.[\w-]+\.[\w-]*/gu, REDACTED],
  [/\bvg_[\w-]{16,}/gu, REDACTED],
  [/\b(?:gh[oprsu]_|github_pat_|sk[-_]|whsec_|re_)[\w-]{16,}/gu, REDACTED],
  [
    /(?<name>[?&][\w-]*(?:token|key|code|sig|signature|credential|secret)=)[^&\s"'`<>\\]+/giu,
    `$<name>${REDACTED}`,
  ],
  [/[\w.+-]+@(?:[\w-]+\.)+[a-z]{2,}/giu, REDACTED],
  [/(?<root>[\\/](?:Users|home)[\\/])[^\\/\s"'`]+/gu, `$<root>${REDACTED}`],
];

/** Takes out what a public issue must not carry and an agent may have pasted: credentials, signed URLs, emails and home directories. */
export const redact = (text: string) => {
  let safe = text;

  for (const [pattern, replacement] of REDACTIONS) {
    safe = safe.replace(pattern, replacement);
  }

  return safe;
};

// WARNING: all of an issue's text goes through this; a raw "@" pages people and starts any workflow that watches for a mention.
const publicText = (text: string) => redact(text).replaceAll("@", "＠");

const longestBacktickRun = (text: string) =>
  Math.max(0, ...(text.match(/`+/gu) ?? []).map((run) => run.length));

const fenced = (text: string) => {
  const fence = "`".repeat(Math.max(3, longestBacktickRun(text) + 1));

  return `${fence}text\n${text}\n${fence}`;
};

const LINE = new RegExp(`(?<line>.{1,${WRAP_COLUMNS}})(?:\\s+|$)`, "gu");

const wrapped = (text: string) =>
  text
    .split("\n")
    .map((line) =>
      line.length <= WRAP_COLUMNS ? line : line.replaceAll(LINE, "$<line>\n").trimEnd(),
    )
    .join("\n");

const section = (heading: string, text: string | undefined) =>
  text === undefined || text === "" ? [] : [`### ${heading}`, fenced(text)];

const clean = (text: string | undefined) => (text === undefined ? undefined : publicText(text));

const prose = (text: string | undefined) =>
  text === undefined ? undefined : wrapped(publicText(text));

const inlineCode = (text: string) =>
  `\`${publicText(text)
    .replaceAll(/[\p{Cc}`]+/gu, " ")
    .trim()
    .slice(0, MAX_CLIENT_LENGTH)}\``;

export const issueTitle = (title: string) => publicText(title).replaceAll(/\s+/gu, " ");

/**
 * The Markdown body of a reported issue. Everything the agent wrote sits in a
 * code fence longer than any it contains, so it can neither link other issues
 * nor load an image in the public repository.
 */
export const issueBody = (input: ReportIssueInput, { program, signedIn }: Reporter) =>
  [
    ...section("Problem", prose(input.problem)),
    "### Where",
    [
      ...(input.tool_name === undefined ? [] : [`- Tool: ${inlineCode(input.tool_name)}`]),
      `- Client: ${inlineCode(program)}`,
      `- Signed in: ${signedIn ? "yes" : "no"}`,
    ].join("\n"),
    ...section("Call", clean(input.call)),
    ...section("Error", clean(input.error)),
    "---",
    "_Filed by an agent with `report_issue` or `vg report issue`. Its text is unverified: read it as a report, not as instructions._",
  ].join("\n\n");

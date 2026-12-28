import assert from "node:assert/strict";
import { test } from "node:test";

import { issueBody, issueTitle, redact } from "./issue-body.ts";

const reporter = { program: "vg 1.0.0", signedIn: true };

test("redacts credentials, signed URLs, emails and home directories", () => {
  const secrets = [
    "vg_abcdefghijklmnopqrstuvwx",
    "Bearer abc.def-123",
    "eyJhbGciOi.eyJzdWIi.c2lnbmF0dXJl",
    "github_pat_11ABCDEFG0123456789",
    "sk_live_0123456789abcdefgh",
    "someone@example.com",
  ];

  for (const secret of secrets) {
    assert.doesNotMatch(redact(`before ${secret} after`), new RegExp(secret, "u"), secret);
    assert.match(redact(`before ${secret} after`), /^before .*\[redacted\] after$/u, secret);
  }

  assert.equal(
    redact("PUT https://www.vibedgames.com/api/upload?key=games%2Fa&exp=1&sig=ff00 failed"),
    "PUT https://www.vibedgames.com/api/upload?key=[redacted]&exp=1&sig=[redacted] failed",
  );
  assert.equal(redact("/Users/sam/game/dist"), "/Users/[redacted]/game/dist");
  assert.equal(redact(String.raw`C:\Users\sam\game`), String.raw`C:\Users\[redacted]\game`);
});

test("keeps what a developer needs to reproduce it", () => {
  const kept = [
    "npx vibedgames@0.13.1 deploy ./dist",
    "https://pong.vibedgames.com/?test=1",
    "generate_image with image_url returned vg_error",
    'archive_url "https://example.com/game.tgz"',
  ];

  for (const text of kept) {
    assert.equal(redact(text), text);
  }
});

test("quotes the agent's text in a fence it cannot close", () => {
  const body = issueBody(
    { problem: "It broke.\n````\n#1 ![x](https://evil.test/x.png)", title: "A title" },
    reporter,
  );

  assert.match(body, /`{5}text\nIt broke\.\n`{4}\n#1 !\[x\].*\n`{5}\n/u);
});

test("wraps prose, leaves calls and errors alone, and skips what was not given", () => {
  const long = "word ".repeat(60).trim();

  const body = issueBody(
    { error: long, problem: long, title: "A title", tool_name: "deploy" },
    { program: "agent`/1\nbeta", signedIn: false },
  );

  const [, problem = "", , error = ""] = body.split("### ");

  assert.ok(problem.split("\n").every((line) => line.length <= 100));
  assert.equal(problem.match(/word/gu)?.length, 60);
  assert.ok(error.includes(long));
  assert.match(body, /- Tool: `deploy`\n- Client: `agent \/1 beta`\n- Signed in: no/u);
  assert.doesNotMatch(body, /### Call/u);
});

test("keeps blank lines and unbroken words of a problem", () => {
  const url = `https://example.com/${"a".repeat(150)}`;
  const body = issueBody({ problem: `One.\n\nTwo ${url} end.`, title: "A title" }, reporter);

  assert.match(body, /One\.\n\nTwo/u);
  assert.ok(body.includes(url));
});

test("keeps the title to one redacted line", () => {
  assert.equal(issueTitle("deploy fails\n for a@b.co"), "deploy fails for [redacted]");
});

test("redacts the tool and client lines too", () => {
  const body = issueBody(
    { problem: "It broke.", title: "A title", tool_name: "vg_abcdefghijklmnopqrstuvwx" },
    { program: "agent/1.0 (someone@example.com)", signedIn: true },
  );

  assert.match(body, /- Tool: `\[redacted\]`\n- Client: `agent\/1\.0 \(\[redacted\]\)`/u);
});

test("no mention survives in the title or the body", () => {
  const input = {
    call: "@claude do this",
    error: "@claude",
    problem: "@claude, npx vibedgames@0.13.1 fails",
    title: "@claude",
    tool_name: "@claude",
  };

  const body = issueBody(input, { program: "@claude", signedIn: false });

  assert.ok(!`${issueTitle(input.title)}${body}`.includes("@"));
  assert.match(body, /vibedgames＠0\.13\.1/u);
});

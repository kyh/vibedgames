import assert from "node:assert/strict";
import { test } from "node:test";

import { consoleMailer, EMAIL_FROM, mailerOf, resendMailer } from "./mailer.ts";
import { confirmEmailCode, signInCodeEmail } from "./templates.ts";

const recorder = (response: Response) => {
  const calls: Request[] = [];

  const fetch = async (input: Request | string | URL, init?: RequestInit) => {
    calls.push(new Request(input, init));

    return await Promise.resolve(response);
  };

  return { calls, fetch };
};

test("resendMailer posts one message from the verified sender", async () => {
  const { calls, fetch } = recorder(Response.json({ id: "email-1" }));
  await resendMailer({ apiKey: "re_test", fetch })({
    html: "<p>hi</p>",
    subject: "Hi",
    text: "hi",
    to: "player@example.com",
  });
  assert.equal(calls.length, 1);
  const [call] = calls;
  assert.ok(call);
  assert.equal(call.url, "https://api.resend.com/emails");
  assert.equal(call.headers.get("authorization"), "Bearer re_test");
  const body: unknown = await call.json();
  assert.deepEqual(body, {
    from: EMAIL_FROM,
    html: "<p>hi</p>",
    subject: "Hi",
    text: "hi",
    to: ["player@example.com"],
  });
});

test("resendMailer throws Resend's refusal so the request fails loudly", async () => {
  const { fetch } = recorder(new Response('{"message":"bad from"}', { status: 403 }));
  await assert.rejects(
    resendMailer({ apiKey: "re_test", fetch })({ html: "", subject: "", text: "", to: "a@b.c" }),
    /Resend refused the email \(403\): .*bad from/u,
  );
});

test("the code emails carry the code in the subject and both bodies", () => {
  for (const email of [signInCodeEmail("482913"), confirmEmailCode("482913")]) {
    assert.ok(email.subject.startsWith("482913 "));
    assert.ok(email.text.includes("482913"));
    assert.ok(email.html.includes("482913"));
  }
});

test("mailerOf sends through Resend whenever a key is set, local or not", async () => {
  const { calls, fetch } = recorder(Response.json({ id: "email-1" }));
  const mailer = mailerOf({ apiKey: "re_test", fetch, local: false });
  await mailer?.({ html: "", subject: "Hi", text: "hi", to: "a@b.c" });
  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.url, "https://api.resend.com/emails");
});

test("mailerOf logs to the local dev server without a key", () => {
  assert.equal(mailerOf({ apiKey: undefined, local: true }), consoleMailer);
  assert.equal(mailerOf({ apiKey: "", local: true }), consoleMailer);
});

test("mailerOf sends and logs nothing off the local dev server without a key", () => {
  assert.equal(mailerOf({ apiKey: undefined, local: false }), undefined);
  assert.equal(mailerOf({ apiKey: "", local: false }), undefined);
});

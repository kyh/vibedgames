import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { opensOnClaude, signInFailureOf } from "./claude-sign-in.ts";

describe("opensOnClaude", () => {
  test("opens on Claude when Claude's dialog sent the person and the site can sign them in", () => {
    assert.equal(opensOnClaude("claude", true), true);
  });

  test("opens on every way in otherwise", () => {
    assert.equal(opensOnClaude("claude", false), false);
    assert.equal(opensOnClaude(undefined, true), false);
    assert.equal(opensOnClaude("google", true), false);
  });
});

describe("signInFailureOf", () => {
  test("says nothing until a provider comes back with an error", () => {
    assert.equal(signInFailureOf(undefined), null);
  });

  test("never claims the person declined, since access_denied also means they couldn't approve", () => {
    assert.match(signInFailureOf("access_denied") ?? "", /didn't go through/u);
    assert.match(signInFailureOf("issuer_mismatch") ?? "", /didn't finish/u);
  });
});

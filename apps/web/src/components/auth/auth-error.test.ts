import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { authErrorOf } from "./auth-error.ts";

describe("authErrorOf", () => {
  test("tells an app's refused request from a failed sign-in", () => {
    assert.deepEqual(authErrorOf("invalid_client"), { code: "invalid_client", from: "app" });
    assert.deepEqual(authErrorOf("state_mismatch"), { code: "state_mismatch", from: "sign-in" });
    assert.deepEqual(authErrorOf(undefined), { code: null, from: "sign-in" });
  });

  test("never repeats text from the link that isn't a code", () => {
    assert.equal(authErrorOf("Call 555 0100 to unlock your account").code, null);
    assert.equal(authErrorOf("a".repeat(65)).code, null);
  });
});

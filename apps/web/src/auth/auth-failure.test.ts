import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BetterFetchError } from "@better-fetch/fetch";

import { authFailureOf } from "./auth-failure.ts";
import { codeErrorMessage } from "./sign-in-code.ts";

const FALLBACK = "Something went wrong. Please try again.";

describe("authFailureOf", () => {
  it("reads the server's message, not the status a thrown call carries", () => {
    const thrown = new BetterFetchError(401, "UNAUTHORIZED", {
      code: "USER_NOT_FOUND",
      message: "User not found",
    });

    assert.equal(thrown.message, "UNAUTHORIZED");
    assert.deepEqual(authFailureOf(thrown), { code: "USER_NOT_FOUND", message: "User not found" });
  });

  it("reads an OAuth endpoint's description", () => {
    const thrown = new BetterFetchError(400, "BAD_REQUEST", {
      error: "invalid_request",
      error_description: "Device code already processed",
    });

    assert.equal(authFailureOf(thrown).message, "Device code already processed");
  });

  it("keeps a plain error's message", () => {
    assert.equal(authFailureOf(new Error("Failed to fetch")).message, "Failed to fetch");
  });

  it("falls back when nothing says what went wrong", () => {
    assert.equal(authFailureOf(new BetterFetchError(500, "", {})).message, FALLBACK);
    assert.equal(authFailureOf(new BetterFetchError(500, "", { message: "" })).message, FALLBACK);
  });

  it("falls back when a crashed server answers with no JSON", () => {
    for (const body of [undefined, null, "", "<html>Bad Gateway</html>"]) {
      assert.equal(authFailureOf(new BetterFetchError(502, "", body)).message, FALLBACK);
    }
  });
});

describe("codeErrorMessage", () => {
  it("words a wrong code for a person", () => {
    const thrown = new BetterFetchError(400, "BAD_REQUEST", {
      code: "INVALID_OTP",
      message: "Invalid OTP",
    });

    assert.equal(codeErrorMessage(thrown), "That code isn't right. Check it and try again.");
  });
});

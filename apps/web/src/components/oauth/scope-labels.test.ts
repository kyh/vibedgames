import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { OAUTH_SCOPES } from "@repo/contract/auth/oauth-scopes";

import { scopeLabelsOf } from "./scope-labels.ts";

describe("scopeLabelsOf", () => {
  test("names every scope that acts on the account, once", () => {
    const labels = scopeLabelsOf(Object.keys(OAUTH_SCOPES));

    assert.deepEqual(labels.toSorted(), Object.values(OAUTH_SCOPES).toSorted());
  });

  test("puts what deletes or spends before what only reads", () => {
    assert.deepEqual(
      scopeLabelsOf([
        "openid",
        "profile",
        "email",
        "credits:read",
        "credits:write",
        "generate",
        "games:write",
      ]),
      [
        OAUTH_SCOPES["games:write"],
        OAUTH_SCOPES.generate,
        OAUTH_SCOPES["credits:write"],
        OAUTH_SCOPES["credits:read"],
        "See your name, picture and email",
      ],
    );
  });

  test("says no more about identity than was asked", () => {
    assert.deepEqual(scopeLabelsOf(["openid"]), ["Know who you are"]);
    assert.deepEqual(scopeLabelsOf(["openid", "email"]), ["See your email address"]);
    assert.deepEqual(scopeLabelsOf(["openid", "profile"]), ["See your name and picture"]);
  });
});

import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { installView } from "#/lib/install-view.ts";

const BROWSER_ACCEPT = "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8";

const viewOf = (headers: Record<string, string>) =>
  installView(new Request("https://www.vibedgames.com/install", { headers }));

describe("installView", () => {
  test("a browser gets the page", () => {
    assert.equal(viewOf({ accept: BROWSER_ACCEPT }), "page");
  });

  test("no Accept, a bare wildcard, text/* or markdown get the agent markdown", () => {
    for (const accept of ["", "*/*", "text/*", "text/markdown", "text/markdown, text/html;q=0.5"]) {
      assert.equal(viewOf(accept === "" ? {} : { accept }), "markdown", accept);
    }
  });

  test("an AI fetcher gets the markdown even when it asks for HTML", () => {
    for (const ua of ["Claude-User/1.0", "Mozilla/5.0 (compatible; PerplexityBot/1.0)"]) {
      assert.equal(viewOf({ accept: BROWSER_ACCEPT, "user-agent": ua }), "markdown", ua);
    }
  });

  test("an Accept that refuses both representations is not acceptable", () => {
    assert.equal(viewOf({ accept: "application/json" }), "not-acceptable");
    assert.equal(viewOf({ accept: "text/html;q=0, text/markdown;q=0" }), "not-acceptable");
  });
});

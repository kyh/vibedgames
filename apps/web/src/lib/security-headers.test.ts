import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { securityHeaders } from "./security-headers.ts";

describe("securityHeaders", () => {
  it("refuses every framing parent, in both spellings", () => {
    const headers = securityHeaders(new URL("https://www.vibedgames.com/device"));

    assert.equal(headers.get("content-security-policy"), "frame-ancestors 'none'");
    assert.equal(headers.get("x-frame-options"), "DENY");
  });

  it("sandboxes stored files, whose bytes and type a caller chose", () => {
    const headers = securityHeaders(new URL("https://www.vibedgames.com/files/a/x.svg"));

    assert.equal(headers.get("content-security-policy"), "sandbox; frame-ancestors 'none'");
    assert.equal(headers.get("x-content-type-options"), "nosniff");
  });

  it("sends the baseline on every scheme", () => {
    const headers = securityHeaders(new URL("http://localhost:5173/auth/login"));

    assert.equal(headers.get("x-content-type-options"), "nosniff");
    assert.equal(headers.get("referrer-policy"), "strict-origin-when-cross-origin");
  });

  it("sends HSTS over HTTPS only, covering subdomains without preload", () => {
    const secure = securityHeaders(new URL("https://vibedgames.com/api/orpc"));
    const plain = securityHeaders(new URL("http://localhost:5173/"));

    assert.equal(secure.get("strict-transport-security"), "max-age=63072000; includeSubDomains");
    assert.equal(plain.has("strict-transport-security"), false);
  });
});

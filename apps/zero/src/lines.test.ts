import assert from "node:assert/strict";
import { once } from "node:events";
import { PassThrough } from "node:stream";
import { describe, it } from "node:test";

import { onLines } from "./lines.ts";

describe("onLines", () => {
  it("splits chunks into lines, drops CRLF endings and flushes the last line at the end", async () => {
    const stream = new PassThrough();
    const lines: string[] = [];

    onLines(stream, (line) => {
      lines.push(line);
    });
    stream.write('{"a":');
    stream.write('1}\r\n{"b":2}\n');
    stream.end("tail");
    await once(stream, "end");

    assert.deepEqual(lines, ['{"a":1}', '{"b":2}', "tail"]);
  });
});

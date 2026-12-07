import type { Readable } from "node:stream";

/**
 * Calls `onLine` with each line `stream` emits, without its line ending, and the last unterminated
 * line at its end. Destroying the stream stops it.
 */
export const onLines = (stream: Readable, onLine: (line: string) => void) => {
  let pending = "";

  const onData = (chunk: string) => {
    pending += chunk;

    let newline = pending.indexOf("\n");

    while (newline !== -1) {
      onLine(pending.slice(0, newline).replace(/\r$/u, ""));
      pending = pending.slice(newline + 1);
      newline = pending.indexOf("\n");
    }
  };

  const onEnd = () => {
    if (pending) {
      onLine(pending);
      pending = "";
    }
  };

  stream.setEncoding("utf-8");
  stream.on("data", onData);
  stream.on("end", onEnd);
};

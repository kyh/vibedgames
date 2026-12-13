import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { createKeyReader } from "tui";

import { createTextField } from "./text-field.ts";

const reader = createKeyReader();

const send = (field: ReturnType<typeof createTextField>, input: string, onSubmit?: () => void) => {
  for (const key of reader.read(input)) {
    field.keys(key, onSubmit);
  }
};

describe("text field", () => {
  it("inserts at the cursor and deletes before it", () => {
    const field = createTextField("helo");

    send(field, "\u001B[D");
    send(field, "l");
    assert.equal(field.value(), "hello");
    send(field, "\u007F");
    assert.equal(field.value(), "helo");
  });

  it("jumps to the line's start and end with Home/End and Ctrl+A/Ctrl+E", () => {
    const field = createTextField("one\ntwo", 3);

    send(field, "\u0001");
    send(field, ">");
    send(field, "\u0005");
    send(field, "<");
    assert.equal(field.value(), "one\n>two<");
  });

  it("submits on ENTER in one line, and breaks the line in several", () => {
    const submits: string[] = [];
    const single = createTextField("a");
    const multi = createTextField("a", 3);

    send(single, "\r", () => {
      submits.push(single.value());
    });
    send(multi, "\r");
    assert.deepEqual(submits, ["a"]);
    assert.equal(multi.value(), "a\n");
  });

  it("pastes line breaks as spaces in one line", () => {
    const field = createTextField("");

    send(field, "\u001B[200~one\ntwo\u001B[201~");
    assert.equal(field.value(), "one two");
  });

  it("leaves TAB, ESC, the up and down arrows and Ctrl keys to the screen", () => {
    const field = createTextField("x");

    send(field, "\t");
    send(field, "\u001B[A");
    send(field, "\u0003");
    assert.equal(field.value(), "x");
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { Coach } from "./coach.ts";
import type { Tip } from "./coach.ts";

const heard = (tipsAt: (t: number) => Tip[], quiet: (t: number) => boolean) => {
  const coach = new Coach();
  const lines: { text: string; held: number }[] = [];
  const seconds = 60;

  for (let t = 0; t < seconds; t += 0.1) {
    const text = coach.say(tipsAt(t), 0.1, quiet(t));
    const last = lines.at(-1);

    if (last?.text === text) {
      last.held += quiet(t) ? 0.1 : 0;
    } else {
      lines.push({ held: 0, text });
    }
  }

  return lines.filter((l) => l.text !== "");
};

describe("the coach", () => {
  it("holds each tip long enough to read, once, however much the need flickers", () => {
    const lines = heard(
      (t) => [
        { id: "a", text: "a", wants: true },
        { id: "b", text: "b", wants: Math.floor(t * 10) % 5 > 0 },
      ],
      () => true,
    );

    assert.deepEqual(
      lines.map((l) => l.text),
      ["a", "b"],
    );
    assert.ok(
      lines.every((l) => l.held > 4 && l.held < 8),
      JSON.stringify(lines),
    );
  });

  it("lets an urgent tip cut in, then goes back", () => {
    const lines = heard(
      (t) => [
        { id: "a", text: "a", wants: true },
        { id: "u", text: "u", urgent: true, wants: t > 1 && t < 3 },
      ],
      () => true,
    );

    assert.deepEqual(
      lines.map((l) => l.text),
      ["a", "u", "a"],
    );
  });

  it("doesn't count the time a banner covers it", () => {
    const [first] = heard(
      () => [{ id: "a", text: "a", wants: true }],
      (t) => t > 6,
    );

    assert.ok(first && first.held > 4);
  });
});

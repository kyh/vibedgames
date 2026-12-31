import assert from "node:assert/strict";
import { test } from "node:test";

import { textToClip } from "./clip-text.ts";

const blank = { effects: "", tags: "", take: "", timings: "" };

test("reads lists the way people type them", () => {
  assert.deepEqual(
    textToClip({
      effects: "hit-burst, shockwave",
      tags: "Impact,  melee",
      take: "Hold 90 ms on contact\n\n Shake after the hold ",
      timings: "0 Sword starts\n120ms Hit lands\n210: Hold ends",
    }),
    {
      effects: ["hit-burst", "shockwave"],
      tags: ["impact", "melee"],
      take: ["Hold 90 ms on contact", "Shake after the hold"],
      timings: [
        { at_ms: 0, what: "Sword starts" },
        { at_ms: 120, what: "Hit lands" },
        { at_ms: 210, what: "Hold ends" },
      ],
    },
  );
  assert.deepEqual(textToClip(blank), { effects: [], tags: [], take: [], timings: [] });
});

test("names the timing line it cannot read", () => {
  assert.throws(() => textToClip({ ...blank, timings: "Hit lands" }), /120 Hit lands.*Hit lands/u);
});

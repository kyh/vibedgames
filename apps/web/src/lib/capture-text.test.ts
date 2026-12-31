import assert from "node:assert/strict";
import { test } from "node:test";

import { textToCapture } from "./capture-text.ts";

const blank = {
  creator: "",
  creatorUrl: "",
  license: "",
  prefabs: "",
  tags: "",
  take: "",
  timings: "",
};

test("reads lists the way people type them", () => {
  assert.deepEqual(
    textToCapture({
      ...blank,
      creator: "Kai ",
      creatorUrl: "https://github.com/kyh",
      prefabs: "hit-burst, shockwave",
      tags: "Impact,  melee",
      take: "Hold 90 ms on contact\n\n Shake after the hold ",
      timings: "0 Sword starts\n120ms Hit lands\n210: Hold ends",
    }),
    {
      credit: { name: "Kai", url: "https://github.com/kyh" },
      prefabs: ["hit-burst", "shockwave"],
      tags: ["impact", "melee"],
      take: ["Hold 90 ms on contact", "Shake after the hold"],
      timings: [
        { at_ms: 0, what: "Sword starts" },
        { at_ms: 120, what: "Hit lands" },
        { at_ms: 210, what: "Hold ends" },
      ],
    },
  );
  assert.deepEqual(textToCapture(blank), {
    credit: null,
    prefabs: [],
    tags: [],
    take: [],
    timings: [],
  });
});

test("names the timing line it cannot read", () => {
  assert.throws(
    () => textToCapture({ ...blank, timings: "Hit lands" }),
    /120 Hit lands.*Hit lands/u,
  );
});

test("wants a creator's name and link together", () => {
  assert.throws(() => textToCapture({ ...blank, creator: "Kai" }), /both a name and a link/u);
});

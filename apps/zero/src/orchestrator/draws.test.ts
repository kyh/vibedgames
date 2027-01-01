import assert from "node:assert/strict";
import { test } from "node:test";

import { newGame } from "../state.test-utils.ts";
import { blackboard } from "../state.ts";
import { tempDir } from "../steam.test-utils.ts";
import { conceptDraws } from "./draws.ts";
import { threadPrompt } from "./prompts.ts";
import type { Thread } from "./store.ts";

const thread = (role: Thread["role"]) =>
  ({
    build: "",
    cost: 0,
    created: "",
    failures: 0,
    fixes: 0,
    folder: "",
    goal: "Find the concept.",
    id: 1,
    role,
    session: "",
    started: "",
    state: "working",
    stop: 0,
    title: "Concept",
    tokens: 0,
    turns: 0,
    updated: "",
  }) satisfies Thread;

test("a new game starts from three draws that share nothing", () => {
  const draws = conceptDraws().split("\n");

  const parts = draws.flatMap((draw) =>
    draw.slice("1. Place: ".length).split(/\. (?:Verb|What acts back|Light): /u),
  );

  assert.equal(draws.length, 3);
  assert.equal(parts.length, 12);
  assert.equal(new Set(parts).size, 12);
  assert.doesNotMatch(conceptDraws(), /undefined/u);
});

test("only the creative director sees the draws, and only until there is a concept", (t) => {
  const bb = blackboard(tempDir(t));
  const draws = conceptDraws();

  const sees = (role: Thread["role"], extra: Parameters<typeof newGame>[0] = {}) =>
    threadPrompt({
      bb,
      messages: [],
      skillsDir: "skills",
      state: newGame({ draws, ...extra }),
      thread: thread(role),
    }).includes(draws);

  assert.equal(sees("creative"), true);
  assert.equal(sees("designer"), false);
  assert.equal(sees("creative", { phase: "production" }), false);
  assert.equal(sees("creative", { inspiration: { appid: 1, name: "A game" } }), false);
});

import type { AgentState } from "./state.ts";

/** A game that has just started, with `extra` in place of the defaults. */
export const newGame = (extra: Partial<AgentState> = {}) =>
  ({
    built: false,
    contextDir: null,
    createdAt: "",
    cycle: 0,
    deployUrl: null,
    existingProject: false,
    idea: "",
    inspiration: null,
    iteration: 0,
    lastApproval: null,
    lastPlaytestHead: null,
    mode: "loop",
    model: "gpt-6.3-astra",
    named: false,
    phase: "concept",
    phaseFailures: 0,
    runner: "codex",
    shipped: false,
    slug: "untitled-abc123",
    totalCostUsd: 0,
    totalTokens: 0,
    updatedAt: "",
    wishlist: null,
    ...extra,
  }) satisfies AgentState;

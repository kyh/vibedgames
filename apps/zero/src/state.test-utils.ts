import type { AgentState } from "./state.ts";

/** A game that has just started, with `extra` in place of the defaults. */
export const newGame = (extra: Partial<AgentState> = {}) =>
  ({
    contextDir: null,
    createdAt: "",
    cycle: 0,
    deployUrl: null,
    draws: "",
    existingProject: false,
    idea: "",
    inspiration: null,
    iteration: 0,
    lastApproval: null,
    model: "gpt-6.3-astra",
    named: false,
    phase: "concept",
    runner: "codex",
    shipped: false,
    slug: "untitled-abc123",
    totalCostUsd: 0,
    totalTokens: 0,
    updatedAt: "",
    wishlist: null,
    ...extra,
  }) satisfies AgentState;

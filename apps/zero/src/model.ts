import type { Runner } from "./runner.ts";

/** A model and the coding-agent CLI that runs it, under the name that CLI knows. */
export interface Model {
  runner: Runner;
  name: string;
}

export const DEFAULT_MODEL: Model = { name: "gpt-6.3-astra", runner: "codex" };

/** What runs the roles that `--codex-roles` moves off an Anthropic model. */
export const CODEX_MODEL: Model = { name: "gpt-5.6-sol", runner: "codex" };

export const MODEL_NAMES =
  "an AI Gateway name such as openai/gpt-6.3-astra or anthropic/claude-opus-5.6 (https://vercel.com/ai-gateway/models)";

/**
 * Reads a model named as Vercel AI Gateway names it. The provider picks the CLI: Anthropic models
 * run on Claude Code and OpenAI models on Codex. Null when neither CLI can run it, which includes
 * the gateway's own `-fast` and `-batch` variants.
 */
export const parseModel = (raw: string) => {
  const found = /^(?<provider>anthropic|openai)\/(?<model>[a-z0-9][a-z0-9.-]*)$/u.exec(raw.trim());
  const model = found?.groups?.model;

  if (model === undefined || /-(?:fast|batch)$/u.test(model)) {
    return null;
  }

  return found?.groups?.provider === "anthropic"
    ? ({ name: model.replaceAll(".", "-"), runner: "claude" } satisfies Model)
    : ({ name: model, runner: "codex" } satisfies Model);
};

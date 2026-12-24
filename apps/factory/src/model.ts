import type { Runner } from "./runner.ts";

/** A model and the coding-agent CLI that runs it, under the name that CLI knows. */
export interface Model {
  runner: Runner;
  name: string;
}

/** Claude Code's alias for the newest Opus, so a release needs no change here. */
export const LATEST_OPUS: Model = { name: "opus", runner: "claude" };

export const CODEX_MODEL: Model = { name: "gpt-5.6-sol", runner: "codex" };

export const MODEL_NAMES =
  "an AI Gateway name such as anthropic/claude-opus-5.6 or openai/gpt-6.3-astra (https://vercel.com/ai-gateway/models)";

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

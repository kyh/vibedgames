/**
 * Skills the Claude cut (`/mcp/claude` and the `vibedgames-claude` plugin)
 * leaves out: they teach audio, video or open image generation, which
 * Anthropic's connector directory bans. No imports, so
 * `scripts/build-claude-plugin.ts` can load it with plain Node.
 */
export const CLAUDE_SKILLS_LEFT_OUT: readonly string[] = [
  "audio",
  "character-design",
  "cinematography",
  "generate",
  "media-workflow",
  "model-catalog",
  "model-prompting",
  "regenerate-3d",
  "storytelling",
  "trailer",
];

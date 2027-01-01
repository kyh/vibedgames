import type { Block } from "#/lib/doc.ts";

/** The three things an agent needs to build a AAA game, and where each comes from. */
export const platformPoints = {
  items: [
    {
      scene: "vocabulary",
      text: "Our skills teach it the words a studio uses, like hitstop and coyote time, and how to apply each one.",
      title: "The right vocabulary",
    },
    {
      scene: "tools",
      text: "Our MCP server and SDKs let it make art, audio and 3D models, add multiplayer, and playtest the result.",
      title: "Tools to work with",
    },
    {
      scene: "references",
      text: "Our [library](/references) has finished effects and models to build on, and captures of games to study.",
      title: "High quality references",
    },
  ],
  kind: "points",
} satisfies Block;

/** How the three arrive. */
export const bundle = {
  heading: "All three come in one install.",
  text: "The plugin, the MCP server and the CLI each bring the skills, the tools and the library.",
};

/** What Vibedgames is, in the one wording every page that explains it uses. */
export const platformBlocks: Block[] = [
  { kind: "p", text: "To build AAA-quality games, an agent needs three things:" },
  platformPoints,
  { kind: "p", text: `${bundle.heading} ${bundle.text}` },
];

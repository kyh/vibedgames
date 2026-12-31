import type { Doc } from "#/lib/doc.ts";

export const referencesDoc: Doc = {
  description:
    "Finished game effects your coding agent can copy into a three.js or Phaser game, rigged 3D models to load, and clips of games to study for timing, weight and layout.",
  lead: [
    {
      kind: "p",
      text: "Three kinds of reference. An **effect** is code: the agent copies its source into the game and changes it to fit. A **model** is a 3D character or prop with its animations, ready to load. A **clip** is a recording of one moment in a game, cut into frames labelled in milliseconds, for the agent to study before it builds its own.",
    },
    {
      code: [
        'vg references search "heavy sword hit"   # find one',
        "vg references get <id>                   # copy an effect or a model in, or save a clip's frames",
      ].join("\n"),
      kind: "code",
      lang: "sh",
    },
    {
      kind: "p",
      text: "Over [MCP](/install/mcp) the same two are `references_search` and `references_get`. Neither needs an account.",
    },
  ],
  path: "/references",
  sections: [],
  title: "References",
};

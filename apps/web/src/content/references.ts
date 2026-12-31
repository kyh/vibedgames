import type { Doc } from "#/lib/doc.ts";

export const referencesDoc: Doc = {
  description:
    "Prefabs your coding agent can copy into a three.js or Phaser game, rigged 3D models to load, and captures of games to study for look, timing and weight.",
  lead: [
    {
      kind: "p",
      text: "Three kinds of reference. A **prefab** is ready-made code, such as an effect: the agent copies its source into the game and changes it to fit. A **model** is a 3D character or prop with its animations, ready to load. A **capture** is a screenshot of a game, or a recording of one moment cut into frames labelled in milliseconds, for the agent to study before it builds its own.",
    },
    {
      code: [
        'vg references search "heavy sword hit"   # find one',
        "vg references get <id>                   # copy a prefab or a model in, or save a capture",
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

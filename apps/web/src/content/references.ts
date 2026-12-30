import type { Doc } from "#/lib/doc.ts";
import { effectList } from "#/lib/effect-list.ts";
import { ENGINE_NAMES } from "#/lib/engine-names.ts";

export const referencesDoc: Doc = {
  description:
    "Finished game effects your coding agent can copy into a three.js or Phaser game, and clips of games to study for timing, weight and layout.",
  lead: [
    {
      kind: "p",
      text: "Two kinds of reference. An **effect** is code: the agent copies its source into the game and changes it to fit. A **clip** is a recording of one moment in a game, cut into frames labelled in milliseconds, for the agent to study before it builds its own.",
    },
    {
      code: [
        'vg references search "heavy sword hit"   # find one',
        "vg references get hit-burst              # copy its source and pictures into the game",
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
  sections: [
    {
      blocks: [
        {
          items: effectList.map(
            ({ engine, id, summary, title }) =>
              `[${title}](/references/${id}) (${ENGINE_NAMES[engine]}, \`${id}\`): ${summary}`,
          ),
          kind: "ul",
        },
      ],
      heading: "Effects",
    },
  ],
  title: "References",
};

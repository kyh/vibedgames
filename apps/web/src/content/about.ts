import { platformBlocks } from "#/content/platform-points.ts";
import type { Doc } from "#/lib/doc.ts";
import { siteConfig } from "#/lib/site-config.ts";

export const aboutDoc: Doc = {
  description: "Vibedgames gives AI agents the three things they need to build AAA-quality games.",
  lead: platformBlocks,
  path: "/about",
  sections: [
    {
      blocks: [
        {
          kind: "p",
          text: `${siteConfig.name} is open source under the MIT license, made by ${siteConfig.author.name} and contributors.`,
        },
      ],
      heading: "Who makes it",
    },
  ],
  title: "About Vibedgames",
};

import type { Doc } from "#/lib/doc.ts";
import { docToMarkdown } from "#/lib/doc.ts";
import { siteConfig } from "#/lib/site-config.ts";

/**
 * The 404 body.
 *
 * A bare "Not Found" tells an agent nothing except that it failed. This one
 * says what the path was, and hands over the three files that let it recover
 * on its own — llms.txt for orientation, the sitemap for what exists, and the
 * docs index for the developer surface.
 */
export const notFoundDoc: (pathname?: string) => Doc = (pathname?) => {
  const requested = pathname !== undefined && pathname !== "" && pathname !== "/" ? pathname : null;

  return {
    description:
      requested !== null && requested !== ""
        ? `There is no page at ${requested} on ${siteConfig.url}.`
        : `That page does not exist on ${siteConfig.url}.`,
    lead: [
      {
        kind: "p",
        text: "The URL is wrong, or the page has moved. Nothing on this domain is generated on demand, so a path that 404s here does not exist — retrying it will not help.",
      },
    ],
    path: "/404",
    sections: [
      {
        blocks: [
          {
            items: [
              "[/llms.txt](/llms.txt) — what Vibedgames is for, when to use it, and the first command to run.",
              "[/sitemap.xml](/sitemap.xml) — every page on this domain.",
              "[/docs](/docs) — the CLI, the API, the packages and the machine-readable endpoints.",
              "[/install](/install) — install the CLI and the agent skills.",
              "[/discover](/discover) — games shipped on the platform.",
              "[/about](/about) · [/contact](/contact) · [/privacy](/privacy) — who runs this and how to reach them.",
            ],
            kind: "ul",
          },
          {
            kind: "p",
            text: "Looking for a game? Games live on their own subdomains, at `{slug}.vibedgames.com` — not under a path on this one.",
          },
        ],
        heading: "Where to look next",
      },
    ],
    title: "404 — page not found",
  };
};

export const notFoundMarkdown = (pathname?: string) => docToMarkdown(notFoundDoc(pathname));

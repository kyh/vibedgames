import type { Doc } from "#/lib/doc.ts";
import { siteConfig } from "#/lib/site-config.ts";

export const contactDoc: Doc = {
  description:
    "Ask in the open, so the next person finds the answer too. Email us anything private.",
  lead: [],
  path: "/contact",
  sections: [
    {
      action: { href: `${siteConfig.issues}/new`, label: "Open an issue" },
      blocks: [
        {
          kind: "p",
          text: "Bugs, ideas and questions about building a game. Someone may have asked already, so search first. If something broke, paste the command you ran and what it printed. If your agent is stuck, paste what it said.",
        },
      ],
      heading: "Ask on GitHub",
    },
    {
      action: { href: `mailto:${siteConfig.operator.email}`, label: "Email us" },
      blocks: [
        {
          kind: "p",
          text: `Your account or your data, a security problem, a game that should not be online, or press. Write to ${siteConfig.operator.email}, from the address on your account if it is about your account.`,
        },
      ],
      heading: "Email us",
    },
  ],
  title: "Contact Vibedgames",
};

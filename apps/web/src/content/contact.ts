import type { Doc } from "#/lib/doc.ts";
import { siteConfig } from "#/lib/site-config.ts";

export const contactDoc: Doc = {
  description:
    "How to reach the Vibedgames team: GitHub for bugs and questions, a private form for security reports, and email for your account.",
  lead: [
    {
      kind: "p",
      text: "Support happens in the open, so the answer is there for the next person, and for the next agent.",
    },
  ],
  path: "/contact",
  sections: [
    {
      action: { href: `${siteConfig.issues}/new`, label: "Open an issue" },
      blocks: [
        {
          kind: "p",
          text: `Something broke, or something is missing. Include the command you ran, its full output, the version from \`vg --version\` and, if you were deploying, the game's address. Every open issue is at [github.com/kyh/vibedgames/issues](${siteConfig.issues}).`,
        },
      ],
      heading: "Bugs and feature requests",
    },
    {
      action: { href: siteConfig.discussions, label: "Start a discussion" },
      blocks: [
        {
          kind: "p",
          text: "Which model to use, how to structure a multiplayer game, whether a genre is a good fit. If your agent is stuck, paste the transcript: the skills are in the same repository, so a bad instruction is a bug we can fix.",
        },
      ],
      heading: "Questions and help building",
    },
    {
      action: {
        href: `${siteConfig.repository}/security/advisories/new`,
        label: "Report privately",
      },
      blocks: [
        {
          kind: "p",
          text: "Report a suspected vulnerability through the private form, never in a public issue. Include the steps to reproduce it, and hold off on telling others until a fix has shipped. To report a game for abuse, malware or content that should not be hosted, name its `{slug}.vibedgames.com` address.",
        },
      ],
      heading: "Security and abuse",
    },
    {
      action: { href: `mailto:${siteConfig.operator.email}`, label: "Email us" },
      blocks: [
        {
          kind: "p",
          text: `Your credits and API keys are in [Settings](/settings). For a copy of your data, to delete your account or for any other privacy request, write to ${siteConfig.operator.email} from the address on your account. [Privacy](/privacy) says what we store.`,
        },
      ],
      heading: "Account, data and billing",
    },
    {
      action: { href: siteConfig.author.url, label: `Message ${siteConfig.twitter}` },
      blocks: [
        {
          kind: "p",
          text: `${siteConfig.author.name} answers press, partnership and integration enquiries on X. [About](/about) has the description of the product to quote.`,
        },
      ],
      heading: "Press and partnerships",
    },
  ],
  title: "Contact Vibedgames",
};

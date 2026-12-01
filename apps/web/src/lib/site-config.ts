export interface PostalAddress {
  streetAddress?: string;
  addressLocality: string;
  addressRegion?: string;
  postalCode?: string;
  addressCountry: string;
}

interface SiteContact {
  email: string | null;
  telephone: string | null;
  address: PostalAddress | null;
}

const operator = {
  email: "kai@kyh.io",
  name: "Kaiyu Hsu",
};

// WARNING: monitored channels only; JSON-LD and /contact surface them verbatim, so an unread one is worse than none.
const contact: SiteContact = {
  address: null,
  email: operator.email,
  telephone: null,
};

export const siteConfig = {
  author: {
    name: operator.name,
    url: "https://x.com/kaiyuhsu",
  },
  contact,
  description: "A game studio for your agent",
  discussions: "https://github.com/kyh/vibedgames/discussions",
  issues: "https://github.com/kyh/vibedgames/issues",
  name: "Vibedgames",
  npm: "https://www.npmjs.com/package/vibedgames",
  operator,
  repository: "https://github.com/kyh/vibedgames",
  /**
   * Verifiable public identities for schema.org `sameAs`. Only add a profile
   * that actually exists and is controlled by the project — `sameAs` is an
   * entity-resolution signal, and a dead link is worse than a short list.
   */
  sameAs: ["https://github.com/kyh/vibedgames", "https://x.com/kaiyuhsu"],
  shortName: "Vibedgames",
  /**
   * One sentence of what the product actually does, for the places that need
   * more than the tagline: JSON-LD, llms.txt, the SSR summary on `/`.
   */
  summary:
    "Vibedgames is an agent-native platform for building, hosting and shipping browser games: a coding agent installs the vg CLI and the bundled game-studio skills, generates art and audio, adds real-time multiplayer, and deploys the game to its own {slug}.vibedgames.com subdomain.",
  twitter: "@kaiyuhsu",
  url: "https://www.vibedgames.com",
};

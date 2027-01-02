const GB = 1_000_000_000;

/** What the relay may send in any 31 days: under the 1,000 GB a month Cloudflare gives free. */
export const RELAY_BUDGET_BYTES = 850 * GB;

/** One game's share of it. */
export const RELAY_GAME_BUDGET_BYTES = 200 * GB;

/** The one meter every room reports to. */
export const RELAY_METER = "relay";

const GAMES_DOMAIN = ".vibedgames.com";

/** The game a page belongs to; pages hosted anywhere else share one name, so one share. */
export const gameOf = (origin: string | null) => {
  const host = origin !== null && URL.canParse(origin) ? new URL(origin).hostname : "";
  const slug = host.endsWith(GAMES_DOMAIN) ? host.slice(0, -GAMES_DOMAIN.length) : "";

  return /^[a-z0-9-]{1,63}$/u.test(slug) ? slug : "elsewhere";
};

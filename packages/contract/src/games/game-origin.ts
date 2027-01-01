/**
 * The origin a deployed game is served at: its slug as a subdomain of the
 * platform's registrable domain. The web app lives on `www.`, games beside it,
 * so `https://www.vibedgames.com` and `https://vibedgames.com` both put
 * `my-game` at `https://my-game.vibedgames.com`.
 */
export const gameOrigin = (baseUrl: string | URL, slug: string) => {
  const base = new URL(baseUrl);
  const host = base.host.startsWith("www.") ? base.host.slice("www.".length) : base.host;

  return `${base.protocol}//${slug}.${host}`;
};

/** Where a game's own address serves its cover videos, which no deploy replaces or removes. */
export const COVER_PATH = "/__vg/cover/";

/** The storage key of one of a game's cover videos, beside its deployments. */
export const coverKey = (gameId: string, file: string) => `games/${gameId}/cover/${file}`;

/** Where a deployment keeps its cover image, at its root, in order of preference. */
export const OG_IMAGE_CANDIDATES = ["og.jpg", "og.png", "og.webp"];

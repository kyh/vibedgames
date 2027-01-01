import type { Db } from "@repo/db/drizzle-client";

const FRESH_MS = 60_000;
const MOST = 500;
const HASHED = /\/assets\/(?:[^/]+\/)*[^/]+-(?<hash>[\w-]{8})\.[a-z0-9]+$/u;

interface LiveGame {
  deploymentId: string;
  id: string;
  name: string | null;
}

const seen = new Map<string, { at: number; game: LiveGame }>();

const remember = (slug: string, game: LiveGame) => {
  seen.delete(slug);
  seen.set(slug, { at: Date.now(), game });

  const [oldest] = seen.keys();

  if (seen.size > MOST && oldest !== undefined) {
    seen.delete(oldest);
  }
};

/** The game at `slug` and its live deployment, from D1. */
export const liveGame = async (db: Db, slug: string) => {
  const g = await db.query.game.findFirst({
    columns: { currentDeploymentId: true, id: true, name: true },
    where: { slug },
  });

  const deploymentId = g?.currentDeploymentId;

  if (
    g === undefined ||
    deploymentId === undefined ||
    deploymentId === null ||
    deploymentId === ""
  ) {
    seen.delete(slug);

    return null;
  }

  const game = { deploymentId, id: g.id, name: g.name } satisfies LiveGame;
  remember(slug, game);

  return game;
};

/** What `liveGame` last said about `slug`, if that was under a minute ago. */
export const recentGame = (slug: string) => {
  const known = seen.get(slug);

  return known && Date.now() - known.at < FRESH_MS ? known.game : null;
};

/**
 * Whether the bundler named this file after its contents (`assets/index-BRclaZHv.js`).
 * Such a name means the same bytes in every deployment, so a lookup that is a
 * deploy behind still finds the right file, or none. Any other name could
 * answer with the old bytes, which the browser would then keep for a year. A
 * hash with no capital or no small letter is taken for a word and looked up.
 */
export const isHashed = (pathname: string) => {
  const hash = HASHED.exec(pathname)?.groups?.hash ?? "";

  return /[A-Z]/u.test(hash) && /[a-z]/u.test(hash);
};

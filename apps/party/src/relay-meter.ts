import { DurableObject } from "cloudflare:workers";

import { RELAY_BUDGET_BYTES, RELAY_GAME_BUDGET_BYTES } from "./relay-budget.ts";

const DAY_MS = 86_400_000;
const WINDOW_DAYS = 31;

/**
 * Adds up what rooms say they sent through the relay, by day and game, and says
 * when a budget is spent. Cloudflare has no spending limit for Realtime. The
 * window slides, so no billing period can hold more than one budget.
 */
export class VgRelayMeter extends DurableObject {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.storage.sql.exec(
      "CREATE TABLE IF NOT EXISTS usage (day INTEGER, game TEXT, bytes INTEGER, PRIMARY KEY (day, game))",
    );
  }

  /** Records `bytes` more for a game, and answers whether it may go on using the relay. */
  spend(game: string, bytes: number) {
    const { sql } = this.ctx.storage;
    const today = Math.floor(Date.now() / DAY_MS);
    sql.exec("DELETE FROM usage WHERE day <= ?", today - WINDOW_DAYS);

    if (bytes > 0) {
      sql.exec(
        "INSERT INTO usage VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET bytes = bytes + excluded.bytes",
        today,
        game,
        Math.round(bytes),
      );
    }

    const { all, own } = sql
      .exec<{ all: number; own: number }>(
        'SELECT TOTAL(bytes) AS "all", TOTAL(bytes) FILTER (WHERE game = ?) AS own FROM usage',
        game,
      )
      .one();

    return all < RELAY_BUDGET_BYTES && own < RELAY_GAME_BUDGET_BYTES;
  }
}

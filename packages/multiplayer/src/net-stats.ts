import type { MultiplayerConnectionStatus } from "./types.ts";

export interface NetStats {
  /** Remote-entity frames rendered: one per `Interpolator.sample()` with data. */
  frames: number;
  /**
   * Of those, drawn past the newest update: extrapolated or held because the
   * next one was late. A sender that keeps stamping while idle never starves.
   */
  starved: number;
  /** Of those, held still past the extrapolation limit: a visible freeze. */
  stalled: number;
  /** Updates `Interpolator.push()` accepted. */
  updates: number;
  /**
   * How far behind server time remotes were drawn (ms), median and 95th
   * percentile over the frames counted: the latency a player sees on everyone
   * else, sender to server to here plus the interpolation buffer. Null until
   * a frame stamped in server time (`serverNow()`) is drawn.
   */
  delayMs: { p50: number; p95: number } | null;
}

export interface NetClientInfo {
  /** The room the client is in (an overflow sibling once the first fills). */
  room: string;
  status: MultiplayerConnectionStatus;
  playerId: string | null;
  isHost: boolean;
  /** Fastest recent round trip to the server (ms); null before the first probe returns. */
  rttMs: number | null;
}

/** What `globalThis.__VG_NET__` holds. */
export interface NetProbe {
  /** Totals since the page loaded, or since `reset()`. */
  stats: () => NetStats;
  /** Zero the totals, to measure a window. */
  reset: () => void;
  /** Every live `MultiplayerClient` on the page. */
  clients: () => NetClientInfo[];
}

declare global {
  var __VG_NET__: NetProbe | undefined;
}

/** A client that can report itself (MultiplayerClient). */
export interface NetClientSource {
  netInfo: () => NetClientInfo;
  /** Server time now, once its clock has synced; null before. */
  serverNow: () => number | null;
}

const DELAY_BUCKET_MS = 5;
const DELAY_BUCKETS = 800;
const totals = { frames: 0, stalled: 0, starved: 0, updates: 0 };
const delays = new Uint32Array(DELAY_BUCKETS);
let delayCount = 0;
const sources = new Set<NetClientSource>();
let published = false;

const percentile = (p: number) => {
  const want = Math.ceil(delayCount * p);
  let seen = 0;

  for (let i = 0; i < DELAY_BUCKETS; i += 1) {
    seen += delays[i] ?? 0;

    if (seen >= want) {
      return (i + 0.5) * DELAY_BUCKET_MS;
    }
  }

  return DELAY_BUCKETS * DELAY_BUCKET_MS;
};

/** A copy of the totals since the page loaded, or since the last reset. */
export const netStats: () => NetStats = () => ({
  ...totals,
  delayMs: delayCount > 0 ? { p50: percentile(0.5), p95: percentile(0.95) } : null,
});

const probe: NetProbe = {
  clients: () => [...sources].map((source) => source.netInfo()),
  reset: () => {
    totals.frames = 0;
    totals.stalled = 0;
    totals.starved = 0;
    totals.updates = 0;
    delays.fill(0);
    delayCount = 0;
  },
  stats: netStats,
};

const publish = () => {
  if (published) {
    return;
  }

  published = true;
  Object.defineProperty(globalThis, "__VG_NET__", { configurable: true, value: probe });
};

const serverTime = () => {
  for (const source of sources) {
    const now = source.serverNow();

    if (now !== null) {
      return now;
    }
  }

  return null;
};

const countDelay = (renderAt: number) => {
  const now = serverTime();

  if (now === null) {
    return;
  }

  const delay = now - renderAt;

  if (delay >= 0 && delay < 10_000) {
    const bucket = Math.min(DELAY_BUCKETS - 1, Math.floor(delay / DELAY_BUCKET_MS));
    delays[bucket] = (delays[bucket] ?? 0) + 1;
    delayCount += 1;
  }
};

/**
 * Count one rendered frame drawn at `renderAt` on the sender's clock, whose
 * newest update is stamped `newest`.
 */
export const countFrame = (renderAt: number, newest: number, maxExtrapolateMs: number) => {
  publish();
  totals.frames += 1;
  countDelay(renderAt);
  const overMs = renderAt - newest;

  if (overMs > 0) {
    totals.starved += 1;
  }

  if (overMs > maxExtrapolateMs) {
    totals.stalled += 1;
  }
};

/** Count one accepted update. */
export const countUpdate = () => {
  publish();
  totals.updates += 1;
};

/** List a live client in `clients()`; the returned function takes it off again. */
export const trackClient = (source: NetClientSource) => {
  publish();
  sources.add(source);

  return () => {
    sources.delete(source);
  };
};

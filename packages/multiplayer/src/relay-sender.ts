import type { RelayAudience } from "./types.ts";
import { MAX_RELAY_ITEM_CHARS } from "./types.ts";

const PACKET_CHARS = 1000;
const REPEATS = 2;
const HISTORY = 24;

interface Sent {
  n: number;
  raw: string;
  to: string[] | undefined;
  fresh: boolean;
}

const fits = ({ raw }: Sent) => raw.length <= MAX_RELAY_ITEM_CHARS;

/**
 * Numbers what this player sends, and packs the newest of it for the relay.
 * Each packet repeats the last messages before it while they fit, so the next
 * packet makes up for a lost one. What is meant for the host alone goes on the
 * host's channel; the channel everybody reads only says that it was sent.
 */
export class RelaySender {
  // WARNING: numbers must keep rising through a reload, so a page starts from the clock.
  private last = Date.now();
  private readonly recent: Sent[] = [];

  next() {
    this.last += 1;

    return this.last;
  }

  /** Queues a message, as the socket carried it, for the next packets. */
  add(n: number, raw: string, to?: string[]) {
    this.recent.push({ fresh: true, n, raw, to });
  }

  /** The packet for one audience, or null when nothing new is for it. */
  pack(audience: RelayAudience, hostId: string | null) {
    const open = (item: Sent) =>
      fits(item) &&
      (audience === "all"
        ? item.to === undefined
        : hostId !== null && item.to?.includes(hostId) === true);

    if (!this.recent.some((item) => item.fresh && open(item))) {
      return null;
    }

    const parts: string[] = [];
    let size = 0;
    let repeats = 0;

    for (const item of this.recent.toReversed()) {
      if (open(item)) {
        repeats += item.fresh ? 0 : 1;

        if (!item.fresh && (repeats > REPEATS || size + item.raw.length > PACKET_CHARS)) {
          break;
        }

        parts.push(item.raw);
        size += item.raw.length;
      } else if (audience === "all" && item.to !== undefined) {
        parts.push(JSON.stringify({ n: item.n, to: item.to }));
      }
    }

    return `[${parts.toReversed().join(",")}]`;
  }

  /** Call once every audience has its packet. */
  settle() {
    this.recent.splice(0, Math.max(0, this.recent.length - HISTORY));

    for (const item of this.recent) {
      item.fresh = false;
    }
  }
}

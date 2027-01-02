import type { JsonValue, RelayedMessage } from "./types.ts";
import { isJsonNumber, isJsonObject, isJsonString, parseJson } from "./validation.ts";

const MAX_HELD = 64;
const MAX_AHEAD = 128;

/**
 * One numbered message in a packet: the message, or only its number and who it
 * is for, when the packet's other readers must not have it. Those it names wait
 * for another copy; the rest pass it by.
 */
export type RelayItem = { n: number; message: RelayedMessage } | { n: number; to?: string[] };

const readMessage = (type: JsonValue | undefined, data: JsonValue | undefined) => {
  if (type === "state_patch" && Array.isArray(data)) {
    return { data, type } as const;
  }

  if (!isJsonObject(data)) {
    return null;
  }

  if (type === "player_state_patch") {
    return { data, type } as const;
  }

  return type === "emit" && isJsonString(data.event) ? ({ data, type } as const) : null;
};

const readIds = (value: JsonValue | undefined) =>
  Array.isArray(value) ? value.filter((id) => isJsonString(id)) : undefined;

/** The items of a packet, skipping what isn't one. */
export const readPacket = (raw: string) => {
  const items: RelayItem[] = [];
  let parsed: JsonValue;

  try {
    parsed = parseJson(raw);
  } catch {
    return items;
  }

  for (const item of Array.isArray(parsed) ? parsed : []) {
    if (!isJsonObject(item) || !isJsonNumber(item.n)) {
      continue;
    }

    const message = readMessage(item.type, item.data);
    items.push(message ? { message, n: item.n } : { n: item.n, to: readIds(item.to) });
  }

  return items;
};

/**
 * One other player's messages, put back in the order they were sent, each once,
 * whichever of the relay and the socket brought it first.
 *
 * The socket is the authority: it brings everything meant for this player, in
 * order, so a number it reaches settles every number below. The relay runs
 * ahead of it only while no number is missing.
 */
export class RelayFeed {
  private applied: number | null = null;
  private readonly held = new Map<number, RelayItem>();
  private ahead: { message: RelayedMessage; n: number }[] = [];

  /** Notes the socket's copy of message `n`. Returns whether it is still to be applied. */
  reach(n: number) {
    const fresh = this.applied === null || n > this.applied;
    this.ahead = this.ahead.filter((item) => item.n > n);

    if (fresh) {
      this.applied = n;
      this.trim();
    }

    return fresh;
  }

  /** Messages the relay brought that the socket hasn't yet. */
  get early() {
    return this.ahead.map(({ message }) => message);
  }

  forgetEarly() {
    this.ahead = [];
  }

  hold(items: RelayItem[]) {
    for (const item of items) {
      const known = this.held.get(item.n);

      if (
        (this.applied === null || item.n > this.applied) &&
        (known === undefined || "message" in item)
      ) {
        this.held.set(item.n, item);
      }
    }

    for (const n of this.held.keys()) {
      if (this.held.size <= MAX_HELD) {
        break;
      }

      this.held.delete(n);
    }
  }

  /**
   * Applies what is next in line, stopping at a gap, at a message whose content
   * only the socket brings to `me`, and where `apply` answers false.
   */
  drain(me: string, apply: (message: RelayedMessage) => boolean) {
    let count = 0;

    while (this.applied !== null) {
      const next = this.held.get(this.applied + 1);

      if (next === undefined) {
        break;
      }

      if ("message" in next) {
        if (!apply(next.message)) {
          break;
        }

        this.ahead.push({ message: next.message, n: next.n });
        this.ahead.splice(0, this.ahead.length - MAX_AHEAD);
      } else if (next.to === undefined || next.to.includes(me)) {
        break;
      }

      this.applied = next.n;
      this.held.delete(next.n);
      count += 1;
    }

    return count > 0;
  }

  private trim() {
    for (const n of this.held.keys()) {
      if (this.applied !== null && n <= this.applied) {
        this.held.delete(n);
      }
    }
  }
}

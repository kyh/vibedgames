import type { SenderClock } from "@vibedgames/multiplayer";

import type { NetSession } from "./session.ts";

/**
 * The room host's stream clock (`client.hostClock`) of whichever session the
 * scene has now: the guest's views are built before it connects, and every
 * one of them draws on this one clock.
 */
export class HostClock implements SenderClock {
  private readonly session: () => NetSession | undefined;

  constructor(session: () => NetSession | undefined) {
    this.session = session;
  }

  private get clock() {
    return this.session()?.hostClock ?? null;
  }

  get synced() {
    return this.clock?.synced ?? false;
  }

  observe(sentAt: number, receivedAt?: number) {
    this.clock?.observe(sentAt, receivedAt);
  }

  now(localNow = performance.now()) {
    return this.clock?.now(localNow) ?? localNow;
  }

  hold(localNow?: number, floor?: number) {
    return this.clock?.hold(localNow, floor) ?? 0;
  }
}

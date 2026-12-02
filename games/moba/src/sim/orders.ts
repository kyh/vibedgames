import { breakChannel } from "./abilities.ts";
import { findPath } from "./nav.ts";
import { disabled } from "./stats.ts";
import type { Order, Unit, World } from "./types.ts";

export const issueOrder = (w: World, u: Unit, order: Order) => {
  if (!u.alive) {
    return;
  }

  if (disabled(u)) {
    if (order.type === "hold" || order.type === "idle") {
      u.order = order;
      u.path = [];
    }

    return;
  }

  if (u.hero?.channel) {
    breakChannel(w, u);
  }

  u.order = order;

  if (order.type === "move" || order.type === "attackMove") {
    u.path = findPath(u, order.to);
    u.pathIdx = 0;
    u.repathAt = w.now + 1500;
  } else {
    u.path = [];
  }

  if (u.pendingAttack?.aimX === undefined) {
    u.pendingAttack = null;
  }
};

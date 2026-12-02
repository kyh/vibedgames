import { isJsonNumber, isJsonObject, isJsonString } from "./json.ts";

import type { AbilityKey } from "../data/heroes.ts";
import { isUpgradeId } from "../data/siege.ts";
import type { GameMode, UpgradeId } from "../data/siege.ts";
import type { Order } from "../sim/types.ts";
import type { JsonObject, JsonValue } from "./json.ts";

/** Read when a client connects, not at import, so the pure protocol below
 *  also loads under node for the netcode tests. */
export const multiplayerHost = () =>
  import.meta.env.DEV ? "http://localhost:8787" : "https://party.vibedgames.com";

export const PARTY = "vg-server";
const ROOM_PREFIX = "moba-v4";

/** `?room=<code>` joins a private room (play with friends, isolated test runs);
 *  anything else lands in the shared default room. Each mode has its own rooms. */
export const roomFromLocation = (mode: GameMode) => {
  const code = new URLSearchParams(window.location.search).get("room") ?? "";
  const prefix = `${ROOM_PREFIX}-${mode}`;

  return /^[\w-]{1,32}$/u.test(code) ? `${prefix}-${code}` : `${prefix}-default`;
};

/** Every intent but `join` may carry `seq`: the guest's input counter, which
 *  the host echoes back as the newest input it has applied to that hero, so the
 *  guest can line its prediction up with the host's copy (net/predict.ts). */
export type Intent =
  | { kind: "join"; defId: string }
  | { kind: "order"; order: Order; seq?: number }
  | {
      kind: "cast";
      key: AbilityKey;
      point?: { x: number; y: number };
      targetId?: string;
      seq?: number;
    }
  | { kind: "level"; key: AbilityKey; seq?: number }
  | { kind: "buy"; itemId: string; seq?: number }
  | { kind: "useItem"; slot: number; point?: { x: number; y: number }; seq?: number }
  | { kind: "dash"; dx: number; dy: number; seq?: number }
  /** Aim direction (unit vector) and whether the trigger is held. */
  | { kind: "aim"; x: number; y: number; firing: boolean; seq?: number }
  | { kind: "upgrade"; id: UpgradeId; seq?: number };

export const INTENT_EVENT = "intent";
export const TICK_EVENT = "tick";

const isVec2 = (v: JsonValue | undefined): v is { x: number; y: number } =>
  isJsonObject(v) && isJsonNumber(v.x) && isJsonNumber(v.y);

const isAbilityKey = (v: JsonValue | undefined): v is AbilityKey =>
  v === "Q" || v === "W" || v === "E" || v === "R";

const parseOrder: (v: JsonValue | undefined) => Order | null = (v) => {
  if (!isJsonObject(v) || !isJsonString(v.type)) {
    return null;
  }

  switch (v.type) {
    case "idle": {
      return { type: "idle" };
    }

    case "hold": {
      return { type: "hold" };
    }

    case "lane": {
      return { type: "lane" };
    }

    case "neutral": {
      return { type: "neutral" };
    }

    case "fountain": {
      return { type: "fountain" };
    }

    case "move": {
      return isVec2(v.to) ? { to: { x: v.to.x, y: v.to.y }, type: "move" } : null;
    }

    case "attackMove": {
      return isVec2(v.to) ? { to: { x: v.to.x, y: v.to.y }, type: "attackMove" } : null;
    }

    case "moveDir": {
      return isJsonNumber(v.dx) && isJsonNumber(v.dy)
        ? { dx: v.dx, dy: v.dy, type: "moveDir" }
        : null;
    }

    case "attackUnit": {
      return isJsonString(v.targetId) ? { targetId: v.targetId, type: "attackUnit" } : null;
    }

    default: {
      return null;
    }
  }
};

const parseCast = (v: JsonObject) => {
  if (!isAbilityKey(v.key)) {
    return null;
  }

  const out: Intent = { key: v.key, kind: "cast" };

  if (isVec2(v.point)) {
    out.point = { x: v.point.x, y: v.point.y };
  }

  if (isJsonString(v.targetId)) {
    out.targetId = v.targetId;
  }

  return out;
};

const parseUseItem = (v: JsonObject) => {
  if (!isJsonNumber(v.slot) || !Number.isInteger(v.slot)) {
    return null;
  }

  const out: Intent = { kind: "useItem", slot: v.slot };

  if (isVec2(v.point)) {
    out.point = { x: v.point.x, y: v.point.y };
  }

  return out;
};

const parseAim = (v: JsonObject) => {
  if (!isJsonNumber(v.x) || !isJsonNumber(v.y) || typeof v.firing !== "boolean") {
    return null;
  }

  const len = Math.hypot(v.x, v.y);

  if (!Number.isFinite(len) || len < 1e-3) {
    return null;
  }

  return { firing: v.firing, kind: "aim", x: v.x / len, y: v.y / len } satisfies Intent;
};

const isSeq = (v: JsonValue | undefined): v is number =>
  isJsonNumber(v) && Number.isSafeInteger(v) && v >= 0;

const parseIntentBody: (v: JsonObject) => Intent | null = (v) => {
  if (!isJsonString(v.kind)) {
    return null;
  }

  switch (v.kind) {
    case "join": {
      return isJsonString(v.defId) ? { defId: v.defId, kind: "join" } : null;
    }

    case "order": {
      const order = parseOrder(v.order);

      return order ? { kind: "order", order } : null;
    }

    case "cast": {
      return parseCast(v);
    }

    case "level": {
      return isAbilityKey(v.key) ? { key: v.key, kind: "level" } : null;
    }

    case "buy": {
      return isJsonString(v.itemId) ? { itemId: v.itemId, kind: "buy" } : null;
    }

    case "useItem": {
      return parseUseItem(v);
    }

    case "dash": {
      return isJsonNumber(v.dx) && isJsonNumber(v.dy) ? { dx: v.dx, dy: v.dy, kind: "dash" } : null;
    }

    case "aim": {
      return parseAim(v);
    }

    case "upgrade": {
      return isUpgradeId(v.id) ? { id: v.id, kind: "upgrade" } : null;
    }

    default: {
      return null;
    }
  }
};

/** Validate a wire payload into a typed Intent, or null if malformed. */
export const parseIntent: (v: JsonValue) => Intent | null = (v) => {
  if (!isJsonObject(v)) {
    return null;
  }

  const intent = parseIntentBody(v);

  if (intent && intent.kind !== "join" && isSeq(v.seq)) {
    intent.seq = v.seq;
  }

  return intent;
};

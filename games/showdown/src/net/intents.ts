import { isJsonNumber, isJsonObject, isJsonString } from "@vibedgames/multiplayer";
import type { JsonValue } from "@vibedgames/multiplayer";

import { isBrawlerId } from "../config.ts";
import { parseInputState } from "./input-intent.ts";
import { MAX_NAME_LENGTH } from "./protocol.ts";
import type { Intent } from "./protocol.ts";

const MAX_COORD = 40;

const clamp1 = (n: number) => Math.max(-1, Math.min(1, n));
const clampCoord = (n: number) => Math.max(-MAX_COORD, Math.min(MAX_COORD, n));
const num = (v: JsonValue | undefined) => (isJsonNumber(v) ? v : 0);

const isSeq = (v: JsonValue | undefined): v is number =>
  isJsonNumber(v) && Number.isSafeInteger(v) && v >= 1;

const isTick = (v: JsonValue | undefined): v is number =>
  isJsonNumber(v) && Number.isSafeInteger(v) && v >= 0;

/** Parse a wire intent field by field; a malformed or spoofed shape yields null. */
export const parseIntent: (payload: JsonValue) => Intent | null = (payload) => {
  if (!isJsonObject(payload)) {
    return null;
  }

  if (payload.kind === "join") {
    const { kit, name } = payload;

    if (!isJsonString(kit) || !isBrawlerId(kit) || !isJsonString(name)) {
      return null;
    }

    return { kind: "join", kit, name: name.slice(0, MAX_NAME_LENGTH) };
  }

  const { seq, tick } = payload;

  if (!isSeq(seq) || !isTick(tick) || !isJsonString(payload.kind)) {
    return null;
  }

  switch (payload.kind) {
    case "input": {
      return { ...parseInputState(payload), kind: "input", seq, tick };
    }

    case "evade": {
      const { dx, dz } = payload;

      if (!isJsonNumber(dx) || !isJsonNumber(dz)) {
        return null;
      }

      return { dx: clamp1(dx), dz: clamp1(dz), kind: "evade", seq, tick };
    }

    case "attack":
    case "super": {
      return {
        dx: clamp1(num(payload.dx)),
        dz: clamp1(num(payload.dz)),
        kind: payload.kind,
        seq,
        tick,
        x: clampCoord(num(payload.x)),
        z: clampCoord(num(payload.z)),
      };
    }

    default: {
      return null;
    }
  }
};

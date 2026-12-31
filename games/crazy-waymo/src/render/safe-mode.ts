import { clearStored, readStored, writeStored } from "@repo/embed";

const KEY = "crazy-waymo:gpu-lost";

const param = () => {
  try {
    return new URLSearchParams(window.location.search).get("safe");
  } catch {
    return null;
  }
};

export const clearSafeMode = () => clearStored(KEY);

let cached: boolean | null = null;

const coarsePointer = () =>
  typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

/** The device lost a context before (or `?safe=1` says to act as if): the
 *  world shrinks further than a phone's default reach. */
export const contextLostBefore = () => {
  if (cached !== null) {
    return cached;
  }

  const p = param();

  if (p === "0") {
    clearStored(KEY);
    cached = false;
  } else {
    cached = p === "1" || readStored(KEY) !== null;
  }

  return cached;
};

export const safeMode = () => contextLostBefore() || (coarsePointer() && param() !== "0");

/** Called from the context-lost handler: the next boot runs small. */
export const recordContextLoss = () => writeStored(KEY, String(Date.now()));

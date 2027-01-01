export const takes = [
  "Blast",
  "CastRaiseHand",
  "Explode",
  "Fling",
  "PullIntoSelf",
  "RaiseHandHold",
  "Siphon",
  "SpearThrow",
] as const;

export type Take = (typeof takes)[number];

export const sampleRate = 30;
export const channels = 73;

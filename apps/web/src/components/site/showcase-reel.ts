/**
 * The reel of clips on the install pages. On `auto` the clips play and take turns;
 * someone who steps through them by hand has it `held` on the one they chose, still
 * playing; `paused` stops both.
 */
export interface Reel {
  index: number;
  mode: "auto" | "held" | "paused";
}

type ReelEvent = { type: "turned" } | { type: "stepped"; by: 1 | -1 } | { type: "toggled" };

export const reelReducer = (count: number) => {
  const reduce: (reel: Reel, event: ReelEvent) => Reel = (reel, event) => {
    switch (event.type) {
      case "turned": {
        return reel.mode === "auto" ? { ...reel, index: (reel.index + 1) % count } : reel;
      }

      case "stepped": {
        return {
          index: (reel.index + event.by + count) % count,
          mode: reel.mode === "paused" ? "paused" : "held",
        };
      }

      default: {
        return { ...reel, mode: reel.mode === "paused" ? "auto" : "paused" };
      }
    }
  };

  return reduce;
};

import type { ListedReference } from "@repo/contract/references/references-schema";

/**
 * Where the references page is: on its grid, with one reference `open` on the
 * stage, or with that one `landing`, on its way back to its card.
 */
export type Stage =
  | { at: "grid" }
  | {
      at: "open";
      /** Opened by its card, so closing it goes back a page rather than on to one. */
      fromGrid: boolean;
      id: string;
      /** What the grid knew of it when it opened: a search can since have dropped it. */
      outline: ListedReference | undefined;
    }
  | { at: "landing"; id: string };

export type StageEvent =
  | { type: "opened"; id: string; outline: ListedReference | undefined }
  | { type: "closed" }
  | { type: "landed" };

/** The reference that is off the grid, whose card stands empty. */
export const liftedOf = (stage: Stage) => (stage.at === "grid" ? undefined : stage.id);

export const stageAt: (id: string | undefined) => Stage = (id) =>
  id === undefined ? { at: "grid" } : { at: "open", fromGrid: false, id, outline: undefined };

export const stageReducer: (stage: Stage, event: StageEvent) => Stage = (stage, event) => {
  switch (event.type) {
    case "opened": {
      return {
        at: "open",
        fromGrid: stage.at !== "open" || stage.fromGrid,
        id: event.id,
        outline: event.outline,
      };
    }

    case "closed": {
      return stage.at === "open" ? { at: "landing", id: stage.id } : stage;
    }

    default: {
      return stage.at === "landing" ? { at: "grid" } : stage;
    }
  }
};

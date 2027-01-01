/** The clip as its label was showing it, which is part way in if the pointer had only just arrived. */
export interface ClipOnLabel {
  frame: HTMLCanvasElement;
  shown: { filter: string; opacity: number; scale: number };
}

/** A cartridge on its way from the shelf into the dock. */
export interface Insertion {
  kind: "insertion";
  slug: string;
  /** Where it was picked up, in the viewport. */
  from: DOMRect;
  clip: ClipOnLabel | null;
  /** The player set off for another page first: it is dropped, but the shelf stays cleared until that page is up. */
  dropped?: boolean;
}

/** A cartridge on its way out of the dock and back to its place on the shelf. */
interface Ejection {
  kind: "ejection";
  slug: string;
  /** Out of a game, or turned back on its way into one, when the shelf has yet to clear. */
  from: "game" | "shelf";
  /** `leaving` until the shelf is up, `arrived` once it is, `flying` from when the cartridge clears the slot. */
  stage: "leaving" | "arrived" | "flying";
}

export type Trip = Insertion | Ejection;

/**
 * What can happen to a trip. Setting off for the shelf `ejects` the game the
 * player was in, if its cartridge is to be seen leaving; setting off for any other
 * page names the `game` it plays, if it plays one.
 */
export type TripEvent =
  | { type: "picked"; cartridge: Omit<Insertion, "kind"> }
  | { type: "left-for-shelf"; ejects: string | undefined }
  | { type: "left-for-page"; game: string | undefined }
  | { type: "shelf-shown"; hasHome: boolean }
  | { type: "shelf-gone" }
  | { type: "cleared-slot" }
  | { type: "landed" };

const turnBack = (trip: Trip | null, ejects: string | undefined) => {
  if (trip === null) {
    return ejects === undefined
      ? null
      : ({ from: "game", kind: "ejection", slug: ejects, stage: "leaving" } as const);
  }

  return trip.kind === "ejection"
    ? trip
    : ({ from: "shelf", kind: "ejection", slug: trip.slug, stage: "arrived" } as const);
};

const carryOn = (trip: Trip | null, game: string | undefined) => {
  if (trip?.kind !== "insertion") {
    return null;
  }

  return game === trip.slug ? trip : { ...trip, dropped: true };
};

const ejectionAfter: (
  trip: Ejection,
  event: Extract<TripEvent, { type: "shelf-shown" | "cleared-slot" | "landed" }>,
) => Ejection | null = (trip, event) => {
  if (event.type === "landed") {
    return null;
  }

  if (event.type === "cleared-slot") {
    return { ...trip, stage: "flying" };
  }

  if (trip.stage !== "leaving") {
    return trip;
  }

  return event.hasHome ? { ...trip, stage: "arrived" } : null;
};

/** The one cartridge that can be travelling between the shelf and the dock, and every way its trip can change. */
export const tripReducer: (trip: Trip | null, event: TripEvent) => Trip | null = (trip, event) => {
  switch (event.type) {
    case "picked": {
      return trip?.kind === "insertion" ? trip : { ...event.cartridge, kind: "insertion" };
    }

    case "left-for-shelf": {
      return turnBack(trip, event.ejects);
    }

    case "left-for-page": {
      return carryOn(trip, event.game);
    }

    case "shelf-gone": {
      return trip?.kind === "insertion" ? null : trip;
    }

    default: {
      return trip?.kind === "ejection" ? ejectionAfter(trip, event) : trip;
    }
  }
};

/** Whether the dock is closed to a slot for this trip. It opens again as soon as an ejected cartridge is clear. */
export const needsSlot = (trip: Trip | null) =>
  trip !== null && !(trip.kind === "ejection" && trip.stage === "flying");

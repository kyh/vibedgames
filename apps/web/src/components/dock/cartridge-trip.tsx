import { useMatch, useRouter } from "@tanstack/react-router";
import {
  createContext,
  createRef,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { featuredGames, gameSearchSchema } from "#/components/game/data.ts";
import { pageScroller } from "#/lib/page-scroller.ts";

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

interface TripContextValue {
  trip: Trip | null;
  insert: (insertion: Omit<Insertion, "kind">) => void;
  takeOff: () => void;
  land: () => void;
  homeRef: React.RefObject<HTMLAnchorElement | null>;
  searchRef: React.RefObject<HTMLInputElement | null>;
}

const outsideProvider = () => {
  throw new Error("No TripProvider above");
};

const TripContext = createContext<TripContextValue>({
  homeRef: createRef(),
  insert: outsideProvider,
  land: outsideProvider,
  searchRef: createRef(),
  takeOff: outsideProvider,
  trip: null,
});

export const useTrip = () => useContext(TripContext);

export const prefersReducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

interface Place {
  pathname: string;
  search: unknown;
}

const gameAt = ({ pathname, search }: Place) =>
  pathname === "/" ? gameSearchSchema.parse(search).game : undefined;

const ejectionFrom = (place: Place | undefined) => {
  const slug = place && gameAt(place);
  const game = featuredGames.find((item) => item.slug === slug);

  if (game === undefined || prefersReducedMotion()) {
    return null;
  }

  return { from: "game", kind: "ejection", slug: game.slug, stage: "leaving" } as const;
};

const redirect = (trip: Trip | null, from: Place | undefined, to: Place) => {
  if (to.pathname === "/discover") {
    if (trip === null) {
      return ejectionFrom(from);
    }

    return trip.kind === "ejection"
      ? trip
      : ({ from: "shelf", kind: "ejection", slug: trip.slug, stage: "arrived" } as const);
  }

  if (trip?.kind !== "insertion") {
    return null;
  }

  return gameAt(to) === trip.slug ? trip : { ...trip, dropped: true };
};

/**
 * Holds the cartridge travelling between the shelf and the dock. Picking one
 * inserts it: the dock flies it in, then opens the game. Going from a game to
 * the shelf ejects it: the dock lifts it out as soon as the player sets off, and
 * flies it home once the shelf is up, scrolled to where it was picked from. The
 * dock calls `takeOff` as it clears the slot and `land` when it is home, and the
 * shelf marks that home with `homeRef`.
 *
 * Either can turn into the other part way. An insertion's match stays until the
 * game's page has loaded, so setting off for anywhere else is caught as it starts.
 */
export const TripProvider = ({ children }: { children: React.ReactNode }) => {
  const router = useRouter();
  const onShelf = useMatch({ from: "/_site/discover", shouldThrow: false }) !== undefined;
  const [trip, setTrip] = useState<Trip | null>(null);
  const homeRef = useRef<HTMLAnchorElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const shelfScroll = useRef(0);

  if (trip?.kind === "insertion" && !onShelf) {
    setTrip(null);
  }

  useEffect(() => {
    const stopRedirecting = router.subscribe("onBeforeNavigate", ({ fromLocation, toLocation }) => {
      setTrip((current) => redirect(current, fromLocation, toLocation));
    });

    const stopArriving = router.subscribe("onRendered", ({ toLocation }) => {
      if (toLocation.pathname !== "/discover") {
        return;
      }

      const home = homeRef.current;

      if (home !== null) {
        pageScroller()?.scrollTo({ behavior: "instant", top: shelfScroll.current });
        home.scrollIntoView({ behavior: "instant", block: "nearest" });
      }

      setTrip((current) => {
        if (current?.kind !== "ejection" || current.stage !== "leaving") {
          return current;
        }

        return home === null ? null : { ...current, stage: "arrived" };
      });
    });

    return () => {
      stopRedirecting();
      stopArriving();
    };
  }, [router]);

  const insert = useCallback((next: Omit<Insertion, "kind">) => {
    shelfScroll.current = pageScroller()?.scrollTop ?? 0;
    setTrip((current) =>
      current?.kind === "insertion" ? current : { ...next, kind: "insertion" },
    );
  }, []);

  const takeOff = useCallback(() => {
    setTrip((current) =>
      current?.kind === "ejection" ? { ...current, stage: "flying" } : current,
    );
  }, []);

  const land = useCallback(() => {
    setTrip((current) => (current?.kind === "ejection" ? null : current));
  }, []);

  const value = useMemo(
    () => ({ homeRef, insert, land, searchRef, takeOff, trip }),
    [insert, land, takeOff, trip],
  );

  return <TripContext value={value}>{children}</TripContext>;
};

import { useMatch, useRouter } from "@tanstack/react-router";
import {
  createContext,
  createRef,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
} from "react";

import type { Insertion, Trip } from "#/components/dock/cartridge-trip.ts";
import { tripReducer } from "#/components/dock/cartridge-trip.ts";
import { featuredGames, gameSearchSchema } from "#/components/game/data.ts";

interface DockContextValue {
  trip: Trip | null;
  insert: (cartridge: Omit<Insertion, "kind">) => void;
  takeOff: () => void;
  land: () => void;
  homeRef: React.RefObject<HTMLAnchorElement | null>;
  searchRef: React.RefObject<HTMLInputElement | null>;
  restartSearch: () => void;
}

const outsideProvider = () => {
  throw new Error("No DockProvider above");
};

const DockContext = createContext<DockContextValue>({
  homeRef: createRef(),
  insert: outsideProvider,
  land: outsideProvider,
  restartSearch: outsideProvider,
  searchRef: createRef(),
  takeOff: outsideProvider,
  trip: null,
});

export const useDock = () => useContext(DockContext);

export const prefersReducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

interface Place {
  pathname: string;
  search: unknown;
}

const gameAt = ({ pathname, search }: Place) =>
  pathname === "/" ? gameSearchSchema.parse(search).game : undefined;

const ejectedFrom = (place: Place | undefined) => {
  const slug = place && gameAt(place);

  return prefersReducedMotion()
    ? undefined
    : featuredGames.find((item) => item.slug === slug)?.slug;
};

/**
 * What the pages and the dock share: the input of the search the dock is showing,
 * which `restartSearch` empties and puts the cursor in, and the cartridge
 * travelling between the shelf and the dock. The dock's face follows from the
 * page's address and that trip (`useDockFace`), so it is not kept here.
 *
 * Picking a cartridge inserts it: the dock flies it in, then opens the game. Going
 * from a game to the shelf ejects it: the dock lifts it out as soon as the player
 * sets off, and flies it home once the shelf is up, scrolled to where it was picked
 * from. The dock calls `takeOff` as it clears the slot and `land` when it is home,
 * and the shelf marks that home with `homeRef`.
 *
 * Either can turn into the other part way. An insertion's match stays until the
 * game's page has loaded, so setting off for anywhere else is caught as it starts.
 */
export const DockProvider = ({ children }: { children: React.ReactNode }) => {
  const router = useRouter();
  const onShelf = useMatch({ from: "/_site/discover", shouldThrow: false }) !== undefined;
  const [trip, dispatch] = useReducer(tripReducer, null);
  const homeRef = useRef<HTMLAnchorElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const shelfScroll = useRef(0);

  if (trip?.kind === "insertion" && !onShelf) {
    dispatch({ type: "shelf-gone" });
  }

  useEffect(() => {
    const stopRedirecting = router.subscribe("onBeforeNavigate", ({ fromLocation, toLocation }) => {
      dispatch(
        toLocation.pathname === "/discover"
          ? { ejects: ejectedFrom(fromLocation), type: "left-for-shelf" }
          : { game: gameAt(toLocation), type: "left-for-page" },
      );
    });

    const stopArriving = router.subscribe("onRendered", ({ toLocation }) => {
      if (toLocation.pathname !== "/discover") {
        return;
      }

      const home = homeRef.current;

      if (home !== null) {
        window.scrollTo({ behavior: "instant", top: shelfScroll.current });
        home.scrollIntoView({ behavior: "instant", block: "nearest" });
      }

      dispatch({ hasHome: home !== null, type: "shelf-shown" });
    });

    return () => {
      stopRedirecting();
      stopArriving();
    };
  }, [router]);

  const insert = useCallback((cartridge: Omit<Insertion, "kind">) => {
    shelfScroll.current = window.scrollY;
    dispatch({ cartridge, type: "picked" });
  }, []);

  const takeOff = useCallback(() => {
    dispatch({ type: "cleared-slot" });
  }, []);

  const land = useCallback(() => {
    dispatch({ type: "landed" });
  }, []);

  const restartSearch = useCallback(() => {
    if (searchRef.current) {
      searchRef.current.value = "";
      searchRef.current.focus();
    }
  }, []);

  const value = useMemo(
    () => ({ homeRef, insert, land, restartSearch, searchRef, takeOff, trip }),
    [insert, land, restartSearch, takeOff, trip],
  );

  return <DockContext value={value}>{children}</DockContext>;
};

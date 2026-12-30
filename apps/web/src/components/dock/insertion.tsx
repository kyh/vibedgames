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

import { gameSearchSchema } from "#/components/game/data.ts";

/** The clip as its label was showing it, which is part way in if the pointer had only just arrived. */
export interface ClipOnLabel {
  frame: HTMLCanvasElement;
  shown: { filter: string; opacity: number; scale: number };
}

/** A cartridge on its way from the shelf into the dock. */
export interface Insertion {
  slug: string;
  /** Where it was picked up, in the viewport. */
  from: DOMRect;
  /** How far round it was, as a `transform`. */
  turned: string;
  clip: ClipOnLabel | null;
  /** The player set off for another page first: it is dropped, but the shelf stays cleared until that page is up. */
  dropped?: boolean;
}

interface InsertionContextValue {
  insertion: Insertion | null;
  insert: (insertion: Insertion) => void;
  searchRef: React.RefObject<HTMLInputElement | null>;
}

const InsertionContext = createContext<InsertionContextValue>({
  insert: () => {
    throw new Error("No InsertionProvider above");
  },
  insertion: null,
  searchRef: createRef(),
});

export const useInsertion = () => useContext(InsertionContext);

/**
 * Holds the cartridge between the shelf, which hands it over, and the dock,
 * which flies it in and then opens the game. Leaving the shelf ends it, and so
 * does asking for the shelf again. Its match stays until the next page has
 * loaded, so setting off for anywhere else is caught as it starts.
 */
export const InsertionProvider = ({ children }: { children: React.ReactNode }) => {
  const router = useRouter();
  const onShelf = useMatch({ from: "/_site/discover", shouldThrow: false }) !== undefined;
  const [insertion, setInsertion] = useState<Insertion | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  if (insertion !== null && !onShelf) {
    setInsertion(null);
  }

  useEffect(
    () =>
      router.subscribe("onBeforeNavigate", ({ toLocation }) => {
        const { game } = gameSearchSchema.parse(toLocation.search);

        setInsertion((current) => {
          if (current === null || toLocation.pathname === "/discover") {
            return null;
          }

          const opens = toLocation.pathname === "/" && game === current.slug;

          return opens ? current : { ...current, dropped: true };
        });
      }),
    [router],
  );

  const insert = useCallback((next: Insertion) => {
    setInsertion((current) => current ?? next);
  }, []);

  const value = useMemo(() => ({ insert, insertion, searchRef }), [insert, insertion]);

  return <InsertionContext value={value}>{children}</InsertionContext>;
};

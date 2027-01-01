import { useSearch } from "@tanstack/react-router";

import { needsSlot } from "#/components/dock/cartridge-trip.ts";
import { useDock } from "#/components/dock/dock-provider.tsx";
import { LibraryFace } from "#/components/dock/library-face.tsx";
import { SearchFace } from "#/components/dock/search-face.tsx";
import { UrlFace } from "#/components/dock/url-face.tsx";
import { useManagesLibrary } from "#/components/references/use-manages-library.ts";
import { useOpenReference } from "#/components/references/use-open-reference.ts";

const ONE_LINE = "h-11 w-[calc(100cqw-2rem)] md:h-9 md:w-100";

/** Every shape the dock takes. */
export const FACES = {
  library: { bounce: 0.4, radius: 22, size: ONE_LINE },
  search: { bounce: 0.4, radius: 18, size: "h-23 w-[min(32rem,calc(100cqw-2rem))]" },
  slot: { bounce: 0.35, radius: 22, size: "h-11 w-56 md:h-9" },
  url: { bounce: 0.4, radius: 22, size: ONE_LINE },
};

export type Face = keyof typeof FACES;

interface DockFace {
  away?: boolean;
  content: React.ReactNode;
  face: Face;
}

/**
 * What the dock is right now: the slot while a cartridge travels, and otherwise
 * whatever suits the page, or null on a page that has no use for it. A page that
 * wants the dock gets a face here; the dock does the morphing. An `away` face is
 * out of sight for now.
 */
export const useDockFace = () => {
  const { trip } = useDock();
  const play = useSearch({ from: "/_site/", shouldThrow: false });
  const shelf = useSearch({ from: "/_site/discover", shouldThrow: false });
  const library = useSearch({ from: "/_site/references", shouldThrow: false });
  const managing = useManagesLibrary(library?.manage);
  const reading = useOpenReference() !== undefined;

  if (needsSlot(trip)) {
    return { content: null, face: "slot" } satisfies DockFace;
  }

  if (trip !== null || shelf !== undefined) {
    return {
      content: <SearchFace query={shelf?.q ?? ""} category={shelf?.category} />,
      face: "search",
    } satisfies DockFace;
  }

  if (play !== undefined) {
    return { content: <UrlFace slug={play.game} />, face: "url" } satisfies DockFace;
  }

  if (library !== undefined && !managing) {
    return {
      away: reading,
      content: <LibraryFace query={library.q ?? ""} />,
      face: "library",
    } satisfies DockFace;
  }

  return null;
};

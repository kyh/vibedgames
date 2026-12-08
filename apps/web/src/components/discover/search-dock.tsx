import { cn } from "cn";
import { SearchIcon, XIcon } from "lucide-react";

import { Button } from "@repo/ui/components/button";

import type { GameCategory } from "#/components/game/data.ts";
import { CATEGORY_LABELS, GAME_CATEGORIES } from "#/components/game/data.ts";

interface SearchDockProps {
  inputRef: React.RefObject<HTMLInputElement | null>;
  query: string;
  category: GameCategory | undefined;
  resultCount: number;
  onQueryChange: (query: string) => void;
  onCategoryChange: (category: GameCategory | undefined) => void;
  onClearQuery: () => void;
}

/**
 * The gallery's search, docked bottom-centre. The input is uncontrolled: the
 * query lives in the URL, which the router updates in a transition, and a
 * controlled input would drop keystrokes typed faster than that lands.
 */
export const SearchDock = ({
  inputRef,
  query,
  category,
  resultCount,
  onQueryChange,
  onCategoryChange,
  onClearQuery,
}: SearchDockProps) => (
  <search className="bg-background/70 fixed inset-x-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-10 mx-auto max-w-lg rounded-2xl shadow-[0_8px_32px_rgb(0_0_0/0.5)] ring-1 ring-white/10 backdrop-blur-xl">
    <div className="flex h-12 items-center gap-3 rounded-2xl bg-white/10 pr-2 pl-4 ring-1 ring-transparent transition-shadow focus-within:ring-white/30">
      <SearchIcon className="text-muted-foreground size-4 shrink-0" />
      <input
        ref={inputRef}
        type="search"
        aria-label="Search games"
        placeholder="Search games"
        defaultValue={query}
        maxLength={100}
        autoComplete="off"
        enterKeyHint="search"
        onChange={(event) => {
          onQueryChange(event.target.value);
        }}
        className="placeholder:text-muted-foreground h-full min-w-0 flex-1 bg-transparent text-base outline-none md:text-sm [&::-webkit-search-cancel-button]:hidden"
      />
      {query !== "" && (
        <Button variant="ghost" size="icon-sm" aria-label="Clear search" onClick={onClearQuery}>
          <XIcon />
        </Button>
      )}
    </div>
    <fieldset
      aria-label="Category"
      className="no-scrollbar flex min-w-0 overflow-x-auto p-1.5 sm:gap-1"
    >
      {[undefined, ...GAME_CATEGORIES].map((option) => (
        <button
          type="button"
          key={option ?? "all"}
          aria-pressed={category === option}
          onClick={() => {
            onCategoryChange(option);
          }}
          className={cn(
            "text-muted-foreground hover:text-foreground h-8 shrink-0 rounded-full px-2 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-white/30 focus-visible:ring-inset sm:px-3",
            category === option && "text-foreground bg-white/15",
          )}
        >
          {option === undefined ? "All" : CATEGORY_LABELS[option]}
        </button>
      ))}
    </fieldset>
    <output className="sr-only">
      {resultCount} {resultCount === 1 ? "game" : "games"}
    </output>
  </search>
);

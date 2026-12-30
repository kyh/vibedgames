import { cn } from "cn";
import { SearchIcon, XIcon } from "lucide-react";
import { motion } from "motion/react";
import { useEffect } from "react";

import { Button } from "@repo/ui/components/button";

import type { GameCategory } from "#/components/game/data.ts";
import { CATEGORY_LABELS, GAME_CATEGORIES } from "#/components/game/data.ts";

interface SearchFaceProps {
  inputRef: React.RefObject<HTMLInputElement | null>;
  query: string;
  category: GameCategory | undefined;
  resultCount: number;
  onQueryChange: (query: string) => void;
  onCategoryChange: (category: GameCategory | undefined) => void;
  onClearQuery: () => void;
}

/**
 * The dock over the shelf. The input is uncontrolled: the query lives in the
 * URL, which the router updates in a transition, and a controlled input would
 * drop keystrokes typed faster than that lands. A query set from elsewhere is
 * copied in, except while someone is typing.
 */
export const SearchFace = ({
  inputRef,
  query,
  category,
  resultCount,
  onQueryChange,
  onCategoryChange,
  onClearQuery,
}: SearchFaceProps) => {
  useEffect(() => {
    if (inputRef.current && inputRef.current !== document.activeElement) {
      inputRef.current.value = query;
    }
  }, [inputRef, query]);

  return (
    <search className="block">
      <div className="flex h-12 items-center gap-3 rounded-t-2xl bg-white/10 pr-2 pl-4 ring-1 ring-transparent transition-shadow ring-inset focus-within:ring-white/30">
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
      <motion.fieldset
        layoutScroll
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
              "text-muted-foreground hover:text-foreground relative h-8 shrink-0 rounded-full px-2 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-white/30 focus-visible:ring-inset sm:px-3",
              category === option && "text-foreground",
            )}
          >
            {category === option && (
              <motion.span
                layoutId="category-highlight"
                transition={{ duration: 0.3, ease: [0.32, 0.72, 0, 1] }}
                style={{ borderRadius: 9999 }}
                className="nav-highlight absolute inset-0"
              />
            )}
            <span className="relative">
              {option === undefined ? "All" : CATEGORY_LABELS[option]}
            </span>
          </button>
        ))}
      </motion.fieldset>
      <output className="sr-only">
        {resultCount} {resultCount === 1 ? "game" : "games"}
      </output>
    </search>
  );
};

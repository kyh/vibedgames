import { useNavigate } from "@tanstack/react-router";
import { cn } from "cn";
import { SearchIcon, XIcon } from "lucide-react";
import { motion, useIsPresent } from "motion/react";

import { Button } from "@repo/ui/components/button";

import { useSearchInput } from "#/components/dock/use-search-input.ts";
import type { GameCategory } from "#/components/game/data.ts";
import { CATEGORY_LABELS, filterGames, GAME_CATEGORIES } from "#/components/game/data.ts";

interface SearchFaceProps {
  query: string;
  category: GameCategory | undefined;
}

const bringIntoView = (chosen: HTMLButtonElement | null) => {
  chosen?.scrollIntoView({ block: "nearest", inline: "nearest" });
};

/**
 * The dock over the shelf: its search, and the categories. The magnifier's left edge
 * is on the line where "All" starts: the padding around the pills, a pill's own, less
 * the twelfth of its size the icon leaves empty.
 */
export const SearchFace = ({ query, category }: SearchFaceProps) => {
  const navigate = useNavigate();
  const present = useIsPresent();
  const resultCount = filterGames({ category, query }).length;

  const filter = (change: { category?: GameCategory; q?: string }) => {
    void navigate({
      replace: true,
      search: (prev) => ({ ...prev, ...change }),
      to: "/discover",
    });
  };

  const { clear, inputProps } = useSearchInput({
    onSearch: (q) => {
      filter({ q });
    },
    query,
  });

  return (
    <search className="block">
      <div
        className={cn(
          "flex h-12 items-center gap-3 rounded-t-2xl pr-2 pl-[calc(--spacing(3.5)-1rem/12)] sm:pl-[calc(--spacing(4.5)-1rem/12)] ring-1 ring-transparent transition-[background-color,box-shadow] duration-100 ring-inset focus-within:ring-white/30",
          present && "bg-white/10",
        )}
      >
        <SearchIcon className="text-muted-foreground size-4 shrink-0" />
        <input
          {...inputProps}
          aria-label="Search games"
          placeholder="Search games"
          className="placeholder:text-muted-foreground h-full min-w-0 flex-1 bg-transparent text-base outline-none md:text-sm [&::-webkit-search-cancel-button]:hidden"
        />
        {query !== "" && (
          <Button variant="ghost" size="icon-sm" aria-label="Clear search" onClick={clear}>
            <XIcon />
          </Button>
        )}
      </div>
      <motion.fieldset
        layoutScroll
        aria-label="Category"
        className="no-scrollbar max-sm:scroll-fade-e flex min-w-0 overflow-x-auto p-1.5 sm:gap-1"
      >
        {[undefined, ...GAME_CATEGORIES].map((option) => (
          <button
            type="button"
            key={option ?? "all"}
            ref={category === option ? bringIntoView : undefined}
            aria-pressed={category === option}
            onClick={() => {
              filter({ category: option });
            }}
            className={cn(
              "text-muted-foreground hover:text-foreground relative h-8 shrink-0 scroll-mx-8 rounded-full px-2 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-white/30 focus-visible:ring-inset sm:px-3",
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

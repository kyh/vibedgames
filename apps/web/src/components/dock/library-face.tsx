import { useNavigate } from "@tanstack/react-router";
import { SearchIcon, XIcon } from "lucide-react";

import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@repo/ui/components/input-group";
import { Spinner } from "@repo/ui/components/spinner";
import { useDelayedFlag } from "@repo/ui/hooks/use-delayed-flag";

import { useSearchInput } from "#/components/dock/use-search-input.ts";
import { useLibrary } from "#/components/references/use-library.ts";

const LABEL = "Search references";

/** The dock over the library: its search, in the shape of a game's address bar. */
export const LibraryFace = ({ query }: { query: string }) => {
  const navigate = useNavigate();
  const { isError, isSearching, references } = useLibrary(query);
  const slow = useDelayedFlag(isSearching, 400);
  const found = references?.length ?? 0;

  const { clear, inputProps } = useSearchInput({
    onSearch: (q) => {
      void navigate({ replace: true, search: (prev) => ({ ...prev, q }), to: "/references" });
    },
    query,
  });

  return (
    <search className="block rounded-full ring-1 ring-transparent transition-shadow duration-100 ring-inset focus-within:ring-white/30">
      <InputGroup variant="bare" className="h-11 md:h-9">
        <InputGroupAddon className="mr-1.5">{slow ? <Spinner /> : <SearchIcon />}</InputGroupAddon>
        <InputGroupInput
          {...inputProps}
          aria-label={LABEL}
          placeholder={LABEL}
          className="h-full min-w-0 [&::-webkit-search-cancel-button]:hidden"
        />
        {query !== "" && (
          <InputGroupAddon align="inline-end" flush>
            <InputGroupButton
              size="icon-xs"
              variant="ghost"
              aria-label="Clear search"
              className="size-9 md:size-7"
              onClick={clear}
            >
              <XIcon />
            </InputGroupButton>
          </InputGroupAddon>
        )}
      </InputGroup>
      <output className="sr-only">
        {query.trim() !== "" &&
          !isSearching &&
          !isError &&
          `${found} ${found === 1 ? "reference" : "references"} found`}
      </output>
    </search>
  );
};

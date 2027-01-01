import { useIsPresent } from "motion/react";
import { useEffect, useLayoutEffect, useRef } from "react";

import { useDock } from "#/components/dock/dock-provider.tsx";

interface SearchInput {
  onSearch: (query: string | undefined) => void;
  query: string;
}

/**
 * The search of a dock's face, whose query lives in the URL. The input is
 * uncontrolled: the router updates the URL in a transition, and a controlled
 * input would drop keystrokes typed faster than that lands. A query set from
 * elsewhere is copied in, except while someone is typing.
 */
export const useSearchInput = ({ onSearch, query }: SearchInput) => {
  const { restartSearch, searchRef } = useDock();
  const present = useIsPresent();
  const inputRef = useRef<HTMLInputElement>(null);

  useLayoutEffect(() => {
    if (present) {
      searchRef.current = inputRef.current;
    }
  }, [present, searchRef]);

  useEffect(() => {
    if (inputRef.current && inputRef.current !== document.activeElement) {
      inputRef.current.value = query;
    }
  }, [query]);

  return {
    clear: () => {
      onSearch(undefined);
      restartSearch();
    },
    inputProps: {
      autoComplete: "off",
      defaultValue: query,
      enterKeyHint: "search",
      maxLength: 100,
      onChange: ({ target: { value } }: React.ChangeEvent<HTMLInputElement>) => {
        onSearch(value === "" ? undefined : value);
      },
      ref: inputRef,
      type: "search",
    } as const,
  };
};

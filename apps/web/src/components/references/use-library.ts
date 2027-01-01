import { useEffect, useState } from "react";
import { REFERENCE_KINDS } from "@repo/contract/references/references-schema";
import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { useORPC } from "#/lib/orpc.tsx";

const MAX_LISTED = 50;

const TYPING_PAUSE_MS = 200;

const useSettled = (value: string) => {
  const [settled, setSettled] = useState(value);

  if (value === "" && settled !== "") {
    setSettled("");
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      setSettled(value);
    }, TYPING_PAUSE_MS);

    return () => {
      clearTimeout(timer);
    };
  }, [value]);

  return settled;
};

/**
 * The references that match a search, best first, or the newest of every kind
 * without one. It waits for a pause in the typing, and keeps what was found
 * before until the next answer is in. There are none at all while the first load.
 */
export const useLibrary = (search: string) => {
  const orpc = useORPC();
  const typed = search.trim();
  const query = useSettled(typed);

  const { data, isError, isPlaceholderData } = useQuery({
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const kinds = query === "" ? REFERENCE_KINDS : [undefined];

      const answers = await Promise.all(
        kinds.map(
          async (kind) => await orpc.references.search.call({ kind, limit: MAX_LISTED, query }),
        ),
      );

      return answers.flatMap(({ references }) => references);
    },
    queryKey: [...orpc.references.search.key(), "library", query],
  });

  return {
    isError,
    isSearching: query !== typed || isPlaceholderData,
    references: isError ? [] : data,
  };
};

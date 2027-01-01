import { usePathname } from "#/lib/use-game-param.ts";

/** The id of the reference in the address, which is there before the reference has loaded. */
export const useOpenReference = () => {
  const [, page, id] = usePathname().split("/");

  return page === "references" && id !== "" ? id : undefined;
};

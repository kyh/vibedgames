import { cn } from "cn";

import type { UseQueryResult } from "@tanstack/react-query";

import { Button } from "@repo/ui/components/button";
import { Skeleton } from "@repo/ui/components/skeleton";

import { CARD } from "#/components/site/prose.tsx";
import { SkeletonReveal } from "#/components/ui/skeleton-reveal.tsx";

const ROWS = cn(CARD, "divide-y divide-white/6 overflow-hidden");

const ListSkeleton = () => (
  <ul className={ROWS}>
    {Array.from({ length: 3 }, (_, i) => (
      <li key={i} className="flex h-16 items-center justify-between gap-4 px-5">
        <div className="space-y-2">
          <Skeleton className="h-3.5 w-36" />
          <Skeleton className="h-3 w-52 max-w-full" />
        </div>
        <Skeleton className="h-3.5 w-14" />
      </li>
    ))}
  </ul>
);

const Message = ({ action, children }: { action?: React.ReactNode; children: React.ReactNode }) => (
  <div
    className={cn(
      CARD,
      "text-muted-foreground flex min-h-16 items-center justify-between gap-4 px-5 py-3 text-sm",
    )}
  >
    <p>{children}</p>
    {action}
  </div>
);

interface AccountListProps<Item> {
  /** Draws one item as a list item, such as an `AccountRow`. */
  children: (item: Item) => React.ReactElement | false;
  /** Said when there is nothing in the list. */
  empty: string;
  /** What did not load, as in "Couldn’t load your keys." */
  failed: string;
  items: readonly Item[] | undefined;
  query: Pick<UseQueryResult, "isError" | "isFetching" | "refetch">;
}

/** A card of rows for what a query found, and what stands there while it loads, finds nothing or fails. */
export const AccountList = <Item,>({
  children,
  empty,
  failed,
  items,
  query,
}: AccountListProps<Item>) => (
  <SkeletonReveal ready={items !== undefined || query.isError} skeleton={<ListSkeleton />}>
    {items === undefined && (
      <Message
        action={
          <Button
            type="button"
            variant="secondary"
            size="sm"
            loading={query.isFetching}
            onClick={() => {
              void query.refetch();
            }}
          >
            Try again
          </Button>
        }
      >
        {failed}
      </Message>
    )}
    {items?.length === 0 && <Message>{empty}</Message>}
    {items !== undefined && items.length > 0 && (
      <ul className={ROWS}>{items.map((item) => children(item))}</ul>
    )}
  </SkeletonReveal>
);

/** A row of an `AccountList`: a name with its badges, a line about it, and what can be done to it at the end. */
export const AccountRow = ({
  badges,
  children,
  details,
  name,
}: {
  badges?: React.ReactNode;
  /** The end of the row: an amount, a button or a menu. */
  children?: React.ReactNode;
  details: React.ReactNode;
  name: React.ReactNode;
}) => (
  <li className="flex min-h-16 items-center gap-4 py-3 pr-3 pl-5 text-sm">
    <div className="min-w-0 flex-1">
      <div className="flex items-center gap-2">
        <span className="truncate font-medium select-text">{name}</span>
        {badges}
      </div>
      <div className="text-muted-foreground mt-0.5 text-xs/4.5">{details}</div>
    </div>
    {children !== undefined && (
      <div className="flex shrink-0 items-center gap-1 tabular-nums">{children}</div>
    )}
  </li>
);

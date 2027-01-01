import { cn } from "cn";

import type { UseQueryResult } from "@tanstack/react-query";

import { Button } from "@repo/ui/components/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@repo/ui/components/empty";
import { Skeleton } from "@repo/ui/components/skeleton";

import { SkeletonReveal } from "#/components/ui/skeleton-reveal.tsx";

const ROW = "col-span-full grid grid-cols-subgrid items-center";

interface CellProps {
  children?: React.ReactNode;
  /** Left out on a phone, where the row's name says it instead. */
  wide?: boolean;
}

/** One value of an `AccountRow`, under its column's heading. */
export const AccountCell = ({ children, wide = false }: CellProps) => (
  <div
    className={cn(
      "flex items-center justify-end gap-1 pl-6 whitespace-nowrap tabular-nums",
      wide && "text-muted-foreground max-sm:hidden",
    )}
  >
    {children}
  </div>
);

interface Column {
  label: string;
  wide?: boolean;
}

const Frame = ({
  children,
  columns,
}: {
  children: React.ReactNode;
  columns: readonly Column[];
}) => {
  const [first, ...rest] = columns;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_repeat(4,auto)] text-sm">
      <div className={cn(ROW, "text-muted-foreground mb-1 border-b border-white/10 pb-2 text-xs")}>
        <span>{first?.label}</span>
        {rest.map(({ label, wide }) => (
          <AccountCell key={label} wide={wide}>
            {label}
          </AccountCell>
        ))}
      </div>
      <ul className={ROW}>{children}</ul>
    </div>
  );
};

const SkeletonRows = () =>
  Array.from({ length: 3 }, (_, i) => (
    <li key={i} className="col-span-full flex h-15 items-center justify-between">
      <div className="space-y-2">
        <Skeleton className="h-3.5 w-36" />
        <Skeleton className="h-3 w-24" />
      </div>
      <Skeleton className="h-3.5 w-14" />
    </li>
  ));

interface AccountTableProps<Item> {
  /** Draws one item, as an `AccountRow`. */
  children: (item: Item) => React.ReactElement;
  /** The first is over each row's name, the others over its cells. At most five. */
  columns: readonly Column[];
  /** Said when there is nothing in the table. */
  empty: string;
  /** What did not load, as in "Couldn’t load your keys". */
  failed: string;
  items: readonly Item[] | undefined;
  query: Pick<UseQueryResult, "isError" | "isFetching" | "refetch">;
}

/** What a query found as rows under headings, and what stands there while it loads, finds nothing or fails. */
export const AccountTable = <Item,>({
  children,
  columns,
  empty,
  failed,
  items,
  query,
}: AccountTableProps<Item>) => (
  <SkeletonReveal
    ready={items !== undefined || query.isError}
    skeleton={
      <Frame columns={columns}>
        <SkeletonRows />
      </Frame>
    }
  >
    {items === undefined && (
      <Empty className="min-h-64">
        <EmptyHeader>
          <EmptyTitle>{failed}</EmptyTitle>
          <EmptyDescription>Check your connection, then try again.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button
            variant="secondary"
            loading={query.isFetching}
            onClick={() => {
              void query.refetch();
            }}
          >
            Try again
          </Button>
        </EmptyContent>
      </Empty>
    )}
    {items?.length === 0 && (
      <Empty className="min-h-64">
        <EmptyDescription>{empty}</EmptyDescription>
      </Empty>
    )}
    {items !== undefined && items.length > 0 && (
      <Frame columns={columns}>{items.map((item) => children(item))}</Frame>
    )}
  </SkeletonReveal>
);

/** A row of an `AccountTable`: a name with a line about it, then an `AccountCell` for every other column. */
export const AccountRow = ({
  badges,
  children,
  details,
  lead,
  name,
  opens = false,
}: {
  badges?: React.ReactNode;
  children?: React.ReactNode;
  details?: React.ReactNode;
  /** A picture before the name. */
  lead?: React.ReactNode;
  name: React.ReactNode;
  /** The name is a link that covers the row. */
  opens?: boolean;
}) => (
  <li
    className={cn(
      ROW,
      "relative -mx-3 min-h-15 rounded-xl px-3 py-2.5",
      opens &&
        "transition-[background-color,backdrop-filter] duration-150 hover:bg-white/10 hover:shadow-row hover:backdrop-blur-sm has-[a:focus-visible]:bg-white/10 has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-white",
    )}
  >
    <div className="flex min-w-0 items-center gap-4">
      {lead}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate font-medium select-text">{name}</span>
          {badges}
        </div>
        {details !== undefined && (
          <div className="text-muted-foreground mt-0.5 text-xs/4.5">{details}</div>
        )}
      </div>
    </div>
    {children}
  </li>
);

import { Button } from "@repo/ui/components/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@repo/ui/components/empty";
import type { UseQueryResult } from "@tanstack/react-query";

interface LoadFailedProps {
  className?: string;
  query: Pick<UseQueryResult, "isFetching" | "refetch">;
  /** What did not load, as in "Couldn’t load your keys". */
  title: string;
}

/** What stands where a query's answer would, with a way to ask again. */
export const LoadFailed = ({ className, query, title }: LoadFailedProps) => (
  <Empty className={className}>
    <EmptyHeader>
      <EmptyTitle>{title}</EmptyTitle>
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
);

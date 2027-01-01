import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";

import { Button } from "@repo/ui/components/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@repo/ui/components/empty";
import { Skeleton } from "@repo/ui/components/skeleton";

import { ReferenceEditor } from "#/components/admin/reference-editor.tsx";
import { useORPC } from "#/lib/orpc.tsx";

const ReferencePage = () => {
  const { id } = Route.useParams();
  const orpc = useORPC();
  const list = useQuery(orpc.references.list.queryOptions());
  const listed = list.data?.references.find((reference) => reference.id === id);

  if (listed) {
    return <ReferenceEditor key={id} listed={listed} />;
  }

  if (list.isPending) {
    return (
      <div className="space-y-8">
        <Skeleton className="h-9 w-56" />
        <Skeleton className="aspect-video w-full" />
      </div>
    );
  }

  return (
    <Empty className="min-h-64">
      <EmptyHeader>
        <EmptyTitle>{list.isError ? "Couldn’t load it" : "No such reference"}</EmptyTitle>
        <EmptyDescription>
          {list.isError ? "Check your connection, then try again." : "It may have been deleted."}
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button variant="secondary" nativeButton={false} render={<Link to="/admin/references" />}>
          All references
        </Button>
      </EmptyContent>
    </Empty>
  );
};

export const Route = createFileRoute("/_account/admin/references/$id")({
  component: ReferencePage,
  head: () => ({ meta: [{ title: "Reference — Vibedgames" }] }),
});

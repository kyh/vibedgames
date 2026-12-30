import { lazy, Suspense } from "react";
import { REFERENCE_TYPES } from "@repo/contract/references/references-schema";
import { Button } from "@repo/ui/components/button";
import { useQueries } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod";

import { ReferenceCard } from "#/components/references/reference-card.tsx";
import { SiteLinks, Text } from "#/components/site/prose.tsx";
import { referencesDoc } from "#/content/references.ts";
import { docHandler, docHead, varyHeaders } from "#/lib/doc-route.ts";
import { ENGINE_NAMES } from "#/lib/engine-names.ts";
import { signInHref } from "#/lib/leave-for.ts";
import { useORPC } from "#/lib/orpc.tsx";
import { useAccount } from "#/lib/use-account.ts";

const ManageReferences = lazy(async () => {
  const module = await import("#/components/admin/manage-references.tsx");

  return { default: module.ManageReferences };
});

const MAX_LISTED = 50;

const FILTERS = [
  { label: "All", type: undefined },
  { label: "Effects", type: "effect" },
  { label: "Clips", type: "clip" },
] as const;

const Library = ({ type }: { type: (typeof REFERENCE_TYPES)[number] | undefined }) => {
  const orpc = useORPC();

  const found = useQueries({
    combine: (results) => ({
      isError: results.some(({ isError }) => isError),
      isPending: results.some(({ isPending }) => isPending),
      references: results.flatMap(({ data }) => data?.references ?? []),
    }),
    queries: (type === undefined ? REFERENCE_TYPES : [type]).map((wanted) =>
      orpc.references.search.queryOptions({ input: { limit: MAX_LISTED, type: wanted } }),
    ),
  });

  return (
    <>
      {found.references.length > 0 && (
        <ul className="grid grid-cols-1 gap-x-4 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {found.references.map(({ engine, game, id, title, video_url: videoUrl }) => (
            <ReferenceCard
              key={id}
              id={id}
              source={engine === null ? (game ?? "") : ENGINE_NAMES[engine]}
              title={title}
              videoUrl={videoUrl}
            />
          ))}
        </ul>
      )}
      {!found.isPending && found.references.length === 0 && (
        <p className="text-muted-foreground text-sm">
          {found.isError ? "Couldn’t load the references. Try reloading." : "Nothing here yet."}
        </p>
      )}
    </>
  );
};

const ReferencesPage = () => {
  const { manage, type } = Route.useSearch();
  const account = useAccount();
  const isAdmin = account.status === "signed-in" && account.user.isAdmin;
  const managing = isAdmin && manage === true;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-6xl flex-col gap-8 px-6 pt-28 pb-16 md:px-rail-text">
      <header className="max-w-2xl space-y-4">
        <h1 className="text-3xl font-medium leading-[0.9] -tracking-[0.03em] sm:text-5xl">
          {referencesDoc.title}
        </h1>
        <p className="text-muted-foreground text-sm leading-relaxed">
          <Text text={referencesDoc.description} />
        </p>
      </header>
      <nav aria-label="Filter references" className="flex gap-1">
        {FILTERS.map((filter) => (
          <Button
            key={filter.label}
            size="sm"
            variant={!managing && filter.type === type ? "secondary" : "quiet"}
            nativeButton={false}
            aria-current={!managing && filter.type === type ? "page" : undefined}
            render={<Link to="/references" search={{ type: filter.type }} replace />}
          >
            {filter.label}
          </Button>
        ))}
        {isAdmin && (
          <Button
            size="sm"
            variant={managing ? "secondary" : "quiet"}
            nativeButton={false}
            aria-current={managing ? "page" : undefined}
            render={<Link to="/references" search={{ manage: true }} replace />}
          >
            Manage
          </Button>
        )}
      </nav>
      {manage === true && account.status === "signed-out" && (
        <p className="text-muted-foreground text-sm">
          <a
            href={signInHref("/references?manage=true")}
            className="text-foreground underline underline-offset-4"
          >
            Sign in
          </a>{" "}
          as an admin to manage the library.
        </p>
      )}
      {managing ? (
        <Suspense>
          <ManageReferences />
        </Suspense>
      ) : (
        <Library type={type} />
      )}
      <footer className="text-muted-foreground mt-auto flex flex-wrap gap-x-4 gap-y-2 border-t border-dashed pt-6 font-mono text-xs">
        <SiteLinks current={referencesDoc.path} />
      </footer>
    </main>
  );
};

export const Route = createFileRoute("/_site/references/")({
  component: ReferencesPage,
  head: () => docHead(referencesDoc),
  headers: varyHeaders(),
  server: { handlers: { GET: docHandler(referencesDoc) } },
  validateSearch: z.object({
    manage: z.literal(true).optional().catch(undefined),
    type: z.enum(REFERENCE_TYPES).optional().catch(undefined),
  }),
});

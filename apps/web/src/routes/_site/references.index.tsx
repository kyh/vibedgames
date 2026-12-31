import { lazy, Suspense } from "react";
import type { ListedReference } from "@repo/contract/references/references-schema";
import { REFERENCE_KINDS } from "@repo/contract/references/references-schema";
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
  { kind: undefined, label: "All" },
  { kind: "effect", label: "Effects" },
  { kind: "model", label: "Models" },
  { kind: "clip", label: "Clips" },
] as const;

const sourceOf = ({ engine, game, kind }: Pick<ListedReference, "engine" | "game" | "kind">) => {
  if (kind === "model") {
    return "3D model";
  }

  return engine === null ? (game ?? "") : ENGINE_NAMES[engine];
};

const Library = ({ kind }: { kind: (typeof REFERENCE_KINDS)[number] | undefined }) => {
  const orpc = useORPC();

  const found = useQueries({
    combine: (results) => ({
      isError: results.some(({ isError }) => isError),
      isPending: results.some(({ isPending }) => isPending),
      references: results.flatMap(({ data }) => data?.references ?? []),
    }),
    queries: (kind === undefined ? REFERENCE_KINDS : [kind]).map((wanted) =>
      orpc.references.search.queryOptions({ input: { kind: wanted, limit: MAX_LISTED } }),
    ),
  });

  return (
    <>
      {found.references.length > 0 && (
        <ul className="grid grid-cols-1 gap-x-4 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {found.references.map(({ engine, game, id, kind: made, name, video_url: videoUrl }) => (
            <ReferenceCard
              key={id}
              id={id}
              source={sourceOf({ engine, game, kind: made })}
              name={name}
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
  const { kind, manage } = Route.useSearch();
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
            variant={!managing && filter.kind === kind ? "secondary" : "quiet"}
            nativeButton={false}
            aria-current={!managing && filter.kind === kind ? "page" : undefined}
            render={<Link to="/references" search={{ kind: filter.kind }} replace />}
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
        <Library kind={kind} />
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
    kind: z.enum(REFERENCE_KINDS).optional().catch(undefined),
    manage: z.literal(true).optional().catch(undefined),
  }),
});

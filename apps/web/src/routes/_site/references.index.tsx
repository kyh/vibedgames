import { REFERENCE_TYPES } from "@repo/contract/references/references-schema";
import { Button } from "@repo/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod";

import { ReferenceCard } from "#/components/references/reference-card.tsx";
import { SiteLinks, Text } from "#/components/site/prose.tsx";
import { referencesDoc } from "#/content/references.ts";
import { docHandler, docHead, varyHeaders } from "#/lib/doc-route.ts";
import { effectList } from "#/lib/effect-list.ts";
import { ENGINE_NAMES } from "#/lib/engine-names.ts";
import { useORPC } from "#/lib/orpc.tsx";

const MAX_CLIPS = 50;

const FILTERS = [
  { label: "All", type: undefined },
  { label: "Effects", type: "effect" },
  { label: "Clips", type: "clip" },
] as const;

const EFFECT_CARDS = effectList.map(({ engine, id, title, videoPath }) => ({
  id,
  source: ENGINE_NAMES[engine],
  title,
  type: "effect",
  videoUrl: videoPath,
}));

const ReferencesPage = () => {
  const { type } = Route.useSearch();
  const orpc = useORPC();

  const clips = useQuery(
    orpc.references.search.queryOptions({ input: { limit: MAX_CLIPS, type: "clip" } }),
  );

  const clipCards = (clips.data?.references ?? []).map((clip) => ({
    id: clip.id,
    source: clip.game ?? "",
    title: clip.title,
    type: "clip",
    videoUrl: clip.video_url,
  }));

  const cards = [...EFFECT_CARDS, ...clipCards].filter(
    (card) => type === undefined || card.type === type,
  );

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
            variant={filter.type === type ? "secondary" : "quiet"}
            nativeButton={false}
            aria-current={filter.type === type ? "page" : undefined}
            render={<Link to="/references" search={{ type: filter.type }} replace />}
          >
            {filter.label}
          </Button>
        ))}
      </nav>
      {cards.length > 0 && (
        <ul className="grid grid-cols-1 gap-x-4 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map(({ id, source, title, videoUrl }) => (
            <ReferenceCard key={id} id={id} source={source} title={title} videoUrl={videoUrl} />
          ))}
        </ul>
      )}
      {type === "clip" && !clips.isPending && clipCards.length === 0 && (
        <p className="text-muted-foreground text-sm">
          {clips.isError ? "Couldn’t load clips. Try reloading." : "No clips yet."}
        </p>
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
  validateSearch: z.object({ type: z.enum(REFERENCE_TYPES).optional().catch(undefined) }),
});

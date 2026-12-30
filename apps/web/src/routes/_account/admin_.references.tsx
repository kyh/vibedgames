import { Skeleton } from "@repo/ui/components/skeleton";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";

import { ClipEditor } from "#/components/admin/clip-editor.tsx";
import { ClipUpload } from "#/components/admin/clip-upload.tsx";
import { EffectVersions } from "#/components/admin/effect-versions.tsx";
import { SkeletonReveal } from "#/components/ui/skeleton-reveal.tsx";
import { useORPC } from "#/lib/orpc.tsx";
import { requireAdmin } from "#/lib/require-admin.ts";

const ClipsSkeleton = () => (
  <ul className="divide-y divide-white/10 border-t border-white/10">
    {Array.from({ length: 3 }, (_, i) => (
      <li key={i} className="flex h-17 items-center gap-3">
        <Skeleton className="h-4.5 w-12" />
        <Skeleton className="h-4 w-40" />
        <Skeleton className="ml-auto h-3 w-12" />
      </li>
    ))}
  </ul>
);

const ReferencesAdminPage = () => {
  const orpc = useORPC();
  const list = useQuery(orpc.references.list.queryOptions());

  return (
    <section className="space-y-6">
      <h1 className="sr-only">References</h1>
      <ClipUpload />
      <SkeletonReveal ready={list.data !== undefined || list.isError} skeleton={<ClipsSkeleton />}>
        {list.isError && (
          <p className="text-muted-foreground text-sm">
            Couldn&apos;t load the references. Try reloading.
          </p>
        )}
        {list.data && list.data.effects.length > 0 && (
          <EffectVersions effects={list.data.effects} />
        )}
        {list.data?.clips.length === 0 && (
          <p className="text-muted-foreground text-sm">No clips yet.</p>
        )}
        {list.data && list.data.clips.length > 0 && (
          <ul className="divide-y divide-white/10 border-t border-white/10">
            {list.data.clips.map((clip) => (
              <ClipEditor key={clip.id} listed={clip} />
            ))}
          </ul>
        )}
      </SkeletonReveal>
    </section>
  );
};

export const Route = createFileRoute("/_account/admin_/references")({
  beforeLoad: async () => {
    await requireAdmin();
  },
  component: ReferencesAdminPage,
  head: () => ({ meta: [{ title: "References — Vibedgames" }] }),
});

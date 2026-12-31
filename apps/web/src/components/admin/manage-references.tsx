import { Skeleton } from "@repo/ui/components/skeleton";
import { useQuery } from "@tanstack/react-query";

import { ClipEditor } from "#/components/admin/clip-editor.tsx";
import { ClipUpload } from "#/components/admin/clip-upload.tsx";
import { UploadList } from "#/components/admin/upload-list.tsx";
import { SkeletonReveal } from "#/components/ui/skeleton-reveal.tsx";
import { useORPC } from "#/lib/orpc.tsx";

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

/** Where an admin adds references and publishes, edits or deletes them. */
export const ManageReferences = () => {
  const orpc = useORPC();
  const list = useQuery(orpc.references.list.queryOptions());
  const clips = list.data?.references.filter(({ kind }) => kind === "clip") ?? [];
  const effects = list.data?.references.filter(({ kind }) => kind === "effect") ?? [];
  const models = list.data?.references.filter(({ kind }) => kind === "model") ?? [];

  return (
    <section aria-label="Manage references" className="w-full max-w-3xl space-y-6">
      <ClipUpload />
      <SkeletonReveal ready={list.data !== undefined || list.isError} skeleton={<ClipsSkeleton />}>
        {list.isError && (
          <p className="text-muted-foreground text-sm">
            Couldn&apos;t load the references. Try reloading.
          </p>
        )}
        {effects.length > 0 && <UploadList heading="Effects" references={effects} />}
        {models.length > 0 && <UploadList heading="Models" references={models} />}
        {list.data && clips.length === 0 && (
          <p className="text-muted-foreground text-sm">No clips yet.</p>
        )}
        {clips.length > 0 && (
          <ul className="divide-y divide-white/10 border-t border-white/10">
            {clips.map((clip) => (
              <ClipEditor key={clip.id} listed={clip} />
            ))}
          </ul>
        )}
      </SkeletonReveal>
    </section>
  );
};

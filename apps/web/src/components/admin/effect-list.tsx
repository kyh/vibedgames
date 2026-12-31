import type { ManagedReference } from "@repo/contract/references/references-schema";
import { runInOrder } from "@repo/contract/run-in-order";
import { Button } from "@repo/ui/components/button";
import { useMutation } from "@tanstack/react-query";

import { ReferenceRow } from "#/components/admin/reference-row.tsx";
import { ENGINE_NAMES } from "#/lib/engine-names.ts";
import { useORPC } from "#/lib/orpc.tsx";
import { useRefreshReferences } from "#/lib/use-refresh-references.ts";

type Effect = Extract<NonNullable<ManagedReference["reference"]>, { kind: "effect" }>;

const EffectRow = ({ effect, listed }: { effect: Effect; listed: ManagedReference }) => {
  const orpc = useORPC();
  const isPublic = listed.visibility === "public";

  const update = useMutation(
    orpc.references.update.mutationOptions({ onSuccess: useRefreshReferences() }),
  );

  return (
    <ReferenceRow reference={listed} made={ENGINE_NAMES[effect.engine]}>
      <video
        src={effect.video_url}
        aria-label={effect.name}
        controls
        muted
        playsInline
        loop
        preload="metadata"
        className="aspect-video w-full rounded-lg bg-black"
      />
      <img
        src={effect.image_url}
        alt={`Frames of ${effect.name}, labelled in milliseconds`}
        className="w-full rounded-lg"
        loading="lazy"
      />
      <p className="text-muted-foreground text-sm">{effect.description}</p>
      <div className="flex justify-end">
        <Button
          variant={isPublic ? "secondary" : "default"}
          loading={update.isPending}
          onClick={() => {
            update.mutate({ id: listed.id, visibility: isPublic ? "private" : "public" });
          }}
        >
          {isPublic ? "Unpublish" : "Publish"}
        </Button>
      </div>
    </ReferenceRow>
  );
};

/** Every effect, to look at, publish or delete; they come from `vg references add`. */
export const EffectList = ({ effects }: { effects: readonly ManagedReference[] }) => {
  const orpc = useORPC();
  const drafts = effects.filter(({ visibility }) => visibility === "private");

  const publishAll = useMutation({
    mutationFn: async () => {
      await runInOrder(drafts, async ({ id }) => {
        await orpc.references.update.call({ id, visibility: "public" });
      });
    },
    onSettled: useRefreshReferences(),
  });

  return (
    <section className="mb-8 space-y-3">
      <header className="flex min-h-8 items-center justify-between gap-3">
        <h2 className="text-sm font-medium">Effects</h2>
        {drafts.length > 1 && (
          <Button
            size="sm"
            loading={publishAll.isPending}
            onClick={() => {
              publishAll.mutate();
            }}
          >
            Publish all {drafts.length} drafts
          </Button>
        )}
      </header>
      <ul className="divide-y divide-white/10 border-t border-white/10">
        {effects.map(
          (listed) =>
            listed.reference?.kind === "effect" && (
              <EffectRow key={listed.id} effect={listed.reference} listed={listed} />
            ),
        )}
      </ul>
    </section>
  );
};

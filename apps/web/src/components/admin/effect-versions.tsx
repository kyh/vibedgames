import type { ManagedReference } from "@repo/contract/references/references-schema";
import { runInOrder } from "@repo/contract/run-in-order";
import { Button } from "@repo/ui/components/button";
import { toast } from "@repo/ui/components/toast-queue";
import { alertDialog } from "@repo/ui/lib/alert-dialog";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { ReferenceBadge } from "#/components/admin/reference-badge.tsx";
import { ENGINE_NAMES } from "#/lib/engine-names.ts";
import { formatDateCompact } from "#/lib/format.ts";
import { useORPC } from "#/lib/orpc.tsx";

type Effect = Extract<NonNullable<ManagedReference["reference"]>, { kind: "effect" }>;

const Version = ({ effect, version }: { effect: Effect; version: ManagedReference }) => {
  const orpc = useORPC();
  const qc = useQueryClient();
  const { id, visibility } = version;

  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: orpc.references.key() });
  };

  const publish = useMutation(
    orpc.references.update.mutationOptions({
      onError: (error) => {
        toast.error(error.message);
      },
      onSuccess: refresh,
    }),
  );

  const remove = useMutation(
    orpc.references.delete.mutationOptions({
      onSuccess: async () => {
        toast.success("Version deleted");
        await refresh();
      },
    }),
  );

  return (
    <li className="py-3">
      <details>
        <summary className="flex h-11 cursor-pointer items-center gap-3 text-sm">
          <ReferenceBadge reference={version} />
          <span className="min-w-0 truncate">{effect.name}</span>
          <span className="text-muted-foreground ml-auto shrink-0 text-xs">
            {ENGINE_NAMES[effect.engine]}, {formatDateCompact(version.created_at)}
          </span>
        </summary>
        <div className="space-y-4 pt-3 pb-6">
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
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="destructive"
              onClick={() => {
                alertDialog.open(`Delete this version of ${effect.name}?`, {
                  action: {
                    label: "Delete",
                    onClick: async () => {
                      await remove.mutateAsync({ id });
                    },
                  },
                  description: "This deletes its code and pictures. There is no undo.",
                });
              }}
            >
              Delete
            </Button>
            <Button
              variant={visibility === "public" ? "secondary" : "default"}
              loading={publish.isPending}
              onClick={() => {
                publish.mutate({ id, visibility: visibility === "public" ? "private" : "public" });
              }}
            >
              {visibility === "public" ? "Unpublish" : "Publish"}
            </Button>
          </div>
        </div>
      </details>
    </li>
  );
};

/** Every version of every effect, to look at, publish or delete; new ones come from `vg references add`. */
export const EffectVersions = ({ versions }: { versions: readonly ManagedReference[] }) => {
  const orpc = useORPC();
  const qc = useQueryClient();
  const drafts = versions.filter(({ published_at: publishedAt }) => publishedAt === null);

  const publishAll = useMutation({
    mutationFn: async () => {
      await runInOrder(drafts, async ({ id }) => {
        await orpc.references.update.call({ id, visibility: "public" });
      });
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSettled: async () => {
      await qc.invalidateQueries({ queryKey: orpc.references.key() });
    },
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
        {versions.map(
          (version) =>
            version.reference?.kind === "effect" && (
              <Version key={version.id} effect={version.reference} version={version} />
            ),
        )}
      </ul>
    </section>
  );
};

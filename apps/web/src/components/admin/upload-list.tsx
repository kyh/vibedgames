import type { ManagedReference } from "@repo/contract/references/references-schema";
import { runInOrder } from "@repo/contract/run-in-order";
import { Button } from "@repo/ui/components/button";
import { useMutation } from "@tanstack/react-query";

import { AccountList } from "#/components/account/account-list.tsx";
import { AccountSection } from "#/components/account/account-section.tsx";
import { ReferenceRow } from "#/components/admin/reference-row.tsx";
import { ENGINE_NAMES } from "#/lib/engine-names.ts";
import { useORPC } from "#/lib/orpc.tsx";
import { useRefreshReferences } from "#/lib/use-refresh-references.ts";

type Uploaded = Extract<NonNullable<ManagedReference["reference"]>, { kind: "prefab" | "model" }>;

const UploadRow = ({ listed, uploaded }: { listed: ManagedReference; uploaded: Uploaded }) => {
  const orpc = useORPC();
  const isPublic = listed.visibility === "public";

  const update = useMutation(
    orpc.references.update.mutationOptions({ onSuccess: useRefreshReferences() }),
  );

  return (
    <ReferenceRow
      reference={listed}
      made={uploaded.kind === "prefab" ? ENGINE_NAMES[uploaded.engine] : undefined}
    >
      <video
        src={uploaded.video_url}
        aria-label={uploaded.name}
        controls
        muted
        playsInline
        loop
        preload="metadata"
        className="aspect-video w-full rounded-lg bg-black"
      />
      <img
        src={uploaded.image_url}
        alt={`Frames of ${uploaded.name}, labelled in milliseconds`}
        className="w-full rounded-lg"
        loading="lazy"
      />
      <p className="text-muted-foreground text-sm">{uploaded.description}</p>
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

/** Every prefab, or every model, to look at, publish or delete; they come from `pnpm reference:add`. */
export const UploadList = ({
  description,
  id,
  query,
  references,
  title,
}: {
  description: string;
  id: string;
  query: React.ComponentProps<typeof AccountList>["query"];
  references: readonly ManagedReference[];
  title: string;
}) => {
  const orpc = useORPC();
  const drafts = references.filter(({ visibility }) => visibility === "private");

  const publishAll = useMutation({
    mutationFn: async () => {
      await runInOrder(drafts, async ({ id: draft }) => {
        await orpc.references.update.call({ id: draft, visibility: "public" });
      });
    },
    onSettled: useRefreshReferences(),
  });

  return (
    <AccountSection
      id={id}
      title={title}
      description={description}
      action={
        drafts.length > 1 && (
          <Button
            size="sm"
            loading={publishAll.isPending}
            onClick={() => {
              publishAll.mutate();
            }}
          >
            Publish all {drafts.length} drafts
          </Button>
        )
      }
    >
      <AccountList
        query={query}
        items={references}
        empty="None yet."
        failed="Couldn’t load the references."
      >
        {(listed) =>
          listed.reference !== null &&
          listed.reference.kind !== "capture" && (
            <UploadRow key={listed.id} listed={listed} uploaded={listed.reference} />
          )
        }
      </AccountList>
    </AccountSection>
  );
};

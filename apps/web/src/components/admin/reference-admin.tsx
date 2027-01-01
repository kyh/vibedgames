import { useState } from "react";
import type { ManagedReference } from "@repo/contract/references/references-schema";
import { REFERENCE_KINDS } from "@repo/contract/references/references-schema";
import { runInOrder } from "@repo/contract/run-in-order";
import { Button } from "@repo/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { EllipsisIcon, EyeIcon, EyeOffIcon, Trash2Icon } from "lucide-react";

import { AccountPage } from "#/components/account/account-page.tsx";
import { AccountCell, AccountRow, AccountTable } from "#/components/account/account-table.tsx";
import { AddReferences } from "#/components/admin/add-references.tsx";
import { ReferenceStatus } from "#/components/admin/reference-status.tsx";
import {
  referenceName,
  useLatestReference,
  useManageReference,
} from "#/components/admin/use-manage-reference.ts";
import { useHeld } from "#/components/cartridge/use-held.ts";
import { LoopVideo } from "#/components/references/loop-video.tsx";
import { KIND_NAMES } from "#/components/references/reference-source.ts";
import { formatDateCompact } from "#/lib/format.ts";
import { useORPC } from "#/lib/orpc.tsx";
import { useRefreshReferences } from "#/lib/use-refresh-references.ts";

const Thumbnail = ({
  playing,
  reference,
}: {
  playing: boolean;
  reference: ManagedReference["reference"];
}) => (
  <div className="bg-card shadow-rim aspect-video w-20 shrink-0 overflow-hidden rounded-md sm:w-24">
    {reference !== null && reference.video_url !== null && (
      <LoopVideo
        src={`${reference.video_url}#t=1`}
        label=""
        paused={!playing}
        className="size-full"
      />
    )}
    {reference !== null && reference.video_url === null && (
      <img src={reference.image_url} alt="" loading="lazy" className="size-full object-cover" />
    )}
  </div>
);

const Row = ({ listed }: { listed: ManagedReference }) => {
  const row = useLatestReference(listed);
  const { confirmDelete, update } = useManageReference(row);
  const { held, holdProps } = useHeld();
  const name = referenceName(row);
  const isPublic = row.visibility === "public";

  return (
    <AccountRow
      opens
      lead={<Thumbnail reference={row.reference} playing={held} />}
      name={
        <Link
          {...holdProps}
          to="/admin/references/$id"
          params={{ id: row.id }}
          className="outline-none after:absolute after:inset-0"
        >
          {name}
        </Link>
      }
      badges={<ReferenceStatus reference={row} />}
      details={KIND_NAMES[row.kind]}
    >
      <AccountCell wide>{formatDateCompact(row.created_at)}</AccountCell>
      <AccountCell>
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={`Options for ${name}`}
            render={<Button variant="ghost" size="icon" className="relative z-10" />}
          >
            <EllipsisIcon />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-auto min-w-40">
            {row.status === "ready" && (
              <DropdownMenuItem
                onClick={() => {
                  update.mutate({ id: row.id, visibility: isPublic ? "private" : "public" });
                }}
              >
                {isPublic ? <EyeOffIcon /> : <EyeIcon />}
                {isPublic ? "Unpublish" : "Publish"}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem
              variant="destructive"
              onClick={() => {
                confirmDelete();
              }}
            >
              <Trash2Icon />
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </AccountCell>
    </AccountRow>
  );
};

const PublishDrafts = ({ references }: { references: readonly ManagedReference[] }) => {
  const orpc = useORPC();

  const drafts = references.filter(
    ({ name, status, visibility }) => visibility === "private" && status === "ready" && name !== "",
  );

  const publish = useMutation({
    mutationFn: async () => {
      await runInOrder(drafts, async ({ id }) => {
        await orpc.references.update.call({ id, visibility: "public" });
      });
    },
    onSettled: useRefreshReferences(),
  });

  return (
    drafts.length > 1 && (
      <Button
        variant="secondary"
        loading={publish.isPending}
        onClick={() => {
          publish.mutate();
        }}
      >
        Publish {drafts.length} drafts
      </Button>
    )
  );
};

const KINDS = ["all", ...REFERENCE_KINDS] as const;

const KIND_TABS = { all: "All", capture: "Captures", model: "3D models", prefab: "Prefabs" };

const COLUMNS = [{ label: "Reference" }, { label: "Added", wide: true }, { label: "" }];

/** The whole library in one list, whatever kind each reference is: add, open, publish or delete one. */
export const ReferenceAdmin = () => {
  const orpc = useORPC();
  const list = useQuery(orpc.references.list.queryOptions());
  const [shown, setShown] = useState<(typeof KINDS)[number]>("all");
  const all = list.data?.references;
  const references = all?.filter(({ kind }) => shown === "all" || kind === shown);

  return (
    <AccountPage
      title="References"
      description="Prefabs, 3D models and captures that agents search."
      action={
        <>
          <PublishDrafts references={references ?? []} />
          <AddReferences />
        </>
      }
    >
      <fieldset aria-label="Kind" className="mb-5 flex flex-wrap gap-1">
        {KINDS.map((kind) => (
          <Button
            key={kind}
            size="sm"
            variant={kind === shown ? "secondary" : "ghost"}
            aria-pressed={kind === shown}
            onClick={() => {
              setShown(kind);
            }}
          >
            {KIND_TABS[kind]}
          </Button>
        ))}
      </fieldset>
      <AccountTable
        query={list}
        items={references}
        columns={COLUMNS}
        empty={shown === "all" ? "No references yet." : "None of this kind yet."}
        failed="Couldn’t load the references"
      >
        {(listed) => <Row key={listed.id} listed={listed} />}
      </AccountTable>
    </AccountPage>
  );
};

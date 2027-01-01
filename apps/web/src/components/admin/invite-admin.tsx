import { useState } from "react";
import { Badge } from "@repo/ui/components/badge";
import type { BadgeVariant } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";
import { toast } from "@repo/ui/components/toast-queue";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BanIcon, CheckIcon, CopyIcon, EllipsisIcon, PencilIcon, Undo2Icon } from "lucide-react";

import { AccountPage } from "#/components/account/account-page.tsx";
import { AccountCell, AccountRow, AccountTable } from "#/components/account/account-table.tsx";
import { FormDialog } from "#/components/account/form-dialog.tsx";
import { FormField } from "#/components/account/form-field.tsx";
import { formatUsd } from "#/lib/credits-format.ts";
import { useORPC } from "#/lib/orpc.tsx";
import { useCopyToClipboard } from "#/lib/use-copy-to-clipboard.ts";

const buildInviteLink = (code: string) => {
  if (typeof window === "undefined") {
    return `/auth/register?invite=${code}`;
  }

  return `${window.location.origin}/auth/register?invite=${code}`;
};

const codeStatus = (row: {
  revokedAt: Date | null;
  expiresAt: Date | null;
  maxUses: number | null;
  usedCount: number;
}) => {
  if (row.revokedAt) {
    return "revoked";
  }

  if (row.expiresAt && row.expiresAt.getTime() < Date.now()) {
    return "expired";
  }

  if (row.maxUses !== null && row.usedCount >= row.maxUses) {
    return "used";
  }

  return "available";
};

const usesOf = ({ maxUses, usedCount }: { maxUses: number | null; usedCount: number }) =>
  `${usedCount} of ${maxUses ?? "∞"}`;

const STATUS_BADGE = {
  available: { label: "Available", variant: "success" },
  expired: { label: "Expired", variant: "destructive" },
  revoked: { label: "Revoked", variant: "destructive" },
  used: { label: "Used up", variant: "default" },
} satisfies Record<ReturnType<typeof codeStatus>, { label: string; variant: BadgeVariant }>;

const updateToast = (revoked: boolean | undefined) => {
  if (revoked === true) {
    return "Code revoked";
  }

  if (revoked === false) {
    return "Code restored";
  }

  return "Code updated";
};

interface UsesDraft {
  code: string;
  id: string;
  maxUses: number | "";
}

const EditUses = ({
  draft,
  isSaving,
  onChange,
  onSave,
}: {
  draft: UsesDraft | null;
  isSaving: boolean;
  onChange: (draft: UsesDraft | null) => void;
  onSave: (draft: UsesDraft) => void;
}) => (
  <FormDialog
    open={draft !== null}
    onOpenChange={(open) => {
      if (!open) {
        onChange(null);
      }
    }}
    title={`Change how often ${draft?.code ?? "it"} works`}
    description="Each account can still redeem it once."
    submit="Save"
    isSending={isSaving}
    onSubmit={() => {
      if (draft !== null) {
        onSave(draft);
      }
    }}
  >
    <FormField
      id="edit-uses"
      label="Max uses"
      type="number"
      min={1}
      placeholder="Unlimited"
      value={draft?.maxUses ?? ""}
      onChange={(e) => {
        if (draft !== null) {
          onChange({ ...draft, maxUses: e.target.value === "" ? "" : Number(e.target.value) || 1 });
        }
      }}
    />
  </FormDialog>
);

const CreateCodes = () => {
  const orpc = useORPC();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(1);
  const [creditUsd, setCreditUsd] = useState(20);
  const [maxUses, setMaxUses] = useState<number | "">(1);
  const [note, setNote] = useState("");
  const [customCode, setCustomCode] = useState("");
  const trimmedCustomCode = customCode.trim();

  const create = useMutation(
    orpc.auth.createInvites.mutationOptions({
      onSuccess: async () => {
        setOpen(false);
        setCustomCode("");
        toast.success("Credit codes created");

        await qc.invalidateQueries({ queryKey: orpc.auth.listInvites.key() });
      },
    }),
  );

  return (
    <>
      <Button
        onClick={() => {
          setOpen(true);
        }}
      >
        Create codes
      </Button>
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title="Create credit codes"
        description="Each account can redeem a code once."
        submit={trimmedCustomCode === "" && count > 1 ? `Create ${count} codes` : "Create code"}
        isSending={create.isPending}
        onSubmit={() => {
          create.mutate({
            code: trimmedCustomCode === "" ? null : trimmedCustomCode,
            count,
            creditUsd,
            expiresAt: null,
            maxUses: maxUses === "" ? null : maxUses,
            note: note.trim() || null,
          });
        }}
      >
        <div className="grid gap-x-3 gap-y-4 sm:grid-cols-2">
          <FormField
            id="creditUsd"
            label="Credit for each person ($)"
            type="number"
            min={0.01}
            max={1000}
            step={0.01}
            value={creditUsd}
            onChange={(e) => {
              setCreditUsd(Number(e.target.value) || 0);
            }}
          />
          <FormField
            id="maxUses"
            label="Max uses"
            type="number"
            min={1}
            placeholder="Unlimited"
            value={maxUses}
            onChange={(e) => {
              setMaxUses(e.target.value === "" ? "" : Number(e.target.value) || 1);
            }}
          />
          <FormField
            id="count"
            label="How many codes"
            type="number"
            min={1}
            max={100}
            disabled={trimmedCustomCode !== ""}
            value={count}
            onChange={(e) => {
              setCount(Number(e.target.value) || 1);
            }}
          />
          <FormField
            id="custom-code"
            label="Or pick the code (6 characters)"
            type="text"
            maxLength={6}
            placeholder="LAUNCH"
            value={customCode}
            onChange={(e) => {
              setCustomCode(e.target.value.toUpperCase());
            }}
          />
          <FormField
            id="note"
            label="Note (optional)"
            type="text"
            placeholder="Twitter giveaway"
            value={note}
            onChange={(e) => {
              setNote(e.target.value);
            }}
          />
        </div>
      </FormDialog>
    </>
  );
};

const COLUMNS = [
  { label: "Code" },
  { label: "Credit" },
  { label: "Used", wide: true },
  { label: "" },
];

/** Every credit code: what it is worth, how often it was used, its link, and a way to stop it. */
export const InviteAdmin = () => {
  const orpc = useORPC();
  const qc = useQueryClient();
  const list = useQuery(orpc.auth.listInvites.queryOptions());
  const { copied, copy } = useCopyToClipboard({ successToast: "Link copied" });
  const [editing, setEditing] = useState<UsesDraft | null>(null);

  const update = useMutation(
    orpc.auth.updateInvite.mutationOptions({
      onSuccess: async (_data, variables) => {
        toast.success(updateToast(variables.revoked));
        setEditing(null);

        await qc.invalidateQueries({ queryKey: orpc.auth.listInvites.key() });
      },
    }),
  );

  return (
    <AccountPage
      title="Credit codes"
      description="Send someone a code’s link and they get its credit when they sign in."
      action={<CreateCodes />}
    >
      <AccountTable
        query={list}
        items={list.data?.codes}
        columns={COLUMNS}
        empty="No codes yet."
        failed="Couldn’t load the codes"
      >
        {(row) => {
          const status = codeStatus(row);
          const badge = STATUS_BADGE[status];

          return (
            <AccountRow
              key={row.id}
              name={<code className="font-code">{row.code}</code>}
              badges={<Badge variant={badge.variant}>{badge.label}</Badge>}
              details={
                <p className="truncate">
                  {row.note}
                  <span className="block sm:hidden">{usesOf(row)} used</span>
                </p>
              }
            >
              <AccountCell>{formatUsd(row.creditMicro)}</AccountCell>
              <AccountCell wide>{usesOf(row)}</AccountCell>
              <AccountCell>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Copy the link for ${row.code}`}
                  onClick={() => {
                    copy(buildInviteLink(row.code), row.code);
                  }}
                >
                  {copied === row.code ? <CheckIcon /> : <CopyIcon />}
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger
                    aria-label={`Options for ${row.code}`}
                    render={<Button variant="ghost" size="icon" />}
                  >
                    <EllipsisIcon />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-auto min-w-40">
                    <DropdownMenuItem
                      onClick={() => {
                        setEditing({ code: row.code, id: row.id, maxUses: row.maxUses ?? "" });
                      }}
                    >
                      <PencilIcon />
                      Change max uses
                    </DropdownMenuItem>
                    {status === "available" && (
                      <DropdownMenuItem
                        variant="destructive"
                        onClick={() => {
                          update.mutate({ id: row.id, revoked: true });
                        }}
                      >
                        <BanIcon />
                        Revoke
                      </DropdownMenuItem>
                    )}
                    {status === "revoked" && (
                      <DropdownMenuItem
                        onClick={() => {
                          update.mutate({ id: row.id, revoked: false });
                        }}
                      >
                        <Undo2Icon />
                        Restore
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </AccountCell>
            </AccountRow>
          );
        }}
      </AccountTable>

      <EditUses
        draft={editing}
        isSaving={update.isPending}
        onChange={setEditing}
        onSave={(draft) => {
          update.mutate({ id: draft.id, maxUses: draft.maxUses === "" ? null : draft.maxUses });
        }}
      />
    </AccountPage>
  );
};

import { useState } from "react";
import type { RouterInputs } from "@repo/contract";
import { Badge } from "@repo/ui/components/badge";
import type { BadgeVariant } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import { createDialogHandle } from "@repo/ui/components/dialog";
import { DropdownMenuItem } from "@repo/ui/components/dropdown-menu";
import { toast } from "@repo/ui/components/toast-queue";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BanIcon, PencilIcon, Undo2Icon } from "lucide-react";

import { AccountPage } from "#/components/account/account-page.tsx";
import { AccountCell, AccountRow, AccountTable } from "#/components/account/account-table.tsx";
import {
  DialogCopy,
  DialogForm,
  FormDialog,
  RowDialog,
} from "#/components/account/form-dialog.tsx";
import { FormField } from "#/components/account/form-field.tsx";
import { RowMenu } from "#/components/account/row-menu.tsx";
import { CopyGlyph } from "#/components/ui/copy-button.tsx";
import { formatUsd } from "#/lib/credits-format.ts";
import type { FormText } from "#/lib/form-text.ts";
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

interface EditedCode {
  code: string;
  id: string;
  maxUses: number | null;
}

const editUses = createDialogHandle<EditedCode>();

const maxUsesOf = (text: FormText) => {
  const typed = text("maxUses");

  return typed === "" ? null : Number(typed);
};

const MaxUses = ({ initial, label }: { initial: number | null; label: string }) => (
  <FormField
    name="maxUses"
    label={label}
    type="number"
    min={1}
    placeholder="Unlimited"
    defaultValue={initial ?? ""}
  />
);

const useUpdateCode = ({ onUpdated }: { onUpdated?: () => void } = {}) => {
  const orpc = useORPC();
  const qc = useQueryClient();

  return useMutation(
    orpc.auth.updateInvite.mutationOptions({
      onSuccess: async (_data, { revoked }) => {
        toast.success(updateToast(revoked));
        onUpdated?.();

        await qc.invalidateQueries({ queryKey: orpc.auth.listInvites.key() });
      },
    }),
  );
};

const EditUses = () => {
  const update = useUpdateCode({
    onUpdated: () => {
      editUses.close();
    },
  });

  return (
    <RowDialog handle={editUses} mutation={update}>
      {({ code, id, maxUses }) => (
        <DialogForm
          title={`Change how often ${code} works`}
          description="Each account can still redeem it once."
          submit="Save"
          onSubmit={(text) => {
            update.mutate({ id, maxUses: maxUsesOf(text) });
          }}
        >
          <MaxUses label="Max uses" initial={maxUses} />
        </DialogForm>
      )}
    </RowDialog>
  );
};

interface MoreOptions {
  code: string;
  count: number;
}

const NewCodes = ({
  onCreate,
}: {
  onCreate: (codes: RouterInputs["auth"]["createInvites"]) => void;
}) => {
  const [more, setMore] = useState<MoreOptions | null>(null);
  const code = more === null || more.code === "" ? null : more.code;
  const count = more === null || code !== null ? 1 : more.count;

  return (
    <DialogForm
      title="Create a credit code"
      description="Each account can redeem it once."
      submit={count > 1 ? `Create ${count} codes` : "Create code"}
      onSubmit={(text) => {
        onCreate({
          code,
          count,
          creditUsd: Number(text("creditUsd")),
          expiresAt: null,
          maxUses: maxUsesOf(text),
          note: text("note") || null,
        });
      }}
    >
      <FormField
        name="creditUsd"
        label="Credit for each person ($)"
        type="number"
        required
        min={0.01}
        max={1000}
        step={0.01}
        defaultValue={20}
      />
      <MaxUses label="How many people can use it" initial={1} />
      {more === null ? (
        <Button
          type="button"
          variant="link"
          onClick={() => {
            setMore({ code: "", count: 1 });
          }}
        >
          More options
        </Button>
      ) : (
        <>
          <FormField
            name="note"
            label="Note, for admins only"
            type="text"
            maxLength={200}
            placeholder="Twitter giveaway"
          />
          <FormField
            label="Pick the code (6 characters)"
            type="text"
            maxLength={6}
            placeholder="Random"
            value={more.code}
            onChange={(event) => {
              setMore({ ...more, code: event.target.value.trim().toUpperCase() });
            }}
          />
          <FormField
            label="How many random codes"
            type="number"
            min={1}
            max={100}
            disabled={code !== null}
            value={count}
            onChange={(event) => {
              setMore({ ...more, count: Number(event.target.value) || 1 });
            }}
          />
        </>
      )}
    </DialogForm>
  );
};

const CreateCodes = () => {
  const orpc = useORPC();
  const qc = useQueryClient();

  const create = useMutation(
    orpc.auth.createInvites.mutationOptions({
      onSuccess: async () => {
        await qc.invalidateQueries({ queryKey: orpc.auth.listInvites.key() });
      },
    }),
  );

  const links = create.data?.codes.map(({ code }) => buildInviteLink(code));

  return (
    <FormDialog mutation={create} trigger={<Button>Create code</Button>}>
      {links ? (
        <DialogCopy
          title={links.length > 1 ? `${links.length} codes are ready` : "Your code is ready"}
          description="Whoever opens the link gets the credit when they sign in."
          copyLabel={links.length > 1 ? "Copy links" : "Copy link"}
          value={links.join("\n")}
        />
      ) : (
        <NewCodes
          onCreate={(codes) => {
            create.mutate(codes);
          }}
        />
      )}
    </FormDialog>
  );
};

const CopyLink = ({ code }: { code: string }) => {
  const { copied, copy } = useCopyToClipboard({ successToast: "Link copied" });

  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={`Copy the link for ${code}`}
      onClick={() => {
        copy(buildInviteLink(code));
      }}
    >
      <CopyGlyph copied={copied} />
    </Button>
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
  const list = useQuery(orpc.auth.listInvites.queryOptions());
  const update = useUpdateCode();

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
                <CopyLink code={row.code} />
                <RowMenu name={row.code}>
                  <DropdownMenuItem
                    onClick={() => {
                      editUses.openWithPayload(row);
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
                </RowMenu>
              </AccountCell>
            </AccountRow>
          );
        }}
      </AccountTable>

      <EditUses />
    </AccountPage>
  );
};

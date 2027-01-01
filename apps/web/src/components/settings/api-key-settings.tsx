import { API_KEY_NAME_LENGTH } from "@repo/contract/auth/auth-limits";
import { useState } from "react";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/dialog";
import { toast } from "@repo/ui/components/toast-queue";
import { alertDialog } from "@repo/ui/lib/alert-dialog";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckIcon, CopyIcon } from "lucide-react";

import { AccountPage } from "#/components/account/account-page.tsx";
import { AccountCell, AccountRow, AccountTable } from "#/components/account/account-table.tsx";
import { FormDialog } from "#/components/account/form-dialog.tsx";
import { FormField } from "#/components/account/form-field.tsx";
import { formatDate } from "#/lib/format.ts";
import { useORPC } from "#/lib/orpc.tsx";
import { useCopyToClipboard } from "#/lib/use-copy-to-clipboard.ts";

const NewKey = ({ onClose, value }: { onClose: () => void; value: string | null }) => {
  const { copied, copy } = useCopyToClipboard();

  return (
    <Dialog
      open={value !== null}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      {value !== null && (
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Copy your key now</DialogTitle>
            <DialogDescription>It won’t be shown again.</DialogDescription>
          </DialogHeader>
          <code className="bg-secondary font-code rounded-xl px-3.5 py-3 text-(length:--text-ui)/5 break-all select-all">
            {value}
          </code>
          <Button
            onClick={() => {
              copy(value);
            }}
          >
            {copied === value ? "Copied" : "Copy key"}
            {copied === value ? (
              <CheckIcon data-icon="inline-end" />
            ) : (
              <CopyIcon data-icon="inline-end" />
            )}
          </Button>
        </DialogContent>
      )}
    </Dialog>
  );
};

const CreateKey = ({ onCreated }: { onCreated: (key: string) => void }) => {
  const orpc = useORPC();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [expiresInDays, setExpiresInDays] = useState<number | "">("");

  const create = useMutation(
    orpc.apiKeys.create.mutationOptions({
      onSuccess: async ({ key }) => {
        setOpen(false);
        setName("");
        setExpiresInDays("");
        onCreated(key);

        await qc.invalidateQueries({ queryKey: orpc.apiKeys.list.key() });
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
        Create key
      </Button>
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title="Create an API key"
        description="Name it after where it will be used."
        submit="Create key"
        isSending={create.isPending}
        onSubmit={() => {
          if (name.trim() !== "") {
            create.mutate({
              expiresInDays: expiresInDays === "" ? null : expiresInDays,
              name: name.trim(),
            });
          }
        }}
      >
        <FormField
          id="key-name"
          label="Key name"
          type="text"
          required
          placeholder="github-actions"
          value={name}
          maxLength={API_KEY_NAME_LENGTH}
          onChange={(e) => {
            setName(e.target.value);
          }}
        />
        <FormField
          id="key-days"
          label="Expires in days"
          type="number"
          placeholder="Never"
          min={1}
          max={3650}
          value={expiresInDays}
          onChange={(e) => {
            setExpiresInDays(e.target.value === "" ? "" : Number(e.target.value) || 1);
          }}
        />
      </FormDialog>
    </>
  );
};

const COLUMNS = [
  { label: "Key" },
  { label: "Last used", wide: true },
  { label: "Expires", wide: true },
  { label: "" },
];

/** The keys someone made for CI: each can be made, copied once and revoked. */
export const ApiKeySettings = () => {
  const orpc = useORPC();
  const qc = useQueryClient();
  const list = useQuery(orpc.apiKeys.list.queryOptions());
  const [newKey, setNewKey] = useState<string | null>(null);
  const openedAt = list.dataUpdatedAt;

  const revoke = useMutation(
    orpc.apiKeys.revoke.mutationOptions({
      onSuccess: async () => {
        toast.success("Key revoked");

        await qc.invalidateQueries({ queryKey: orpc.apiKeys.list.key() });
      },
    }),
  );

  return (
    <AccountPage
      title="API keys"
      description={
        <>
          For using the <code>vg</code> CLI in CI. Set a key as the <code>VG_TOKEN</code>{" "}
          environment variable.
        </>
      }
      action={<CreateKey onCreated={setNewKey} />}
    >
      <AccountTable
        query={list}
        items={list.data?.keys}
        columns={COLUMNS}
        empty="No API keys yet."
        failed="Couldn’t load your keys"
      >
        {(key) => {
          const expired = key.expiresAt !== null && key.expiresAt.getTime() < openedAt;
          const label = key.name ?? "Unnamed key";

          return (
            <AccountRow
              key={key.id}
              name={label}
              badges={expired && <Badge variant="destructive">Expired</Badge>}
              details={<code className="font-code">{key.keyPrefix}…</code>}
            >
              <AccountCell wide>
                {key.lastUsedAt === null ? "Never" : formatDate(key.lastUsedAt)}
              </AccountCell>
              <AccountCell wide>
                {key.expiresAt === null ? "Never" : formatDate(key.expiresAt)}
              </AccountCell>
              <AccountCell>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    alertDialog.open(`Revoke ${label}?`, {
                      action: {
                        label: "Revoke",
                        onClick: async () => {
                          await revoke.mutateAsync({ id: key.id });
                        },
                      },
                      description:
                        "Anything that uses this key stops working at once. There is no undo.",
                    });
                  }}
                >
                  Revoke
                </Button>
              </AccountCell>
            </AccountRow>
          );
        }}
      </AccountTable>
      <NewKey
        value={newKey}
        onClose={() => {
          setNewKey(null);
        }}
      />
    </AccountPage>
  );
};

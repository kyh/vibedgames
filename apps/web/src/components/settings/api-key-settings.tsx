import { API_KEY_NAME_LENGTH } from "@repo/contract/auth/auth-limits";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import { toast } from "@repo/ui/components/toast-queue";
import { alertDialog } from "@repo/ui/lib/alert-dialog";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { AccountPage } from "#/components/account/account-page.tsx";
import { AccountCell, AccountRow, AccountTable } from "#/components/account/account-table.tsx";
import { DialogCopy, DialogForm, FormDialog } from "#/components/account/form-dialog.tsx";
import { FormField } from "#/components/account/form-field.tsx";
import { Text } from "#/components/site/prose.tsx";
import { formatDate } from "#/lib/format.ts";
import { useORPC } from "#/lib/orpc.tsx";

const CreateKey = () => {
  const orpc = useORPC();
  const qc = useQueryClient();

  const create = useMutation(
    orpc.apiKeys.create.mutationOptions({
      onSuccess: async () => {
        await qc.invalidateQueries({ queryKey: orpc.apiKeys.list.key() });
      },
    }),
  );

  return (
    <FormDialog mutation={create} trigger={<Button>Create key</Button>}>
      {create.data ? (
        <DialogCopy
          title="Copy your key now"
          description="It won’t be shown again."
          copyLabel="Copy key"
          value={create.data.key}
        />
      ) : (
        <DialogForm
          title="Create an API key"
          description="Name it after where it will be used."
          submit="Create key"
          onSubmit={(text) => {
            const name = text("name");
            const days = text("days");

            if (name !== "") {
              create.mutate({ expiresInDays: days === "" ? null : Number(days), name });
            }
          }}
        >
          <FormField
            name="name"
            label="Key name"
            type="text"
            required
            placeholder="github-actions"
            maxLength={API_KEY_NAME_LENGTH}
          />
          <FormField
            name="days"
            label="Expires in days"
            type="number"
            placeholder="Never"
            min={1}
            max={3650}
          />
        </DialogForm>
      )}
    </FormDialog>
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
        <Text text="For using the `vg` CLI in CI. Set a key as the `VG_TOKEN` environment variable." />
      }
      action={<CreateKey />}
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
    </AccountPage>
  );
};

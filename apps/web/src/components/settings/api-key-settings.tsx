import { API_KEY_NAME_LENGTH } from "@repo/contract/auth/auth-limits";
import { cn } from "cn";
import { useState } from "react";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import { toast } from "@repo/ui/components/toast-queue";
import { alertDialog } from "@repo/ui/lib/alert-dialog";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckIcon, CopyIcon } from "lucide-react";

import { AccountList, AccountRow } from "#/components/account/account-list.tsx";
import { AccountForm, AccountSection, FormField } from "#/components/account/account-section.tsx";
import { CARD } from "#/components/site/prose.tsx";
import { formatDate } from "#/lib/format.ts";
import { useORPC } from "#/lib/orpc.tsx";
import { useCopyToClipboard } from "#/lib/use-copy-to-clipboard.ts";

const keyHistory = (key: { expiresAt: Date | null; lastUsedAt: Date | null }, expired: boolean) => {
  const used = key.lastUsedAt ? `Last used ${formatDate(key.lastUsedAt)}` : "Never used";

  if (key.expiresAt === null) {
    return `${used} · Never expires`;
  }

  return `${used} · ${expired ? "Expired" : "Expires"} ${formatDate(key.expiresAt)}`;
};

export const ApiKeySettings = () => {
  const orpc = useORPC();
  const qc = useQueryClient();

  const list = useQuery(orpc.apiKeys.list.queryOptions());
  const [name, setName] = useState("");
  const [expiresInDays, setExpiresInDays] = useState<number | "">("");
  const [newKey, setNewKey] = useState<string | null>(null);
  const { copied, copy } = useCopyToClipboard();
  const openedAt = list.dataUpdatedAt;

  const create = useMutation(
    orpc.apiKeys.create.mutationOptions({
      onSuccess: async (data) => {
        setNewKey(data.key);
        setName("");
        setExpiresInDays("");
        toast.success("API key created");

        await qc.invalidateQueries({ queryKey: orpc.apiKeys.list.key() });
      },
    }),
  );

  const revoke = useMutation(
    orpc.apiKeys.revoke.mutationOptions({
      onSuccess: async () => {
        toast.success("Key revoked");

        await qc.invalidateQueries({ queryKey: orpc.apiKeys.list.key() });
      },
    }),
  );

  return (
    <AccountSection
      id="api-keys"
      title="API keys"
      description={
        <>
          For using the <code>vg</code> CLI in CI. Set a key as the <code>VG_TOKEN</code>{" "}
          environment variable.
        </>
      }
    >
      <AccountForm
        onSubmit={() => {
          if (name.trim() !== "") {
            create.mutate({
              expiresInDays: expiresInDays === "" ? null : expiresInDays,
              name: name.trim(),
            });
          }
        }}
        action={
          <Button type="submit" size="sm" loading={create.isPending} disabled={!name.trim()}>
            Create key
          </Button>
        }
      >
        <FormField
          id="key-name"
          label="Key name"
          type="text"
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
      </AccountForm>

      {newKey !== null && newKey !== "" && (
        <div className={cn(CARD, "p-5")}>
          <p className="text-sm font-medium">Copy your key now. It won’t be shown again.</p>
          <div className="mt-3 flex items-center gap-2">
            <code className="bg-secondary min-w-0 flex-1 truncate rounded-full px-3.5 py-2 font-code text-(length:--text-ui)/5">
              {newKey}
            </code>
            <Button
              type="button"
              onClick={() => {
                copy(newKey);
              }}
            >
              {copied === newKey ? (
                <CheckIcon data-icon="inline-start" />
              ) : (
                <CopyIcon data-icon="inline-start" />
              )}
              Copy
            </Button>
          </div>
        </div>
      )}

      <AccountList
        query={list}
        items={list.data?.keys}
        empty="No keys yet."
        failed="Couldn’t load your keys."
      >
        {(key) => {
          const expired = key.expiresAt !== null && key.expiresAt.getTime() < openedAt;
          const label = key.name ?? "Unnamed key";

          return (
            <AccountRow
              key={key.id}
              name={label}
              badges={expired && <Badge variant="destructive">Expired</Badge>}
              details={
                <>
                  <code className="font-code">{key.keyPrefix}…</code>
                  <span className="max-sm:block max-sm:mt-0.5 sm:before:content-['_·_']">
                    {keyHistory(key, expired)}
                  </span>
                </>
              }
            >
              <Button
                type="button"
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
            </AccountRow>
          );
        }}
      </AccountList>
    </AccountSection>
  );
};

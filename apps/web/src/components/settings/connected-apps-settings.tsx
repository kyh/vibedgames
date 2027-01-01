import { OAUTH_SCOPES } from "@repo/contract/auth/oauth-scopes";
import { Button } from "@repo/ui/components/button";
import { toast } from "@repo/ui/components/toast-queue";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckIcon } from "lucide-react";

import { AccountList, AccountRow } from "#/components/account/account-list.tsx";
import { AccountSection } from "#/components/account/account-section.tsx";
import { formatDate } from "#/lib/format.ts";
import { useORPC } from "#/lib/orpc.tsx";

const grantedScopes = (scopes: readonly string[]) =>
  Object.entries(OAUTH_SCOPES).filter(([scope]) => scopes.includes(scope));

/**
 * The apps the person approved over OAuth (claude.ai, ChatGPT, Claude Code,
 * …) and a way to disconnect each: its consent and refresh tokens go, so it
 * must ask again.
 */
export const ConnectedAppsSettings = () => {
  const orpc = useORPC();
  const qc = useQueryClient();
  const list = useQuery(orpc.connectedApps.list.queryOptions());

  const revoke = useMutation(
    orpc.connectedApps.revoke.mutationOptions({
      onSuccess: async () => {
        toast.success("App disconnected");

        await qc.invalidateQueries({ queryKey: orpc.connectedApps.list.key() });
      },
    }),
  );

  return (
    <AccountSection
      id="connected-apps"
      title="Connected apps"
      description="Apps you let act for you, such as an AI assistant. Disconnecting one stops it within the hour."
    >
      <AccountList
        query={list}
        items={list.data?.apps}
        empty="No apps connected."
        failed="Couldn’t load your connected apps."
      >
        {(app) => (
          <AccountRow
            key={app.clientId}
            name={app.name ?? "Unnamed app"}
            details={
              <>
                <p className="truncate">
                  {app.connectedAt ? `Connected ${formatDate(app.connectedAt)}` : "Connected"}
                  {app.uri !== null && app.uri !== "" && (
                    <span className="select-text"> · {app.uri}</span>
                  )}
                </p>
                <ul className="mt-2 space-y-0.5">
                  {grantedScopes(app.scopes).map(([scope, label]) => (
                    <li key={scope} className="flex gap-1.5">
                      <CheckIcon className="mt-0.75 size-3 shrink-0" />
                      {label}
                    </li>
                  ))}
                </ul>
              </>
            }
          >
            <Button
              type="button"
              variant="ghost"
              size="sm"
              loading={revoke.isPending && revoke.variables?.clientId === app.clientId}
              onClick={() => {
                revoke.mutate({ clientId: app.clientId });
              }}
            >
              Disconnect
            </Button>
          </AccountRow>
        )}
      </AccountList>
    </AccountSection>
  );
};

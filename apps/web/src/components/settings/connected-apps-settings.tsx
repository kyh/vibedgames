import { OAUTH_SCOPES } from "@repo/contract/auth/oauth-scopes";
import { Button } from "@repo/ui/components/button";
import { toast } from "@repo/ui/components/toast-queue";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { AccountPage } from "#/components/account/account-page.tsx";
import { AccountCell, AccountRow, AccountTable } from "#/components/account/account-table.tsx";
import { formatDate } from "#/lib/format.ts";
import { useORPC } from "#/lib/orpc.tsx";

const grantedScopes = (scopes: readonly string[]) =>
  Object.entries(OAUTH_SCOPES)
    .filter(([scope]) => scopes.includes(scope))
    .map(([, label]) => label);

const COLUMNS = [{ label: "App" }, { label: "Connected", wide: true }, { label: "" }];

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
    <AccountPage
      title="Connected apps"
      description="Apps you let act for you, such as an AI assistant. Disconnecting one stops it within the hour."
    >
      <AccountTable
        query={list}
        items={list.data?.apps}
        columns={COLUMNS}
        empty="No apps connected yet."
        failed="Couldn’t load your connected apps"
      >
        {(app) => (
          <AccountRow
            key={app.clientId}
            name={app.name ?? "Unnamed app"}
            details={
              <>
                {app.uri !== null && app.uri !== "" && (
                  <p className="truncate select-text">{app.uri}</p>
                )}
                <p className="text-pretty">{grantedScopes(app.scopes).join(" · ")}</p>
              </>
            }
          >
            <AccountCell wide>
              {app.connectedAt === null ? "—" : formatDate(app.connectedAt)}
            </AccountCell>
            <AccountCell>
              <Button
                variant="ghost"
                size="sm"
                loading={revoke.isPending && revoke.variables?.clientId === app.clientId}
                onClick={() => {
                  revoke.mutate({ clientId: app.clientId });
                }}
              >
                Disconnect
              </Button>
            </AccountCell>
          </AccountRow>
        )}
      </AccountTable>
    </AccountPage>
  );
};

import { Button } from "@repo/ui/components/button";
import { toast } from "@repo/ui/lib/toast";

import { authClient } from "#/auth/client.ts";
import { ScopeList } from "#/components/oauth/scope-list.tsx";
import { useAnswer } from "#/lib/use-answer.ts";

interface OAuthConsentProps {
  clientName: string | null;
  clientUri: string | null;
  redirectHost: string | null;
  scopes: string[];
  account: string;
}

/**
 * Allow or deny. Either answer goes back to the OAuth provider with the signed
 * query attached (the client plugin does that), and the provider answers with
 * the app's redirect, which the auth client follows.
 */
export const OAuthConsent = ({
  clientName,
  clientUri,
  redirectHost,
  scopes,
  account,
}: OAuthConsentProps) => {
  const name = clientName ?? "An app";

  const { answer, answered, sending } = useAnswer(async (choice: "allow" | "deny") => {
    const { error } = await authClient.oauth2.consent({ accept: choice === "allow" });

    if (error) {
      toast.error(error.message);
    }

    return !error;
  });

  const locked = sending !== null || answered !== null;

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-1 text-center">
        <h1 className="text-lg font-light">Connect {name} to Vibedgames</h1>
        <p className="text-muted-foreground text-sm">
          Signed in as <strong className="select-text">{account}</strong>
        </p>
      </div>
      <div className="grid gap-3 text-sm">
        <p>{name} will be able to:</p>
        <ScopeList scopes={scopes} />
        {(redirectHost ?? clientUri ?? "") !== "" && (
          <p className="text-muted-foreground text-xs">
            You will be sent back to{" "}
            <span className="text-foreground select-text">{redirectHost}</span>
            {clientUri !== null && clientUri !== "" ? (
              <>
                {" "}
                (<span className="select-text">{clientUri}</span>)
              </>
            ) : null}
            . Only allow apps you trust; anyone can register one.
          </p>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button
          type="button"
          variant="outline"
          loading={sending === "deny"}
          disabled={locked}
          onClick={() => {
            void answer("deny");
          }}
        >
          Deny
        </Button>
        <Button
          type="button"
          loading={sending === "allow" || answered === "allow"}
          disabled={locked}
          onClick={() => {
            void answer("allow");
          }}
        >
          Allow
        </Button>
      </div>
    </div>
  );
};

import { authClient } from "#/auth/client.ts";
import { AuthHeader } from "#/components/auth/auth-screen.tsx";
import { AnswerButtons } from "#/components/oauth/answer-buttons.tsx";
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

  const request = useAnswer(
    async (answer) => await authClient.oauth2.consent({ accept: answer === "accept" }),
  );

  return (
    <div className="grid gap-6">
      <AuthHeader title={`Connect ${name} to Vibedgames`}>
        Signed in as <span className="text-foreground select-text">{account}</span>
      </AuthHeader>
      <ScopeList name={name} scopes={scopes} />
      {(redirectHost ?? clientUri ?? "") !== "" && (
        <p className="text-muted-foreground text-center text-xs leading-relaxed wrap-anywhere">
          You will be sent back to{" "}
          <span className="text-foreground select-text">{redirectHost}</span>
          {clientUri !== null && clientUri !== "" ? (
            <>
              {" "}
              (<span className="select-text">{clientUri}</span>)
            </>
          ) : null}
          .
          <br />
          Allow only apps you trust. We don’t review them.
        </p>
      )}
      <AnswerButtons accept="Allow" {...request} />
    </div>
  );
};

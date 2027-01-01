import { Link } from "@tanstack/react-router";
import { Button } from "@repo/ui/components/button";

import { AuthHeader } from "#/components/auth/auth-screen.tsx";

/**
 * An app's request to connect that failed before anyone could be asked: refused, or, as
 * `server_error`, never checked because we broke.
 */
export const ConnectFailed = ({ code }: { code: string }) => (
  <div className="grid gap-6">
    <AuthHeader title="Couldn’t connect the app">
      {code === "server_error"
        ? "Something went wrong on our side. Reload this page to try again."
        : "Its request wasn’t valid. Go back to the app and connect it again."}
    </AuthHeader>
    <Button
      variant="secondary"
      size="form"
      className="mt-2"
      nativeButton={false}
      render={<Link to="/discover" />}
    >
      Go to Vibedgames
    </Button>
    <ErrorCode code={code} />
  </div>
);

/** The code to quote when asking for help. */
export const ErrorCode = ({ code }: { code: string }) => (
  <p className="text-muted-foreground text-center text-xs">
    Error code: <code className="font-mono wrap-anywhere select-text">{code}</code>
  </p>
);

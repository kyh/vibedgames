import { createFileRoute, getRouteApi, Link } from "@tanstack/react-router";
import { Button } from "@repo/ui/components/button";

import { authErrorOf } from "#/components/auth/auth-error.ts";
import { AuthHeader } from "#/components/auth/auth-screen.tsx";
import { ConnectFailed, ErrorCode } from "#/components/oauth/connect-failed.tsx";

const authRoute = getRouteApi("/auth");

const AuthErrorPage = () => {
  const { code, from } = authErrorOf(authRoute.useSearch().error);

  if (from === "app") {
    return <ConnectFailed code={code} />;
  }

  return (
    <div className="grid gap-6">
      <AuthHeader title="Sign-in didn’t finish">
        Something went wrong on the way back to Vibedgames.
      </AuthHeader>
      <Button
        variant="brand"
        size="form"
        className="mt-2"
        nativeButton={false}
        render={<Link to="/auth/login" />}
      >
        Try again
      </Button>
      {code !== null && <ErrorCode code={code} />}
    </div>
  );
};

export const Route = createFileRoute("/auth/error")({
  component: AuthErrorPage,
  head: () => ({ meta: [{ title: "Something went wrong" }] }),
});

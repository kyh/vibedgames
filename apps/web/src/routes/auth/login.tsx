import { createFileRoute, Link } from "@tanstack/react-router";

import { AuthForm, creditCodeCallback } from "#/components/auth/auth-form.tsx";

const LoginPage = () => {
  const { callbackUrl, invite } = Route.useSearch();

  return (
    <div className="mx-auto flex w-full flex-col sm:w-[350px]">
      <div className="space-y-6">
        <div className="flex flex-col text-center">
          <h1 className="text-lg font-light">Welcome back</h1>
        </div>
        <AuthForm callbackUrl={creditCodeCallback(invite) ?? callbackUrl} />
      </div>
      <p className="text-muted-foreground mt-6 px-8 text-center text-xs">
        Don&apos;t have an account?{" "}
        <Link to="/auth/register" search={(previous) => previous} className="underline">
          Register
        </Link>
      </p>
    </div>
  );
};

export const Route = createFileRoute("/auth/login")({
  component: LoginPage,
  head: () => ({ meta: [{ title: "Login" }] }),
});

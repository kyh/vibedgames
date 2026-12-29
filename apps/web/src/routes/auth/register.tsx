import { createFileRoute } from "@tanstack/react-router";

import { AuthForm } from "#/components/auth/auth-form.tsx";

export const Route = createFileRoute("/auth/register")({
  component: AuthForm,
  head: () => ({ meta: [{ title: "Register" }] }),
});

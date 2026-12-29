import { createFileRoute } from "@tanstack/react-router";

import { AuthForm } from "#/components/auth/auth-form.tsx";

export const Route = createFileRoute("/auth/login")({
  component: AuthForm,
  head: () => ({ meta: [{ title: "Login" }] }),
});

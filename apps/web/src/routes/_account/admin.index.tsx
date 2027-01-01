import { createFileRoute } from "@tanstack/react-router";

import { UserAdmin } from "#/components/admin/user-admin.tsx";

export const Route = createFileRoute("/_account/admin/")({
  component: UserAdmin,
  head: () => ({ meta: [{ title: "Users — Vibedgames" }] }),
});

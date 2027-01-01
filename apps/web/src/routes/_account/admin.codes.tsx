import { createFileRoute } from "@tanstack/react-router";

import { InviteAdmin } from "#/components/admin/invite-admin.tsx";

export const Route = createFileRoute("/_account/admin/codes")({
  component: InviteAdmin,
  head: () => ({ meta: [{ title: "Credit codes — Vibedgames" }] }),
});

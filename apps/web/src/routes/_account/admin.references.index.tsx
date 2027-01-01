import { createFileRoute } from "@tanstack/react-router";

import { ReferenceAdmin } from "#/components/admin/reference-admin.tsx";

export const Route = createFileRoute("/_account/admin/references/")({
  component: ReferenceAdmin,
  head: () => ({ meta: [{ title: "References — Vibedgames" }] }),
});

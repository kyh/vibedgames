import { Button } from "@repo/ui/components/button";
import { createFileRoute, Link } from "@tanstack/react-router";

import { InviteAdmin } from "#/components/admin/invite-admin.tsx";
import { UserAdmin } from "#/components/admin/user-admin.tsx";
import { requireAdmin } from "#/lib/require-admin.ts";

const ReferencesLink = () => (
  <section className="grid grid-cols-1 gap-x-8 gap-y-6 py-12 last:pb-0 md:grid-cols-3">
    <header>
      <h2 className="text-base font-semibold">References</h2>
      <p className="text-muted-foreground mt-1 text-sm">
        Effects agents copy into a game, and recordings of games they study.
      </p>
    </header>
    <div className="md:col-span-2">
      <Button variant="secondary" render={<Link to="/admin/references" />} nativeButton={false}>
        Review and publish
      </Button>
    </div>
  </section>
);

const AdminPage = () => (
  <div>
    <h1 className="sr-only">Admin</h1>
    <div className="divide-y divide-white/10">
      <UserAdmin />
      <InviteAdmin />
      <ReferencesLink />
    </div>
  </div>
);

export const Route = createFileRoute("/_account/admin")({
  beforeLoad: async () => {
    await requireAdmin();
  },
  component: AdminPage,
  head: () => ({ meta: [{ title: "Admin — Vibedgames" }] }),
});

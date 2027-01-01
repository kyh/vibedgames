import { createFileRoute, redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";

import { getServerContext } from "#/auth/server.ts";
import { InviteAdmin } from "#/components/admin/invite-admin.tsx";
import { UserAdmin } from "#/components/admin/user-admin.tsx";

const requireAdmin = createServerFn({ method: "GET" }).handler(async () => {
  const { auth } = getServerContext();
  const headers = new Headers(getRequestHeaders());
  const session = await auth.api.getSession({ headers });

  if (session?.user.role !== "admin") {
    redirect({ throw: true, to: "/home" });
  }
});

const AdminPage = () => (
  <div className="mx-auto max-w-3xl">
    <h1 className="sr-only">Admin</h1>
    <div className="divide-y divide-white/10">
      <UserAdmin />
      <InviteAdmin />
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

import { redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";

import { getServerContext } from "#/auth/server.ts";

/** Sends anyone but an admin home. For an admin page's `beforeLoad`. */
export const requireAdmin = createServerFn({ method: "GET" }).handler(async () => {
  const { auth } = getServerContext();
  const headers = new Headers(getRequestHeaders());
  const session = await auth.api.getSession({ headers });

  if (session?.user.role !== "admin") {
    redirect({ throw: true, to: "/home" });
  }
});

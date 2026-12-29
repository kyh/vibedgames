import { z } from "zod";
import { createFileRoute, Outlet } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";

import { socialSignInProviders } from "#/auth/server.ts";

const authSearchSchema = z.looseObject({
  callbackUrl: z.string().optional(),
  error: z.string().optional(),
  idp_hint: z.string().optional(),
  invite: z.string().optional(),
  nextPath: z.string().optional(),
});

const fetchSocialProviders = createServerFn({ method: "GET" }).handler(() =>
  socialSignInProviders(),
);

const AuthLayout = () => (
  <main className="bg-card flex min-h-dvh items-center justify-center px-5 py-10">
    <div className="w-full max-w-75">
      <Outlet />
    </div>
  </main>
);

export const Route = createFileRoute("/auth")({
  component: AuthLayout,
  head: () => ({
    meta: [{ title: "Authentication" }, { content: "noindex, nofollow", name: "robots" }],
  }),
  loader: async () => ({ socialProviders: await fetchSocialProviders() }),
  staleTime: Infinity,
  validateSearch: authSearchSchema,
});

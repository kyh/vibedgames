import { z } from "zod";
import { createFileRoute, Outlet } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";

import { socialSignInProviders } from "#/auth/server.ts";
import { AuthScreen } from "#/components/auth/auth-screen.tsx";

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
  <AuthScreen>
    <Outlet />
  </AuthScreen>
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

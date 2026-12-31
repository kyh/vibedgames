import { z } from "zod";

import { authClient } from "#/auth/client.ts";
import type { Account } from "#/components/site/account-menu.tsx";

const adminUser = z.looseObject({ role: z.literal("admin") });

/** Who is signed in, on a public page, where only the browser knows. What it says shows or hides controls; the API decides what they may do. */
export const useAccount: () => Account = () => {
  const { data, isPending } = authClient.useSession();

  if (data) {
    const { email, name } = data.user;

    return {
      status: "signed-in",
      user: { email, isAdmin: adminUser.safeParse(data.user).success, name },
    };
  }

  return { status: isPending ? "pending" : "signed-out" };
};

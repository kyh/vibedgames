import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { CreditsSettings } from "#/components/settings/credits-settings.tsx";

const CreditsPage = () => {
  const { user } = Route.useRouteContext();
  const { code, purchase } = Route.useSearch();
  const navigate = Route.useNavigate();

  return (
    <CreditsSettings
      code={code}
      email={user.email}
      purchase={purchase === "success"}
      onCodeRedeemed={() => {
        if (code !== undefined && code !== "") {
          void navigate({ replace: true, search: (prev) => ({ ...prev, code: undefined }) });
        }
      }}
      onPurchaseLanded={() => {
        void navigate({ replace: true, search: (prev) => ({ ...prev, purchase: undefined }) });
      }}
    />
  );
};

export const Route = createFileRoute("/_account/settings/credits")({
  component: CreditsPage,
  head: () => ({ meta: [{ title: "Credits — Vibedgames" }] }),
  validateSearch: z.object({
    code: z.string().optional(),
    purchase: z.string().optional(),
  }),
});

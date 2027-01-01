import { createFileRoute } from "@tanstack/react-router";

import { ApiKeySettings } from "#/components/settings/api-key-settings.tsx";

export const Route = createFileRoute("/_account/settings/api-keys")({
  component: ApiKeySettings,
  head: () => ({ meta: [{ title: "API keys — Vibedgames" }] }),
});

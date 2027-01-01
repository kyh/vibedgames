import { createFileRoute } from "@tanstack/react-router";

import { ConnectedAppsSettings } from "#/components/settings/connected-apps-settings.tsx";

export const Route = createFileRoute("/_account/settings/apps")({
  component: ConnectedAppsSettings,
  head: () => ({ meta: [{ title: "Connected apps — Vibedgames" }] }),
});

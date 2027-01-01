import { createFileRoute } from "@tanstack/react-router";

import { ProfileSettings } from "#/components/settings/profile-settings.tsx";

const ProfilePage = () => <ProfileSettings user={Route.useRouteContext().user} />;

export const Route = createFileRoute("/_account/settings/")({
  component: ProfilePage,
  head: () => ({ meta: [{ title: "Profile — Vibedgames" }] }),
});

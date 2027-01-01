import { linkOptions, useNavigate } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { Gamepad2Icon, LibraryIcon, SettingsIcon, ShieldIcon } from "lucide-react";

import { toast } from "@repo/ui/components/toast-queue";

import { authFailureOf } from "#/auth/auth-failure.ts";
import { authClient } from "#/auth/client.ts";
import { GitHubIcon, TwitterIcon } from "#/components/ui/brand-icons.tsx";
import { siteConfig } from "#/lib/site-config.ts";

export interface ShellUser {
  name: string;
  email: string;
  isAdmin: boolean;
}

export type Account =
  | { status: "pending" }
  | { status: "signed-out" }
  | { status: "signed-in"; user: ShellUser };

const USER_LINKS = linkOptions([
  { icon: Gamepad2Icon, label: "My games", to: "/home" },
  { icon: SettingsIcon, label: "Settings", to: "/settings" },
]);

const ADMIN_LINKS = linkOptions([
  { icon: ShieldIcon, label: "Admin", to: "/admin" },
  { icon: LibraryIcon, label: "Manage references", search: { manage: true }, to: "/references" },
]);

/** The pages only someone signed in has. */
export const accountLinks = ({ isAdmin }: ShellUser) =>
  isAdmin ? [...USER_LINKS, ...ADMIN_LINKS] : USER_LINKS;

export const SOCIAL_LINKS = [
  { href: siteConfig.author.url, icon: TwitterIcon, label: "Twitter" },
  { href: siteConfig.repository, icon: GitHubIcon, label: "GitHub" },
];

export const useSignOut = () => {
  const navigate = useNavigate();

  return useMutation({
    mutationFn: async () => await authClient.signOut(),
    networkMode: "always",
    onError: (error) => {
      toast.error(authFailureOf(error).message);
    },
    onSuccess: async () => {
      await navigate({ replace: true, to: "/" });
    },
  });
};

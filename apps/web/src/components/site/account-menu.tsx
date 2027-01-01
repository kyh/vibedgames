import { Button } from "@repo/ui/components/button";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  Gamepad2Icon,
  LibraryIcon,
  LogInIcon,
  LogOutIcon,
  SettingsIcon,
  ShieldIcon,
  UserIcon,
} from "lucide-react";

import { Avatar, AvatarFallback } from "@repo/ui/components/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";
import { useIsMobile } from "@repo/ui/hooks/use-mobile";
import { toast } from "@repo/ui/components/toast-queue";
import { useMutation } from "@tanstack/react-query";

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

const initials = (user: ShellUser) => {
  const source = user.name.trim() || user.email;
  const parts = source.split(/\s+/u).filter(Boolean);

  if (parts.length >= 2) {
    return `${parts[0]?.[0] ?? ""}${parts[1]?.[0] ?? ""}`.toUpperCase();
  }

  return source.slice(0, 2).toUpperCase();
};

const SOCIAL_LINKS = [
  { href: siteConfig.author.url, icon: TwitterIcon, label: "Twitter" },
  { href: siteConfig.repository, icon: GitHubIcon, label: "GitHub" },
];

const SocialItems = () => (
  <>
    {SOCIAL_LINKS.map(({ href, icon: Icon, label }) => (
      <DropdownMenuItem
        key={href}
        render={<a href={href} target="_blank" rel="noopener noreferrer" aria-label={label} />}
      >
        <Icon />
        {label}
      </DropdownMenuItem>
    ))}
  </>
);

const UserItems = ({ user }: { user: ShellUser }) => {
  const navigate = useNavigate();

  const signOut = useMutation({
    mutationFn: async () => await authClient.signOut(),
    networkMode: "always",
    onError: (error) => {
      toast.error(authFailureOf(error).message);
    },
    onSuccess: async () => {
      await navigate({ replace: true, to: "/" });
    },
  });

  return (
    <>
      <DropdownMenuGroup>
        <DropdownMenuLabel>
          <span className="font-mono">{user.email}</span>
        </DropdownMenuLabel>
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
      <DropdownMenuItem render={<Link to="/home" />}>
        <Gamepad2Icon />
        My games
      </DropdownMenuItem>
      <DropdownMenuItem render={<Link to="/settings" />}>
        <SettingsIcon />
        Settings
      </DropdownMenuItem>
      {user.isAdmin && (
        <>
          <DropdownMenuItem render={<Link to="/admin" />}>
            <ShieldIcon />
            Admin
          </DropdownMenuItem>
          <DropdownMenuItem render={<Link to="/references" search={{ manage: true }} />}>
            <LibraryIcon />
            Manage references
          </DropdownMenuItem>
        </>
      )}
      <DropdownMenuSeparator />
      <SocialItems />
      <DropdownMenuSeparator />
      <DropdownMenuItem
        onClick={() => {
          signOut.mutate();
        }}
      >
        <LogOutIcon />
        Sign out
      </DropdownMenuItem>
    </>
  );
};

const GuestItems = () => (
  <>
    <SocialItems />
    <DropdownMenuSeparator />
    <DropdownMenuItem render={<Link to="/auth/login" />}>
      <LogInIcon />
      Sign in
    </DropdownMenuItem>
  </>
);

/** The avatar and its menu. Until the session is known it only holds its place. */
export const AccountMenu = ({ account }: { account: Account }) => {
  const isMobile = useIsMobile();

  if (account.status === "pending") {
    return <div className="size-11 md:size-9" />;
  }

  const user = account.status === "signed-in" ? account.user : undefined;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Account menu"
        render={<Button variant="ghost" size="icon" className="size-11 md:size-9" />}
      >
        <span className="nav-surface absolute inset-0 rounded-full" />
        <Avatar className="size-11 after:hidden md:size-9">
          <AvatarFallback variant="control">
            {user ? initials(user) : <UserIcon className="size-4" />}
          </AvatarFallback>
        </Avatar>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side={isMobile ? "bottom" : "top"}
        align={isMobile ? "end" : "start"}
        className="w-auto min-w-44"
      >
        {user ? <UserItems user={user} /> : <GuestItems />}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

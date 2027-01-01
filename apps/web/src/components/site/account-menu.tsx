import { Link } from "@tanstack/react-router";
import { LogInIcon, LogOutIcon, UserIcon } from "lucide-react";

import { Button } from "@repo/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";

import type { Account, ShellUser } from "#/components/site/account.ts";
import { accountLinks, SOCIAL_LINKS, useSignOut } from "#/components/site/account.ts";

const initials = (user: ShellUser) => {
  const source = user.name.trim() || user.email;
  const parts = source.split(/\s+/u).filter(Boolean);

  if (parts.length >= 2) {
    return `${parts[0]?.[0] ?? ""}${parts[1]?.[0] ?? ""}`.toUpperCase();
  }

  return source.slice(0, 2).toUpperCase();
};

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
  const signOut = useSignOut();

  return (
    <>
      <DropdownMenuGroup>
        <DropdownMenuLabel>
          <span className="font-mono">{user.email}</span>
        </DropdownMenuLabel>
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
      {accountLinks(user).map(({ icon: Icon, label, ...link }) => (
        <DropdownMenuItem key={link.to} render={<Link {...link} />}>
          <Icon />
          {label}
        </DropdownMenuItem>
      ))}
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

/** The account at the foot of the desktop rail. Until the session is known it only holds its place. */
export const AccountMenu = ({ account }: { account: Account }) => {
  if (account.status === "pending") {
    return <div className="size-9" />;
  }

  const user = account.status === "signed-in" ? account.user : undefined;

  return (
    <DropdownMenu>
      <div className="nav-surface rounded-full">
        <DropdownMenuTrigger
          aria-label="Account menu"
          render={<Button variant="ghost" size="icon" />}
        >
          {user ? initials(user) : <UserIcon />}
        </DropdownMenuTrigger>
      </div>
      <DropdownMenuContent side="top" align="start" className="w-auto min-w-44">
        {user ? <UserItems user={user} /> : <GuestItems />}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

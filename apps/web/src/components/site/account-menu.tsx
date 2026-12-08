import { Link, useNavigate } from "@tanstack/react-router";
import { Gamepad2Icon, LogOutIcon, SettingsIcon, ShieldIcon, UserIcon } from "lucide-react";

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
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/components/tooltip";
import { useIsMobile } from "@repo/ui/hooks/use-mobile";

import { authClient } from "#/auth/client.ts";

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

const SignInLink = () => {
  const isMobile = useIsMobile();

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Link
            to="/auth/login"
            aria-label="Sign in"
            className="group flex size-11 items-center justify-center rounded-full outline-none md:size-9 focus-visible:ring-2 focus-visible:ring-white/30"
          />
        }
      >
        <Avatar className="md:size-7">
          <AvatarFallback className="transition-colors group-hover:text-foreground">
            <UserIcon className="size-4" />
          </AvatarFallback>
        </Avatar>
      </TooltipTrigger>
      <TooltipContent side={isMobile ? "bottom" : "right"}>Sign in</TooltipContent>
    </Tooltip>
  );
};

const UserMenu = ({ user }: { user: ShellUser }) => {
  const navigate = useNavigate();
  const isMobile = useIsMobile();

  const signOut = async () => {
    await authClient.signOut();
    await navigate({ replace: true, to: "/" });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Account menu"
        className="flex size-11 items-center justify-center rounded-full outline-none md:size-9 focus-visible:ring-2 focus-visible:ring-white/30"
      >
        <Avatar className="md:size-7">
          <AvatarFallback className="md:text-xs">{initials(user)}</AvatarFallback>
        </Avatar>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side={isMobile ? "bottom" : "right"}
        align="end"
        className="w-auto min-w-44"
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel className="font-mono">{user.email}</DropdownMenuLabel>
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
          <DropdownMenuItem render={<Link to="/admin" />}>
            <ShieldIcon />
            Admin
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={() => {
            void signOut();
          }}
        >
          <LogOutIcon />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export const AccountMenu = ({ account }: { account: Account }) => {
  if (account.status === "signed-in") {
    return <UserMenu user={account.user} />;
  }

  return account.status === "signed-out" ? <SignInLink /> : <div className="size-11 md:size-9" />;
};

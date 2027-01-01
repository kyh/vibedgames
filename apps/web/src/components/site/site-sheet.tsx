import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { ChevronDownIcon, LogInIcon, LogOutIcon } from "lucide-react";
import { useState } from "react";

import { Button } from "@repo/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@repo/ui/components/drawer";
import { Separator } from "@repo/ui/components/separator";

import type { Account } from "#/components/site/account.ts";
import { accountLinks, SOCIAL_LINKS, useSignOut } from "#/components/site/account.ts";
import type { SiteTab } from "#/components/site/site-tabs.ts";
import { usePathname } from "#/lib/use-game-param.ts";

const ROW =
  "text-muted-foreground flex h-12 items-center gap-3 rounded-lg px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-white/30 active:bg-white/10 [&_svg]:size-5";

interface SiteSheetProps {
  title: string;
  tabs: readonly SiteTab[];
  account: Account;
}

/** The phone header's page title, which opens everything the desktop rail holds in a bottom sheet. */
export const SiteSheet = ({ title, tabs, account }: SiteSheetProps) => {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const signOut = useSignOut();

  const close = () => {
    setOpen(false);
  };

  const rowFor = (to: string) => cn(ROW, pathname === to && "text-foreground nav-highlight");

  return (
    <Drawer open={open} onOpenChange={setOpen} showSwipeHandle>
      <DrawerTrigger
        aria-label={`${title}, open menu`}
        render={<Button variant="ghost" size="title" className="min-w-0 shrink" />}
      >
        <span className="truncate">{title}</span>
        <ChevronDownIcon className="shrink-0" />
      </DrawerTrigger>
      <DrawerContent>
        <DrawerHeader className="sr-only">
          <DrawerTitle>Menu</DrawerTitle>
        </DrawerHeader>
        <div className="flex flex-col gap-2 overflow-y-auto p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
          <nav aria-label="Main" className="flex flex-col gap-1">
            {tabs.map(({ icon: Icon, label, ...link }) => (
              <Link key={link.to} {...link} onClick={close} className={rowFor(link.to)}>
                <Icon />
                {label}
              </Link>
            ))}
          </nav>
          <Separator />
          {account.status === "signed-in" && (
            <nav aria-label="Account" className="flex flex-col gap-1">
              <p className="text-muted-foreground truncate px-3 py-2 font-mono text-xs">
                {account.user.email}
              </p>
              {accountLinks(account.user).map(({ icon: Icon, label, ...link }) => (
                <Link key={link.to} {...link} onClick={close} className={rowFor(link.to)}>
                  <Icon />
                  {label}
                </Link>
              ))}
              <button
                type="button"
                onClick={() => {
                  close();
                  signOut.mutate();
                }}
                className={ROW}
              >
                <LogOutIcon />
                Sign out
              </button>
            </nav>
          )}
          {account.status === "signed-out" && (
            <Link to="/auth/login" onClick={close} className={ROW}>
              <LogInIcon />
              Sign in
            </Link>
          )}
          {account.status !== "pending" && <Separator />}
          <div className="grid grid-cols-2">
            {SOCIAL_LINKS.map(({ href, icon: Icon, label }) => (
              <a
                key={href}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                onClick={close}
                className={ROW}
              >
                <Icon />
                {label}
              </a>
            ))}
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
};

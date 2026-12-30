import { Button } from "@repo/ui/components/button";
import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { ChevronDownIcon } from "lucide-react";
import { useState } from "react";

import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@repo/ui/components/drawer";

import type { SiteTab } from "#/components/site/site-tabs.ts";
import { scrollPageToTop } from "#/lib/page-scroller.ts";
import { usePathname } from "#/lib/use-game-param.ts";

interface PageSheetProps {
  title: string;
  tabs: readonly SiteTab[];
}

/** The top bar's page title, which opens the site's tabs in a bottom sheet. */
export const PageSheet = ({ title, tabs }: PageSheetProps) => {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  return (
    <Drawer open={open} onOpenChange={setOpen} showSwipeHandle>
      <DrawerTrigger
        aria-label={`${title}, change page`}
        render={<Button variant="quiet" size="title" className="min-w-0 shrink" />}
      >
        <span className="truncate">{title}</span>
        <ChevronDownIcon className="size-4 shrink-0" />
      </DrawerTrigger>
      <DrawerContent>
        <DrawerHeader className="sr-only">
          <DrawerTitle>Go to</DrawerTitle>
        </DrawerHeader>
        <nav
          aria-label="Main"
          className="flex flex-col gap-1 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]"
        >
          {tabs.map(({ icon: Icon, label, ...link }) => (
            <Link
              key={link.to}
              {...link}
              onClick={() => {
                setOpen(false);

                if (pathname === link.to) {
                  scrollPageToTop();
                }
              }}
              className={cn(
                "text-muted-foreground flex h-12 items-center gap-3 rounded-lg px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-white/30 active:bg-white/10",
                pathname === link.to && "text-foreground nav-highlight",
              )}
            >
              <Icon className="size-5" />
              {label}
            </Link>
          ))}
        </nav>
      </DrawerContent>
    </Drawer>
  );
};

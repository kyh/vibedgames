import type { LucideIcon } from "lucide-react";

import { BlankCartridge } from "#/components/cartridge/blank-cartridge.tsx";

interface DeadEndProps {
  icon: LucideIcon;
  title: string;
  /** The ways out, the best one first. */
  actions: React.ReactNode;
  children: React.ReactNode;
}

/**
 * A page with nowhere to go on from, as tall as the window: what happened, and
 * the ways out. `apps/games` draws the same page for a game that is not there,
 * in `missing-page.ts`: change the two together.
 */
export const DeadEnd = ({ actions, children, icon, title }: DeadEndProps) => (
  <div className="grid min-h-svh place-items-center px-6 py-20">
    <div className="flex max-w-sm flex-col items-center text-center">
      <BlankCartridge icon={icon} />
      <h1 className="mt-5 text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="text-muted-foreground mt-2 text-sm/relaxed text-balance wrap-anywhere">
        {children}
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">{actions}</div>
    </div>
  </div>
);
